import type { Metadata } from "next";

import { AuthCard } from "@/components/shared/auth-card";
import { RegisterForm } from "@/modules/auth/components/customer-auth-forms";

export const metadata: Metadata = { title: "Create account", robots: { index: false } };

export default function RegisterPage() {
  return (
    <AuthCard
      eyebrow="JOIN SHREE COLLECTION"
      title="Create your account"
      description="Track orders, save your wishlist and check out faster."
      wide
    >
      <RegisterForm />
    </AuthCard>
  );
}
