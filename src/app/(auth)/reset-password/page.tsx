import type { Metadata } from "next";
import { ResetPasswordForm } from "../forms";

export const metadata: Metadata = { title: "New password · Worksheet Studio" };

// Reached from the email link via /auth/callback, which signs the user in first.
export default function ResetPasswordPage() {
  return <ResetPasswordForm />;
}
