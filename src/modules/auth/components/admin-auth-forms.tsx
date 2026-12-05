"use client";

import Image from "next/image";
import Link from "next/link";
import { useActionState, useTransition, useState } from "react";

import { FormField, FormMessage, SubmitButton } from "@/components/forms/form-controls";
import { Button } from "@/components/ui/button";
import {
  adminLoginAction,
  adminTwoFactorAction,
  confirmTwoFactorSetupAction,
  finishTwoFactorSetupAction,
  startTwoFactorSetupAction,
  type FormState,
  type TwoFactorConfirmState,
  type TwoFactorSetupState,
} from "@/modules/auth/auth.actions";

export function AdminLoginForm() {
  const [state, action] = useActionState<FormState, FormData>(adminLoginAction, undefined);
  return (
    <form action={action} className="space-y-4" noValidate>
      <FormMessage status={state?.status} message={state?.message} />
      <FormField label="Work email" name="email" type="email" autoComplete="username" required defaultValue={state?.values?.email} errors={state?.fieldErrors?.email} />
      <FormField
        label="Password"
        name="password"
        type="password"
        autoComplete="current-password"
        required
        errors={state?.fieldErrors?.password}
        labelAction={
          <Link href="/forgot-password" className="text-xs font-medium text-wine hover:underline">
            Forgot password?
          </Link>
        }
      />
      <SubmitButton pendingLabel="Checking…">Continue</SubmitButton>
    </form>
  );
}

export function TwoFactorChallengeForm() {
  const [state, action] = useActionState<FormState, FormData>(adminTwoFactorAction, undefined);
  return (
    <form action={action} className="space-y-4" noValidate>
      <FormMessage status={state?.status} message={state?.message} />
      <FormField
        label="Authentication code"
        name="code"
        inputMode="text"
        autoComplete="one-time-code"
        autoFocus
        required
        placeholder="123456"
        hint="6-digit code from your authenticator app, or a recovery code."
        errors={state?.fieldErrors?.code}
        className="h-11 bg-white text-center text-lg tracking-[0.3em]"
      />
      <SubmitButton pendingLabel="Verifying…">Verify and sign in</SubmitButton>
    </form>
  );
}

export function TwoFactorSetup() {
  const [setup, setSetup] = useState<TwoFactorSetupState>(undefined);
  const [starting, startTransition] = useTransition();
  const [state, action] = useActionState<TwoFactorConfirmState, FormData>(confirmTwoFactorSetupAction, undefined);

  if (state?.status === "done") {
    return (
      <div className="space-y-4">
        <FormMessage status="success" message="Two-factor authentication is on." />
        <div className="rounded-md border border-gold/40 bg-[#fff5e7] p-4">
          <p className="mb-3 text-sm font-semibold text-wine">Save your recovery codes</p>
          <p className="mb-3 text-xs text-muted-foreground">
            Each code works once if you lose your phone. They will not be shown again. Store them somewhere safe and private.
          </p>
          <ul className="grid grid-cols-2 gap-2 font-mono text-sm" aria-label="Recovery codes">
            {state.recoveryCodes.map((code) => (
              <li key={code} className="rounded bg-white px-2 py-1 text-center">
                {code}
              </li>
            ))}
          </ul>
        </div>
        <form action={finishTwoFactorSetupAction}>
          <SubmitButton pendingLabel="Opening Store Studio…">I have saved my codes. Continue</SubmitButton>
        </form>
      </div>
    );
  }

  if (setup?.status !== "ready") {
    return (
      <div className="space-y-4">
        <FormMessage status="error" message={setup?.status === "error" ? setup.message : undefined} />
        <p className="text-sm text-muted-foreground">
          Staff accounts must use two-factor authentication. You will need an authenticator app such as Google
          Authenticator, Microsoft Authenticator or Authy.
        </p>
        <Button
          type="button"
          className="h-10 w-full font-semibold"
          disabled={starting}
          onClick={() => startTransition(async () => setSetup(await startTwoFactorSetupAction()))}
        >
          {starting ? "Preparing…" : "Set up two-factor authentication"}
        </Button>
      </div>
    );
  }

  return (
    <form action={action} className="space-y-4" noValidate>
      <FormMessage status={state?.status} message={state?.message} />
      <ol className="list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
        <li>Open your authenticator app and scan this QR code.</li>
        <li>Enter the 6-digit code it shows.</li>
      </ol>
      <div className="flex justify-center">
        <Image src={setup.qrDataUrl} alt="QR code for your authenticator app" width={220} height={220} unoptimized className="rounded-md border" />
      </div>
      <details className="text-xs text-muted-foreground">
        <summary className="cursor-pointer font-medium text-wine">Can’t scan? Enter this key instead</summary>
        <p className="mt-2 break-all rounded bg-muted px-2 py-1.5 font-mono text-sm text-foreground">{setup.secret}</p>
      </details>
      <FormField
        label="6-digit code"
        name="code"
        inputMode="numeric"
        autoComplete="one-time-code"
        required
        placeholder="123456"
        errors={state?.fieldErrors?.code}
        className="h-11 bg-white text-center text-lg tracking-[0.3em]"
      />
      <SubmitButton pendingLabel="Verifying…">Turn on two-factor authentication</SubmitButton>
    </form>
  );
}
