import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { AuthCard, AuthFormSkeleton } from "@/components/shared/auth-card";
import { getCurrentSession } from "@/lib/auth/session-cookie";
import { TwoFactorSetup } from "@/modules/auth/components/admin-auth-forms";

export const metadata: Metadata = { title: "Set up two-factor authentication", robots: { index: false, follow: false } };

export default function TwoFactorSetupPage() {
  return (
    <AuthCard eyebrow="SECURE YOUR ACCOUNT" title="Set up two-factor authentication" logoHref="/admin/login" wide>
      <Suspense fallback={<AuthFormSkeleton fields={1} />}>
        <SetupGate />
      </Suspense>
    </AuthCard>
  );
}

async function SetupGate() {
  const session = await getCurrentSession();
  if (!session || session.user.type !== "STAFF") redirect("/admin/login");
  // Already enrolled: setup is never offered again (it would let a stolen
  // password replace the existing authenticator).
  if (session.user.twoFactorEnabled) redirect(session.twoFactorVerified ? "/admin" : "/admin/two-factor");
  return <TwoFactorSetup />;
}
