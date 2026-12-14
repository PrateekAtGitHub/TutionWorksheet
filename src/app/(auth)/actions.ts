"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { safeNext } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";

export type FormState = { error?: string; message?: string };

async function origin() {
  const h = await headers();
  const o = h.get("origin");
  if (o) return o;
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? "http";
  return `${proto}://${host}`;
}

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function signUp(_: FormState, fd: FormData): Promise<FormState> {
  const centreName = str(fd, "centre_name");
  const email = str(fd, "email").toLowerCase();
  const password = String(fd.get("password") ?? "");
  if (!centreName) return { error: "Please enter your centre's name." };
  if (!EMAIL.test(email)) return { error: "Please enter a valid email address." };
  if (password.length < 8) return { error: "Password must be at least 8 characters." };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: `${await origin()}/auth/callback?next=/builder`,
      data: { centre_name: centreName.slice(0, 120) },
    },
  });
  if (error) {
    if (/rate limit/i.test(error.message)) return { error: "Too many sign-up emails right now. Please try again in a few minutes." };
    if (/password/i.test(error.message)) return { error: error.message };
    console.error("signUp failed:", error.message);
    return { error: "Could not create the account. Please try again." };
  }
  // With "Confirm email" off, Supabase signs the user in straight away.
  if (data.session) redirect("/builder");
  // Same message whether or not the email already exists, so accounts can't be probed.
  return { message: `We've sent a confirmation link to ${email}. Click it to activate your account.` };
}

export async function logIn(_: FormState, fd: FormData): Promise<FormState> {
  const email = str(fd, "email").toLowerCase();
  const password = String(fd.get("password") ?? "");
  if (!email || !password) return { error: "Enter your email and password." };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    if (/not confirmed/i.test(error.message)) {
      return { error: "Please confirm your email first. Check your inbox for the link we sent." };
    }
    return { error: "Wrong email or password." };
  }
  redirect(safeNext(fd.get("next")));
}

export async function logInWithGoogle(_: FormState, fd: FormData): Promise<FormState> {
  const supabase = await createClient();
  const next = safeNext(fd.get("next"));
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${await origin()}/auth/callback?next=${encodeURIComponent(next)}` },
  });
  if (error || !data.url) {
    console.error("Google sign-in failed:", error?.message);
    return { error: "Google sign-in isn't available yet. Please use email and password." };
  }
  redirect(data.url);
}

export async function sendPasswordReset(_: FormState, fd: FormData): Promise<FormState> {
  const email = str(fd, "email").toLowerCase();
  if (!EMAIL.test(email)) return { error: "Please enter a valid email address." };
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${await origin()}/auth/callback?next=/reset-password`,
  });
  if (error) console.error("resetPasswordForEmail failed:", error.message);
  // Always the same answer, so this can't be used to discover accounts.
  return { message: `If ${email} has an account, a reset link is on its way.` };
}

export async function setNewPassword(_: FormState, fd: FormData): Promise<FormState> {
  const password = String(fd.get("password") ?? "");
  const confirm = String(fd.get("confirm") ?? "");
  if (password.length < 8) return { error: "Password must be at least 8 characters." };
  if (password !== confirm) return { error: "The two passwords don't match." };
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    return { error: /session/i.test(error.message) ? "This reset link has expired. Please request a new one." : error.message };
  }
  redirect("/builder");
}
