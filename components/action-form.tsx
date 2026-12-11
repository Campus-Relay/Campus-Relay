"use client";

import { useActionState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";

type State = { error?: string; success?: string };
export type FormAction = (state: State, form: FormData) => Promise<State>;

export function ActionForm({ action, children, resetAfterSuccess, compact, className = "", submit, pressed, pendingLabel = "Saving…", variant }: {
  action: FormAction; children?: React.ReactNode; resetAfterSuccess?: boolean; compact?: boolean;
  className?: string; submit: React.ReactNode; pressed?: boolean; pendingLabel?: string; variant?: "default" | "outline" | "ghost";
}) {
  const [state, handler, pending] = useActionState(action, {});
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (resetAfterSuccess && state.success) form.current?.reset();
  }, [resetAfterSuccess, state]);
  return <form ref={form} action={handler} className={"form " + className}>
    {children}
    <Button disabled={pending} variant={variant ?? (compact ? "outline" : "default")} size={compact ? "sm" : "default"} aria-pressed={pressed}>{pending ? pendingLabel : submit}</Button>
    {state.error && <p role="alert" className="notice error">{state.error}</p>}
    {state.success && <p role="status" className={compact ? "sr-only" : "notice"}>{state.success}</p>}
  </form>;
}
