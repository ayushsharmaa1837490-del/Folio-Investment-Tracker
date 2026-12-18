import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";

const sdk = vi.hoisted(() => ({
  auth: {
    currentUser: null as null | {
      uid: string;
      displayName: string;
      email: string;
    },
    authStateReady: vi.fn(),
  },
  app: vi.fn(),
  init: vi.fn(),
  login: vi.fn(),
  register: vi.fn(),
  logout: vi.fn(),
  reset: vi.fn(),
  profile: vi.fn(),
}));
vi.mock("firebase/app", () => ({ initializeApp: sdk.app }));
vi.mock("firebase/auth", () => ({
  initializeAuth: sdk.init,
  browserLocalPersistence: "sdk-persistence",
  signInWithEmailAndPassword: sdk.login,
  createUserWithEmailAndPassword: sdk.register,
  signOut: sdk.logout,
  sendPasswordResetEmail: sdk.reset,
  updateProfile: sdk.profile,
}));
const alice = {
  uid: "alice",
  displayName: "Alice",
  email: "alice@example.invalid",
};
const bob = { uid: "bob", displayName: "Bob", email: "bob@example.invalid" };
const post = (body = {}) => ({ method: "POST", body: JSON.stringify(body) });
beforeEach(() => {
  vi.resetModules();
  vi.resetAllMocks();
  sdk.auth.currentUser = null;
  sdk.auth.authStateReady.mockResolvedValue(undefined);
  sdk.init.mockReturnValue(sdk.auth);
  sdk.profile.mockResolvedValue(undefined);
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(
      Response.json({
        apiKey: "public-test-config",
        projectId: "test-project",
        appId: "test-app",
      }),
    ),
  );
});
afterEach(() => vi.unstubAllGlobals());

describe("Hosted Firebase sign-in", () => {
  it("loads public Hosting config once and lets the SDK manage persistence", async () => {
    const { firebaseAuth } = await import("../src/firebase-auth");
    await Promise.all([firebaseAuth(), firebaseAuth()]);
    expect(fetch).toHaveBeenCalledExactlyOnceWith("/__/firebase/init.json");
    expect(sdk.init).toHaveBeenCalledWith(undefined, {
      persistence: "sdk-persistence",
    });
  });
  it("fails closed when Hosting config is missing", async () => {
    vi.mocked(fetch).mockResolvedValue(new Response("<html>fallback</html>"));
    const { firebaseAuth } = await import("../src/firebase-auth");
    await expect(firebaseAuth()).rejects.toThrow(/Firebase setup/);
    expect(sdk.init).not.toHaveBeenCalled();
  });
  it("uses real SDK sign-in and never returns credentials in app responses", async () => {
    const { hostedAuthRequest } = await import("../src/firebase-auth");
    const body = {
      email: " alice@example.invalid ",
      password: "synthetic-test-password",
    };
    const res = await hostedAuthRequest("/auth/login", post(body));
    expect(sdk.login).toHaveBeenCalledWith(
      sdk.auth,
      alice.email,
      body.password,
    );
    expect(await res.json()).toEqual({ ok: true });
    sdk.login.mockRejectedValue({ code: "auth/invalid-credential" });
    await expect(hostedAuthRequest("/auth/login", post(body))).rejects.toThrow(
      "Email or password is incorrect.",
    );
  });
  it("registers with the SDK, sets the name, and reports a disabled provider", async () => {
    const { hostedAuthRequest } = await import("../src/firebase-auth");
    sdk.register.mockResolvedValue({ user: alice });
    const body = {
      email: alice.email,
      name: "Alice",
      password: "synthetic-test-password",
    };
    await hostedAuthRequest("/auth/register", post(body));
    expect(sdk.profile).toHaveBeenCalledWith(alice, { displayName: "Alice" });
    sdk.register.mockRejectedValue({ code: "auth/operation-not-allowed" });
    await expect(
      hostedAuthRequest("/auth/register", post(body)),
    ).rejects.toThrow(/Enable Email\/Password/);
  });
  it("sends reset mail without disclosing whether an account exists, and signs out", async () => {
    const { hostedAuthRequest } = await import("../src/firebase-auth");
    const known = await (
      await hostedAuthRequest("/auth/forgot", post({ email: alice.email }))
    ).json();
    sdk.reset.mockRejectedValue({ code: "auth/user-not-found" });
    const missing = await (
      await hostedAuthRequest("/auth/forgot", post({ email: bob.email }))
    ).json();
    expect(missing).toEqual(known);
    await hostedAuthRequest("/auth/logout", post());
    expect(sdk.logout).toHaveBeenCalledExactlyOnceWith(sdk.auth);
  });
  it("denies signed-out access, separates account data, and preserves earlier guest data", async () => {
    const records = new Map<string, string>([
      ["folio-browser-demo-v1", "existing guest data"],
    ]);
    const store = {
      getItem: vi.fn((key: string) => records.get(key) ?? null),
      setItem: (key: string, value: string) => records.set(key, value),
    };
    vi.stubGlobal("localStorage", store);
    const { demoRequest } = await import("../src/demo");
    await expect(demoRequest("/profile")).rejects.toThrow(/Sign in/);
    expect(store.getItem).not.toHaveBeenCalled();
    sdk.auth.currentUser = alice;
    expect(await (await demoRequest("/transactions")).json()).toEqual([]);
    await demoRequest("/goal", {
      method: "PUT",
      body: JSON.stringify({ goal: { name: "Alice goal", target: "1000" } }),
    });
    expect((await (await demoRequest("/profile")).json()).uid).toBe(alice.uid);
    await demoRequest("/demo/seed", post());
    expect(await (await demoRequest("/transactions")).json()).toHaveLength(12);
    sdk.auth.currentUser = bob;
    expect((await (await demoRequest("/workspace")).json()).goal).toBeNull();
    expect(await (await demoRequest("/transactions")).json()).toEqual([]);
    expect((await (await demoRequest("/profile")).json()).email).toBe(
      bob.email,
    );
    sdk.auth.currentUser = alice;
    expect((await (await demoRequest("/workspace")).json()).goal.name).toBe(
      "Alice goal",
    );
    expect(await (await demoRequest("/transactions")).json()).toHaveLength(12);
    expect(records.get("folio-browser-demo-v1")).toBe("existing guest data");
    store.getItem.mockImplementation((key) => {
      sdk.auth.currentUser = bob;
      return records.get(key) ?? null;
    });
    await expect(demoRequest("/profile")).rejects.toThrow(/sign-in changed/);
  });
});
