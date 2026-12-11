"use client";

import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { authenticate } from "@/app/actions";
import { ActionForm } from "@/components/action-form";

export function CredentialsForm({ register, guide, next, initialEmail, children }: {
  register: boolean; guide: boolean; next: string; initialEmail: string; children?: React.ReactNode;
}) {
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  return <ActionForm action={authenticate} pendingLabel={register ? "Creating account…" : "Signing in…"} submit={register ? "Create account" : "Log in"}>
    <input type="hidden" name="mode" value={register ? "register" : "login"} />
    <input type="hidden" name="guide" value={guide ? "1" : ""} />
    <input type="hidden" name="next" value={next} />
    <label className="field">Email address<input type="email" name="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required maxLength={254} /></label>
    <div className="field">
      <label htmlFor="account-password">Password</label>
      <div className="password-field">
        <input id="account-password" type={visible ? "text" : "password"} name="password" autoComplete={register ? "new-password" : "current-password"} value={password} onChange={(event) => setPassword(event.target.value)} required minLength={register ? 8 : undefined} maxLength={128} aria-describedby={register ? "password-hint" : undefined} />
        <button type="button" aria-label={visible ? "Hide password" : "Show password"} onClick={() => setVisible(!visible)}>{visible ? <EyeOff size={18} /> : <Eye size={18} />}</button>
      </div>
      {register && <small id="password-hint">Use at least 8 characters.</small>}
    </div>
    {children}
  </ActionForm>;
}
