import type { Metadata } from "next";
import { SignupForm } from "../forms";

export const metadata: Metadata = { title: "Sign up · Worksheet Studio" };

export default function SignupPage() {
  return <SignupForm />;
}
