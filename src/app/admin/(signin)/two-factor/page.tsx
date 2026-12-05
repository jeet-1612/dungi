import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { AuthCard, AuthFormSkeleton } from "@/components/shared/auth-card";
import { getCurrentSession } from "@/lib/auth/session-cookie";
import { TwoFactorChallengeForm } from "@/modules/auth/components/admin-auth-forms";

export const metadata: Metadata = { title: "Two-factor verification", robots: { index: false, follow: false } };

export default function TwoFactorPage() {
  return (
    <AuthCard eyebrow="STEP 2 OF 2" title="Two-factor verification" description="Enter the code from your authenticator app." logoHref="/admin/login">
      <Suspense fallback={<AuthFormSkeleton fields={1} />}>
        <ChallengeGate />
      </Suspense>
    </AuthCard>
  );
}

async function ChallengeGate() {
  const session = await getCurrentSession();
  if (!session || session.user.type !== "STAFF") redirect("/admin/login");
  if (session.twoFactorVerified) redirect("/admin");
  if (!session.user.twoFactorEnabled) redirect("/admin/two-factor/setup");
  return <TwoFactorChallengeForm />;
}
