import { useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import {
  passwordRules,
  registrationRoles,
  type AuthenticationResponse,
} from "@mindora/shared";
import { loginDestination, useAuth } from "../modules/auth/context";
import { apiClient, errorMessage } from "../services/api-client";

export function AuthPage({ register = false }: { register?: boolean }) {
  const [showPassword, setShowPassword] = useState(false);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const { login } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const label = register ? "Create account" : "Log in";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (working) return;
    setError("");
    const fields = new FormData(event.currentTarget);
    const email = String(fields.get("email")).trim();
    const password = String(fields.get("password"));
    const displayName = String(fields.get("displayName") ?? "").trim();
    if (register && !displayName) {
      setError("Enter your display name.");
      return;
    }
    const passwordLength = [...password].length;
    if (
      passwordLength > passwordRules.maxLength ||
      (register && passwordLength < passwordRules.minLength)
    ) {
      setError(
        register
          ? "Use a password with 15 to 128 characters."
          : "Use at most 128 characters.",
      );
      return;
    }
    if (register && password !== fields.get("confirmation")) {
      setError("Your passwords must match.");
      return;
    }
    setWorking(true);
    try {
      if (register) {
        const { data } = await apiClient.post<AuthenticationResponse>(
          "/auth/register",
          {
            displayName,
            email,
            password,
            role: fields.get("role"),
          },
        );
        if (!data.success) throw new Error(data.error.message);
        void navigate("/login", { replace: true, state: { registered: true } });
      } else {
        const user = await login({ email, password });
        void navigate(loginDestination(user.role, location.state?.from), {
          replace: true,
        });
      }
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setWorking(false);
    }
  }

  return (
    <section className="workspace-card auth-card" aria-labelledby="auth-title">
      <h1 id="auth-title">{label}</h1>
      {!register && location.state?.registered === true && (
        <p role="status">Account created. Log in to continue.</p>
      )}
      <form onSubmit={submit} aria-busy={working}>
        {register && (
          <label>
            Display name{" "}
            <input
              name="displayName"
              autoComplete="name"
              required
              maxLength={100}
            />
          </label>
        )}
        <label>
          Email{" "}
          <input
            name="email"
            type="email"
            autoComplete="username"
            required
            maxLength={254}
          />
        </label>
        <label>
          Password{" "}
          <input
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete={register ? "new-password" : "current-password"}
            required
            aria-describedby={register ? "password-guidance" : undefined}
          />
        </label>
        <button
          className="password-toggle"
          type="button"
          onClick={() => setShowPassword((value) => !value)}
        >
          {showPassword ? "Hide password" : "Show password"}
        </button>
        {register && (
          <>
            <p id="password-guidance">
              Use 15 to 128 characters. A long passphrase works well.
            </p>
            <label>
              Confirm password{" "}
              <input
                name="confirmation"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                required
              />
            </label>
            <fieldset>
              <legend>Account type</legend>
              {registrationRoles.map((role) => (
                <label className="account-option" key={role}>
                  <input type="radio" name="role" value={role} required />
                  <span>
                    <strong>
                      {role === "PARENT" ? "Parent" : "Specialist"}
                    </strong>
                    <br />
                    {role === "PARENT"
                      ? "Support your child’s assigned activities and follow their progress."
                      : "Create personalized activities and manage authorized child profiles."}
                  </span>
                </label>
              ))}
            </fieldset>
          </>
        )}
        {error && (
          <p className="auth-error" role="alert">
            {error}
          </p>
        )}
        <button className="button-link" type="submit" disabled={working}>
          {working ? "Please wait…" : label}
        </button>
      </form>
      {register ? (
        <Link to="/login">Already have an account? Log in</Link>
      ) : (
        <Link to="/register">Create a MINDORA account</Link>
      )}
    </section>
  );
}
