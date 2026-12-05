import type { Metadata } from "next";

import { AuthCard } from "@/components/shared/auth-card";
import { ForgotPasswordForm } from "@/modules/auth/components/customer-auth-forms";

export const metadata: Metadata = { title: "Forgot password", robots: { index: false } };

export default function ForgotPasswordPage() {
  return (
    <AuthCard
      eyebrow="ACCOUNT RECOVERY"
      title="Forgot your password?"
      description="Enter the email you use for SHREE COLLECTION and we will send you a link to choose a new password."
    >
      <ForgotPasswordForm />
    </AuthCard>
  );
}
