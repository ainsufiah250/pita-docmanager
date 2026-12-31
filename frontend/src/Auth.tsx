import { useEffect, useState } from "react";
import App from "./App";
import { changePassword, errorText, getAuthStatus, login, logout, setupAdmin, SIGNED_OUT, type User } from "./api";

/** Shows the login page first. The website itself is shown only after a person has logged in. */
export default function Auth() {
  const [user, setUser] = useState<User | null>(null);
  const [setupNeeded, setSetupNeeded] = useState(false);
  const [state, setState] = useState<"loading" | "ready" | "offline">("loading");
  const [changing, setChanging] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    getAuthStatus()
      .then((s) => {
        setUser(s.user);
        setSetupNeeded(s.setupNeeded);
        setState("ready");
      })
      .catch(() => setState("offline"));

    // The backend no longer accepts this person: the time is over, or the account was turned off.
    const onSignedOut = () => {
      setUser((u) => {
        if (u) setMessage("You have been logged out. Please log in again.");
        return null;
      });
      setChanging(false);
    };
    window.addEventListener(SIGNED_OUT, onSignedOut);
    return () => window.removeEventListener(SIGNED_OUT, onSignedOut);
  }, []);

  async function onLogout() {
    try {
      await logout();
      setMessage("");
      setUser(null);
    } catch {
      window.alert("Could not log out. Is the backend running?");
    }
  }

  function enter(u: User) {
    setMessage("");
    setSetupNeeded(false);
    setChanging(false);
    setUser(u);
  }

  if (state === "loading") return <Page title="Document Manager"><p className="sub">Loading...</p></Page>;
  if (state === "offline") {
    return <Page title="Document Manager"><div className="error">Cannot reach the backend. Start it, then refresh this page.</div></Page>;
  }
  if (setupNeeded && !user) return <Setup onDone={enter} />;
  if (!user) return <Login message={message} onDone={enter} />;
  if (user.mustChangePassword) return <Password first onDone={enter} onCancel={onLogout} />;

  return (
    <>
      <App user={user} onLogout={onLogout} onChangePassword={() => setChanging(true)} />
      {changing && <div className="overlay"><Password onDone={enter} onCancel={() => setChanging(false)} /></div>}
    </>
  );
}

/* ---------- The three forms ---------- */

function Login({ message, onDone }: { message: string; onDone: (u: User) => void }) {
  return (
    <Page title="Log in" about="Use the account from the CDO Office Manager.">
      {message && <p className="notice" role="status">{message}</p>}
      <Form button="Log in" onSubmit={async (f) => onDone(await login(f.email, f.password))}>
        <Email />
        <label>Password<input name="password" type="password" autoComplete="current-password" required /></label>
      </Form>
      <p className="hint">Forgot your password? Ask the CDO Office Manager to reset it.</p>
    </Page>
  );
}

function Setup({ onDone }: { onDone: (u: User) => void }) {
  return (
    <Page title="Create the first CDO Office Manager account" about="This page is shown only once. The CDO Office Manager can add the other users later.">
      <Form button="Create account" onSubmit={async (f) => onDone(await setupAdmin(f.name, f.email, f.password))}>
        <label>Name<input name="name" maxLength={100} autoComplete="name" required /></label>
        <Email />
        <NewPassword label="Password" />
      </Form>
    </Page>
  );
}

function Password({ first = false, onDone, onCancel }: { first?: boolean; onDone: (u: User) => void; onCancel: () => void }) {
  const box = (
    <Form button="Save password" onCancel={onCancel} cancel={first ? "Log out" : "Cancel"}
          onSubmit={async (f) => onDone(await changePassword(f.current, f.password))}>
      <label>{first ? "Temporary password" : "Current password"}
        <input name="current" type="password" autoComplete="current-password" required />
      </label>
      <NewPassword label="New password" />
    </Form>
  );
  if (first) return <Page title="Choose your own password" about="Your password was made by the CDO Office Manager, so please change it now.">{box}</Page>;
  return <div className="card login-card" role="dialog" aria-modal="true" aria-label="Change password"><h1>Change password</h1>{box}</div>;
}

/* ---------- Shared parts ---------- */

function Page({ title, about, children }: { title: string; about?: string; children: React.ReactNode }) {
  return (
    <main className="login-page">
      <div className="card login-card">
        <div className="brand">
          <img src="/favicon.svg" alt="" />
          <div><strong>Document Manager</strong><span>CDO’s Office, UMT</span></div>
        </div>
        <div>
          <h1>{title}</h1>
          {about && <p className="sub">{about}</p>}
        </div>
        {children}
      </div>
    </main>
  );
}

const Email = () => <label>Email<input name="email" type="email" maxLength={150} autoComplete="username" required /></label>;

function NewPassword({ label }: { label: string }) {
  return (
    <>
      <label>{label} <span className="hint">(at least 8 characters)</span>
        <input name="password" type="password" minLength={8} maxLength={72} autoComplete="new-password" required />
      </label>
      <label>Write it again<input name="again" type="password" autoComplete="new-password" required /></label>
    </>
  );
}

interface FormProps {
  button: string;
  cancel?: string;
  onCancel?: () => void;
  onSubmit: (fields: Record<string, string>) => Promise<void>;
  children: React.ReactNode;
}

/** Sends the fields, and shows the message of the backend when something is wrong. */
function Form({ button, cancel, onCancel, onSubmit, children }: FormProps) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fields = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    if ("again" in fields && fields.again !== fields.password) return setError("The two passwords are not the same.");
    setBusy(true);
    setError("");
    try {
      await onSubmit(fields);
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  }

  return (
    <form className="stack" onSubmit={submit}>
      {children}
      {error && <div className="error" role="alert">{error}</div>}
      <div className="row">
        {onCancel && <button type="button" onClick={onCancel}>{cancel}</button>}
        <button type="submit" className="primary" disabled={busy}>{busy ? "Please wait..." : button}</button>
      </div>
    </form>
  );
}
