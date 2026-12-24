import { lazy, Suspense, useEffect, useState, type FormEvent } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowRight,
  Eye,
  EyeOff,
  LockKeyhole,
  Mail,
  LogOut,
  ShieldCheck,
} from "lucide-react";
import "@fontsource-variable/inter";
import "./style.css";
import "./tools.css";
import Store from "./Store";

import mark from "./mark.svg";
import { api, ApiError } from "./api";

const Dashboard = lazy(() => import("./Dashboard"));
function Brand() {
  return (
    <div className="brand">
      <img src={mark} alt="" />
      Sales Change Intelligence
    </div>
  );
}
type User = { email: string };

function Login({
  onLogin,
  expired,
}: {
  onLogin: (u: User) => void;
  expired: boolean;
}) {
  const [visible, show] = useState(false);
  const [error, setError] = useState(
    expired ? "Your session expired. Sign in to continue." : "",
  );
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email")).trim();
    const password = String(form.get("password"));
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))
      return setError("Enter a valid email address.");
    if (!password) return setError("Enter your password.");
    setError("");
    setBusy(true);
    try {
      onLogin(await api<User>("login", { email, password }));
    } catch (e) {
      setError(
        e instanceof TypeError
          ? "Unable to connect. Check your connection and try again."
          : (e as Error).message,
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="login">
      <section className="signin">
        <Brand />
        <form onSubmit={submit} noValidate>
          <h1>Welcome back</h1>
          <p>Sign in to your sales intelligence dashboard.</p>
          <label htmlFor="email">Email address</label>
          <div className="input">
            <Mail />
            <input
              id="email"
              name="email"
              autoComplete="username"
              placeholder="you@company.com"
              type="email"
              required
            />
          </div>
          <label htmlFor="password">Password</label>
          <div className="input">
            <LockKeyhole />
            <input
              id="password"
              type={visible ? "text" : "password"}
              name="password"
              placeholder="Enter your password"
              autoComplete="current-password"
              required
            />
            <button
              type="button"
              aria-label={visible ? "Hide password" : "Show password"}
              onClick={() => show(!visible)}
            >
              {visible ? <EyeOff /> : <Eye />}
            </button>
          </div>
          {error && (
            <div className="error" role="alert">
              {error}
            </div>
          )}
          <button className="primary" disabled={busy}>
            {busy ? "Signing in…" : "Sign in"} <ArrowRight size={19} />
          </button>
        </form>
        <div className="secure">
          <ShieldCheck size={16} /> Secure sign-in
        </div>
      </section>
      <section className="visual">
        <Store />
        <h2>See what changed in sales.</h2>
        <p>
          Spot unusual weeks, compare actuals to expectations, and trace the gap
          back to individual products.
        </p>
      </section>
    </main>
  );
}
function App() {
  const [user, setUser] = useState<User | null>();
  const [expired, setExpired] = useState(false);
  const [error, setError] = useState("");
  function enter(u: User | null) {
    setUser(u);
    setError("");
    history.replaceState(null, "", u ? "/" + location.search : "/login");
  }
  useEffect(() => {
    const controller = new AbortController();
    api<User>("session", undefined, controller.signal)
      .then(enter)
      .catch((e) => {
        if (controller.signal.aborted) return;
        if (e instanceof ApiError && e.status === 401) enter(null);
        else setError("Could not restore your session.");
      });
    function expire() {
      setExpired(location.pathname !== "/login");
      enter(null);
    }
    window.addEventListener("expired", expire);
    return () => {
      controller.abort();
      window.removeEventListener("expired", expire);
    };
  }, []);
  useEffect(() => {
    if (!user) return;
    const controller = new AbortController();
    async function verify() {
      if (document.hidden) return;
      try {
        const current = await api<User>(
          "session",
          undefined,
          controller.signal,
        );
        if (!controller.signal.aborted && current.email !== user!.email)
          location.reload();
      } catch (e) {
        if (
          !controller.signal.aborted &&
          e instanceof ApiError &&
          e.status === 401
        )
          window.dispatchEvent(new Event("expired"));
      }
    }
    const timer = window.setInterval(verify, 60000);
    document.addEventListener("visibilitychange", verify);
    return () => {
      controller.abort();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", verify);
    };
  }, [user]);
  async function logout() {
    try {
      await api("logout", {});
      setExpired(false);
      enter(null);
    } catch {
      setError("Could not sign out. Please try again.");
    }
  }
  if (user === undefined)
    return (
      <div className="state">
        {error || "Restoring session…"}
        {error && <button onClick={() => location.reload()}>Retry</button>}
      </div>
    );
  if (!user) return <Login expired={expired} onLogin={enter} />;
  return (
    <>
      <header>
        <div className="wrap nav">
          <Brand />
          <div className="account">
            <span className="avatar">{user.email[0].toUpperCase()}</span>
            <span className="email">{user.email}</span>
            <button onClick={logout} aria-label="Sign out">
              <LogOut size={17} />
              <span>Sign out</span>
            </button>
          </div>
        </div>
      </header>
      {error && (
        <div role="alert" className="error">
          {error}
        </div>
      )}
      <Suspense fallback={<div className="state">Loading sales…</div>}>
        <Dashboard />
      </Suspense>
    </>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
