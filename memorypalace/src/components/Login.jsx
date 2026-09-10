import { useState } from "react";
import "./Login.css";

function UserIcon() {
  return (
    <svg
      className="field-icon"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
      <circle cx="12" cy="7" r="4" />
    </svg>
  );
}

function LockIcon() {
  return (
    <svg
      className="field-icon"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </svg>
  );
}

export default function Login({ onLogin }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  function handleSubmit(e) {
    e.preventDefault();
    setError("");

    if (!email.trim() || !password) {
      setError("Enter your email and password to enter the palace.");
      return;
    }

    setSubmitting(true);

    // Placeholder auth — replace with your real API call.
    setTimeout(() => {
      setSubmitting(false);
      onLogin?.({ email: email.trim(), remember });
    }, 700);
  }

  return (
    <div className="login-page">
      <form className="login-card" onSubmit={handleSubmit} noValidate>
        <div className="login-wordmark">
          <b>Memory Palace</b> <i>neural access</i>
        </div>

        <p className="login-subtitle">
          Authenticate to unlock your palace of fragments and enter the
          interactive mind.
        </p>

        {error && <p className="login-error">{error}</p>}

        <div className="login-field">
          <input
            type="email"
            name="email"
            placeholder="Email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <UserIcon />
        </div>

        <div className="login-field">
          <input
            type="password"
            name="password"
            placeholder="Password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <LockIcon />
        </div>

        <div className="login-row">
          <label className="login-remember">
            <input
              type="checkbox"
              checked={remember}
              onChange={(e) => setRemember(e.target.checked)}
            />
            Remember me
          </label>
          <a className="login-link" href="#forgot">
            Forgot password?
          </a>
        </div>

        <button className="login-submit" type="submit" disabled={submitting}>
          {submitting ? "Connecting…" : "Enter the palace"}
        </button>

        <p className="login-footer">
          No neural imprint yet? <a href="#signup">Create an account</a>
        </p>
      </form>
    </div>
  );
}