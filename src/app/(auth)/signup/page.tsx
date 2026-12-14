import type { Metadata } from "next";
import { SignupForm } from "./SignupForm";

export const metadata: Metadata = { title: "افتح متجرك" };

export default function SignupPage() {
  return <SignupForm />;
}
