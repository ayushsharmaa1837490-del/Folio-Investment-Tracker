import type { Express, NextFunction, Request, Response } from "express";
import { rateLimit } from "express-rate-limit";
import { SignJWT, jwtVerify } from "jose";
import {
  createHash,
  randomBytes,
  randomUUID,
  scrypt as scryptCallback,
  timingSafeEqual,
} from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { promisify } from "node:util";
import { z } from "zod";
import { DomainError } from "./engine.js";
declare global {
  namespace Express {
    interface Request {
      identity: {
        uid: string;
        email: string;
        name: string;
      };
      requestId: string;
    }
  }
}
const scrypt = promisify(scryptCallback);
const digest = (text: string) =>
  createHash("sha256").update(text).digest("hex");
async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const key = (await scrypt(password, salt, 64)) as Buffer;
  return `${salt}:${key.toString("hex")}`;
}
async function matches(password: string, stored: string) {
  const [salt, expected] = stored.split(":");
  const key = (await scrypt(password, salt, 64)) as Buffer;
  return timingSafeEqual(key, Buffer.from(expected, "hex"));
}
const credentials = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(10, "Use at least 10 characters.").max(128),
});
export function configureAuth(app: Express, db: DatabaseSync) {
  const limiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 40,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: {
      error: {
        code: "RATE_LIMIT",
        message: "Too many attempts. Please try again in 15 minutes.",
      },
    },
  });
  app.use("/api/auth", limiter);
  let secret: Uint8Array;
  db.prepare("INSERT OR IGNORE INTO config (key,value) VALUES (?,?)").run(
    "jwt_secret",
    randomBytes(64).toString("hex"),
  );
  secret = new TextEncoder().encode(
    db.prepare("SELECT value FROM config WHERE key=?").get("jwt_secret")!
      .value as string,
  );
  const issue = async (res: Response, user: any) => {
    const jti = randomUUID(),
      expires = Math.floor(Date.now() / 1000) + 8 * 3600;
    db.prepare("DELETE FROM sessions WHERE expires < ?").run(
      Math.floor(Date.now() / 1000),
    );
    db.prepare("INSERT INTO sessions (id,uid,expires) VALUES (?,?,?)").run(
      jti,
      user.id,
      expires,
    );
    const token = await new SignJWT({ email: user.email, name: user.name })
      .setProtectedHeader({ alg: "HS256" })
      .setSubject(user.id)
      .setJti(jti)
      .setIssuedAt()
      .setIssuer("folio-local")
      .setAudience("folio-api")
      .setExpirationTime(expires)
      .sign(secret);
    res.cookie("folio_session", token, {
      httpOnly: true,
      sameSite: "strict",
      secure: process.env.NODE_ENV === "production",
      maxAge: 8 * 3600000,
      path: "/api",
    });
  };
  app.get("/api/auth/config", (_req, res) =>
    res.json({
      mode: "local",
      provider_configured: false,
    }),
  );
  app.post("/api/auth/register", async (req, res) => {
    const { email, password } = credentials.parse(req.body);
    const name = z.string().trim().min(1).max(80).parse(req.body.name);
    const recoveryCode = randomBytes(20).toString("hex");
    const user = { id: randomUUID(), email, name };
    const passwordHash = await hashPassword(password);
    try {
      db.prepare(
        "INSERT INTO users (id,email,name,password,recovery) VALUES (?,?,?,?,?)",
      ).run(user.id, email, name, passwordHash, digest(recoveryCode));
    } catch {
      throw new DomainError(
        "ACCOUNT_EXISTS",
        "Unable to register this email. Try signing in or recovering your account.",
        409,
      );
    }
    await issue(res, user);
    res.status(201).json({ recoveryCode });
  });
  app.post("/api/auth/login", async (req, res) => {
    const { email, password } = credentials.parse(req.body);
    const user = db.prepare("SELECT * FROM users WHERE email=?").get(email);
    if (!user || !(await matches(password, user.password as string)))
      throw new DomainError(
        "INVALID_LOGIN",
        "Email or password is incorrect.",
        401,
      );
    await issue(res, user);
    res.json({ ok: true });
  });
  app.post("/api/auth/forgot", async (req, res) => {
    const email = z.string().email().parse(req.body.email);
    res.json({
      message:
        "Enter the recovery key saved when you created this local account.",
    });
  });
  app.post("/api/auth/reset", async (req, res) => {
    const { email, password } = credentials.parse(req.body);
    const code = z.string().min(1).max(128).parse(req.body.code);
    const user = db.prepare("SELECT * FROM users WHERE email=?").get(email);
    if (
      !user ||
      !timingSafeEqual(
        Buffer.from(digest(code)),
        Buffer.from(user.recovery as string),
      )
    )
      throw new DomainError(
        "INVALID_RECOVERY",
        "Email or recovery key is incorrect.",
      );
    const recoveryCode = randomBytes(20).toString("hex");
    const hash = await hashPassword(password);
    db.exec("BEGIN IMMEDIATE");
    try {
      db.prepare("UPDATE users SET password=?,recovery=? WHERE id=?").run(
        hash,
        digest(recoveryCode),
        user.id,
      );
      db.prepare("DELETE FROM sessions WHERE uid=?").run(user.id);
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
    res.json({ ok: true, recoveryCode });
  });
  const middleware = async (
    req: Request,
    _res: Response,
    next: NextFunction,
  ) => {
    try {
      const token =
        req.headers.authorization?.replace(/^Bearer /, "") ||
        req.cookies.folio_session;
      if (!token) throw new Error("missing");
      const { payload } = await jwtVerify(token, secret, {
        issuer: "folio-local",
        audience: "folio-api",
        algorithms: ["HS256"],
      });
      if (
        !db
          .prepare("SELECT id FROM sessions WHERE id=? AND uid=? AND expires>?")
          .get(payload.jti!, payload.sub!, Math.floor(Date.now() / 1000))
      )
        throw new Error("session");
      req.identity = {
        uid: payload.sub!,
        email: String(payload.email),
        name: String(payload.name),
      };
      next();
    } catch {
      next(new DomainError("UNAUTHORIZED", "Please sign in to continue.", 401));
    }
  };
  app.post("/api/auth/logout", middleware, async (req, res) => {
    const { payload } = await jwtVerify(
      req.headers.authorization?.replace(/^Bearer /, "") ||
        req.cookies.folio_session,
      secret,
    );
    db.prepare("DELETE FROM sessions WHERE id=?").run(payload.jti!);
    res.clearCookie("folio_session", { path: "/api" });
    res.json({ ok: true });
  });
  return middleware;
}
