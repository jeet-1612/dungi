import type { Metadata } from "next";

import { AuthCard } from "@/components/shared/auth-card";
import { AdminLoginForm } from "@/modules/auth/components/admin-auth-forms";

export const metadata: Metadata = { title: "Staff sign in", robots: { index: false, follow: false } };

export default function AdminLoginPage() {
  return (
    <AuthCard eyebrow="SHREE COLLECTION" title="Store Studio" description="Sign in with your staff account." logoHref="/admin/login">
      <AdminLoginForm />
    </AuthCard>
  );
}
