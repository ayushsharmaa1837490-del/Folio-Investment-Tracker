import { initializeApp } from "firebase/app";
import {
  browserLocalPersistence,
  createUserWithEmailAndPassword,
  initializeAuth,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  type Auth,
} from "firebase/auth";

let ready: Promise<Auth> | undefined;
export function firebaseAuth() {
  return (ready ??= (async () => {
    // Hosting supplies this public web configuration; no pasted keys or secrets.
    const response = await fetch("/__/firebase/init.json");
    const config = await response.json().catch(() => null);
    if (!response.ok || !config?.apiKey || !config.projectId || !config.appId)
      throw new Error(
        "Firebase setup is unavailable. Open the deployed site or use the Firebase Hosting emulator.",
      );
    const auth = initializeAuth(initializeApp(config, "folio-hosted"), {
      persistence: browserLocalPersistence,
    });
    await auth.authStateReady();
    return auth;
  })());
}

export function authMessage(error: unknown) {
  const code = (error as { code?: string }).code;
  const messages: Record<string, string> = {
    "auth/invalid-credential": "Email or password is incorrect.",
    "auth/wrong-password": "Email or password is incorrect.",
    "auth/user-not-found": "Email or password is incorrect.",
    "auth/invalid-email": "Enter a valid email address.",
    "auth/email-already-in-use":
      "Unable to create this account. Try signing in or resetting your password.",
    "auth/weak-password":
      "Choose a stronger password that meets the site's password policy.",
    "auth/password-does-not-meet-requirements":
      "Your password does not meet the site's password policy.",
    "auth/operation-not-allowed":
      "Enable Email/Password in Firebase Console → Authentication → Sign-in method.",
    "auth/configuration-not-found":
      "Open Firebase Console → Authentication → Get started, then enable Email/Password.",
    "auth/too-many-requests": "Too many attempts. Wait a little and try again.",
    "auth/network-request-failed":
      "Unable to reach Firebase. Check your internet connection.",
    "auth/user-disabled": "This account is disabled. Contact the site owner.",
  };
  return code
    ? messages[code] || "Sign-in could not complete. Please try again."
    : (error as Error).message;
}

export async function hostedAuthRequest(
  path: string,
  options: RequestInit = {},
) {
  if (options.method !== "POST") throw new Error("Use the sign-in form.");
  try {
    const auth = await firebaseAuth();
    const body = JSON.parse(String(options.body || "{}"));
    const email = String(body.email || "").trim();
    if (path === "/auth/login") {
      await signInWithEmailAndPassword(
        auth,
        email,
        String(body.password || ""),
      );
    } else if (path === "/auth/register") {
      const name = String(body.name || "").trim();
      const password = String(body.password || "");
      if (
        !name ||
        name.length > 80 ||
        password.length < 10 ||
        password.length > 128
      )
        throw new Error("Enter your name and a password of 10–128 characters.");
      const result = await createUserWithEmailAndPassword(
        auth,
        email,
        password,
      );
      // Account creation succeeds independently of the optional display name.
      await updateProfile(result.user, { displayName: name }).catch(() => {});
    } else if (path === "/auth/forgot") {
      try {
        await sendPasswordResetEmail(auth, email);
      } catch (error) {
        if ((error as { code?: string }).code !== "auth/user-not-found")
          throw error;
      }
      return Response.json({
        message:
          "If an account exists, a password-reset link has been sent. Check your inbox and spam folder.",
      });
    } else if (path === "/auth/logout") {
      await signOut(auth);
    } else throw new Error("This sign-in action is not supported.");
    return Response.json({ ok: true });
  } catch (error) {
    throw new Error(authMessage(error));
  }
}
