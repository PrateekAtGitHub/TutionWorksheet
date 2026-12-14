"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useActionState } from "react";
import { logIn, logInWithGoogle, sendPasswordReset, setNewPassword, signUp, type FormState } from "./actions";

const input =
  "w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm focus:border-teal-700 focus:outline-none focus:ring-1 focus:ring-teal-700";
const primary =
  "w-full rounded-md bg-teal-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-60";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-stone-600">{label}</span>
      {children}
    </label>
  );
}

function Notice({ state }: { state: FormState }) {
  if (state.error) return <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-800">{state.error}</p>;
  if (state.message) return <p role="status" className="rounded-md bg-teal-50 px-3 py-2 text-sm text-teal-900">{state.message}</p>;
  return null;
}

function GoogleButton({ next }: { next: string }) {
  const [state, action, pending] = useActionState(logInWithGoogle, {});
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="next" value={next} />
      <button disabled={pending} className="flex w-full items-center justify-center gap-2 rounded-md border border-stone-300 bg-white px-4 py-2.5 text-sm font-medium hover:bg-stone-50 disabled:opacity-60">
        <svg aria-hidden width="16" height="16" viewBox="0 0 48 48"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>
        {pending ? "Opening Google…" : "Continue with Google"}
      </button>
      <Notice state={state} />
    </form>
  );
}

function Divider() {
  return (
    <div className="flex items-center gap-3 text-xs text-stone-400">
      <span className="h-px flex-1 bg-stone-200" /> or <span className="h-px flex-1 bg-stone-200" />
    </div>
  );
}

export function LoginForm() {
  const params = useSearchParams();
  const next = params.get("next") ?? "/builder";
  const linkError = params.get("error") === "link";
  const [state, action, pending] = useActionState(logIn, {});
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold">Log in</h1>
        <p className="text-sm text-stone-500">Welcome back.</p>
      </div>
      {linkError && (
        <Notice state={{ error: "That link has expired or was already used. Log in, or request a new link." }} />
      )}
      <GoogleButton next={next} />
      <Divider />
      <form action={action} className="space-y-3">
        <input type="hidden" name="next" value={next} />
        <Field label="Email">
          <input name="email" type="email" autoComplete="email" required className={input} />
        </Field>
        <Field label="Password">
          <input name="password" type="password" autoComplete="current-password" required className={input} />
        </Field>
        <Notice state={state} />
        <button disabled={pending} className={primary}>{pending ? "Logging in…" : "Log in"}</button>
      </form>
      <div className="flex justify-between text-sm">
        <Link href="/forgot-password" className="text-teal-800 hover:underline">Forgot password?</Link>
        <Link href="/signup" className="text-teal-800 hover:underline">Create an account</Link>
      </div>
    </div>
  );
}

export function SignupForm() {
  const [state, action, pending] = useActionState(signUp, {});
  if (state.message) {
    return (
      <div className="space-y-4">
        <h1 className="text-xl font-semibold">Check your email</h1>
        <Notice state={state} />
        <p className="text-sm text-stone-500">Didn&apos;t get it? Check spam, or wait a minute and sign up again.</p>
        <Link href="/login" className="text-sm text-teal-800 hover:underline">Back to log in</Link>
      </div>
    );
  }
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold">Create your centre&apos;s account</h1>
        <p className="text-sm text-stone-500">3 free worksheets every month. No card needed.</p>
      </div>
      <GoogleButton next="/builder" />
      <Divider />
      <form action={action} className="space-y-3">
        <Field label="Tuition centre name">
          <input name="centre_name" required maxLength={120} placeholder="e.g. Bright Academy English Classes" className={input} />
        </Field>
        <Field label="Email">
          <input name="email" type="email" autoComplete="email" required className={input} />
        </Field>
        <Field label="Password (at least 8 characters)">
          <input name="password" type="password" autoComplete="new-password" minLength={8} required className={input} />
        </Field>
        <Notice state={state} />
        <button disabled={pending} className={primary}>{pending ? "Creating account…" : "Create account"}</button>
      </form>
      <p className="text-sm text-stone-500">
        Already have an account? <Link href="/login" className="text-teal-800 hover:underline">Log in</Link>
      </p>
    </div>
  );
}

export function ForgotPasswordForm() {
  const [state, action, pending] = useActionState(sendPasswordReset, {});
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold">Reset your password</h1>
        <p className="text-sm text-stone-500">We&apos;ll email you a link to choose a new one.</p>
      </div>
      <form action={action} className="space-y-3">
        <Field label="Email">
          <input name="email" type="email" autoComplete="email" required className={input} />
        </Field>
        <Notice state={state} />
        <button disabled={pending} className={primary}>{pending ? "Sending…" : "Send reset link"}</button>
      </form>
      <Link href="/login" className="text-sm text-teal-800 hover:underline">Back to log in</Link>
    </div>
  );
}

export function ResetPasswordForm() {
  const [state, action, pending] = useActionState(setNewPassword, {});
  return (
    <div className="space-y-5">
      <h1 className="text-xl font-semibold">Choose a new password</h1>
      <form action={action} className="space-y-3">
        <Field label="New password (at least 8 characters)">
          <input name="password" type="password" autoComplete="new-password" minLength={8} required className={input} />
        </Field>
        <Field label="Type it again">
          <input name="confirm" type="password" autoComplete="new-password" minLength={8} required className={input} />
        </Field>
        <Notice state={state} />
        <button disabled={pending} className={primary}>{pending ? "Saving…" : "Save password"}</button>
      </form>
    </div>
  );
}
