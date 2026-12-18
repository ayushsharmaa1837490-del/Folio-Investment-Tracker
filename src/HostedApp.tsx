import { onAuthStateChanged, type User } from "firebase/auth";
import { lazy, Suspense, useEffect, useState } from "react";
import { authMessage, firebaseAuth } from "./firebase-auth";
import { Auth } from "./screens/Auth";
import { ErrorBox, Logo } from "./ui";
import { openJudge } from "./api";
const App = lazy(() => import("./App"));

export default function HostedApp() {
  const [user, setUser] = useState<User | null>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let alive = true;
    let unsubscribe = () => {};
    firebaseAuth()
      .then((auth) => {
        if (alive)
          unsubscribe = onAuthStateChanged(auth, setUser, (e) =>
            setError(authMessage(e)),
          );
      })
      .catch((e) => {
        if (alive) setError(authMessage(e));
      });
    return () => {
      alive = false;
      unsubscribe();
    };
  }, []);
  if (error || user === undefined)
    return (
      <div className="app-loading">
        <Logo />
        {error ? (
          <>
            <ErrorBox message={error} />
            <button className="button" onClick={() => location.reload()}>
              Retry
            </button>
          </>
        ) : (
          <p>Checking your sign-in…</p>
        )}
        <button className="button primary" onClick={openJudge}>
          Explore judge demo
        </button>
      </div>
    );
  // Keep the form mounted until registration/profile updates have finished.
  if (!user || pending)
    return <Auth onLogin={() => {}} onPending={setPending} />;
  return (
    <Suspense
      fallback={<div className="app-loading">Opening your portfolio…</div>}
    >
      <App key={user.uid} />
    </Suspense>
  );
}
