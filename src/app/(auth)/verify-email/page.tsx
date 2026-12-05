import type { Metadata } from "next";
import { Suspense } from "react";

import { FormMessage } from "@/components/forms/form-controls";
import { AuthCard, AuthFormSkeleton } from "@/components/shared/auth-card";
import { VerifyEmailForm } from "@/modules/auth/components/customer-auth-forms";

export const metadata: Metadata = { title: "Verify email", robots: { index: false }, referrer: "no-referrer" };

export default function VerifyEmailPage({ searchParams }: PageProps<"/verify-email">) {
  return (
    <AuthCard eyebrow="ALMOST THERE" title="Verify your email" description="Confirm this email address belongs to you.">
      <Suspense fallback={<AuthFormSkeleton fields={0} />}>
        <VerifyContent searchParams={searchParams} />
      </Suspense>
    </AuthCard>
  );
}

async function VerifyContent({ searchParams }: Pick<PageProps<"/verify-email">, "searchParams">) {
  const { token } = await searchParams;
  if (typeof token !== "string" || token.length < 20) {
    return <FormMessage status="error" message="This verification link is incomplete. Please use the full link from your email." />;
  }
  return <VerifyEmailForm token={token} />;
}
