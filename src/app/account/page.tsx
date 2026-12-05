import { LogOut, MailWarning, ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";

import { FormMessage } from "@/components/forms/form-controls";
import { AuthCard, AuthFormSkeleton } from "@/components/shared/auth-card";
import { Button } from "@/components/ui/button";
import { requireCustomer } from "@/lib/rbac/authorize";
import { logoutAction } from "@/modules/auth/auth.actions";
import { ResendVerificationButton } from "@/modules/auth/components/customer-auth-forms";

export const metadata: Metadata = { title: "My account", robots: { index: false } };

/**
 * Minimal signed-in landing page (Phase 4). The full account area — orders,
 * wishlist, addresses, profile — is built with the storefront in Phase 5.
 */
export default function AccountPage({ searchParams }: PageProps<"/account">) {
  return (
    <main className="flex flex-1 items-start justify-center px-4 py-10">
      <Suspense
        fallback={
          <AuthCard eyebrow="MY ACCOUNT" title="Loading…">
            <AuthFormSkeleton fields={1} />
          </AuthCard>
        }
      >
        <AccountContent searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function AccountContent({ searchParams }: Pick<PageProps<"/account">, "searchParams">) {
  const session = await requireCustomer("/account");
  const { welcome } = await searchParams;
  const { user } = session;

  return (
    <AuthCard eyebrow="MY ACCOUNT" title={`Hello, ${user.firstName ?? "there"}`} description={user.email}>
      <div className="space-y-5">
        {welcome === "1" ? <FormMessage status="success" message="Welcome to SHREE COLLECTION! Your account is ready." /> : null}

        {user.emailVerified ? (
          <p className="flex items-center gap-2 text-sm text-discount">
            <ShieldCheck className="size-4" aria-hidden /> Your email address is verified.
          </p>
        ) : (
          <div className="space-y-2 rounded-md border border-gold/40 bg-[#fff5e7] p-3">
            <p className="flex items-center gap-2 text-sm font-medium text-[#7c5a1f]">
              <MailWarning className="size-4" aria-hidden /> Please verify your email address.
            </p>
            <p className="text-xs text-muted-foreground">We sent a link to {user.email}. It expires in 24 hours.</p>
            <ResendVerificationButton />
          </div>
        )}

        <form action={logoutAction}>
          <Button type="submit" variant="outline" className="h-10 w-full font-semibold text-wine">
            <LogOut aria-hidden /> Sign out
          </Button>
        </form>
      </div>
    </AuthCard>
  );
}
