import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { FormMessage } from "@/components/forms/form-controls";
import { AuthCard, AuthFormSkeleton } from "@/components/shared/auth-card";
import { ResetPasswordForm } from "@/modules/auth/components/customer-auth-forms";

export const metadata: Metadata = { title: "Choose a new password", robots: { index: false }, referrer: "no-referrer" };

export default function ResetPasswordPage({ searchParams }: PageProps<"/reset-password">) {
  return (
    <AuthCard eyebrow="ACCOUNT RECOVERY" title="Choose a new password" description="You will be signed out of all devices after changing it.">
      <Suspense fallback={<AuthFormSkeleton />}>
        <ResetContent searchParams={searchParams} />
      </Suspense>
    </AuthCard>
  );
}

async function ResetContent({ searchParams }: Pick<PageProps<"/reset-password">, "searchParams">) {
  const { token } = await searchParams;
  if (typeof token !== "string" || token.length < 20) {
    return (
      <div className="space-y-4">
        <FormMessage status="error" message="This reset link is incomplete. Please use the full link from your email." />
        <Link href="/forgot-password" className="text-sm font-semibold text-wine hover:underline">
          Request a new link
        </Link>
      </div>
    );
  }
  return <ResetPasswordForm token={token} />;
}
