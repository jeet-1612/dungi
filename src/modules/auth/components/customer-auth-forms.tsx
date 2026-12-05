"use client";

import Link from "next/link";
import { useActionState, useState, useTransition } from "react";

import { FormField, FormMessage, SubmitButton } from "@/components/forms/form-controls";
import {
  forgotPasswordAction,
  loginAction,
  registerAction,
  resendVerificationAction,
  resetPasswordAction,
  verifyEmailAction,
  type FormState,
} from "@/modules/auth/auth.actions";

const linkClass = "font-semibold text-wine underline-offset-4 hover:underline";

export function LoginForm({ next, notice }: { next?: string; notice?: string }) {
  const [state, action] = useActionState<FormState, FormData>(loginAction, undefined);
  return (
    <form action={action} className="space-y-4" noValidate>
      <FormMessage status={state ? state.status : "success"} message={state?.message ?? notice} />
      <input type="hidden" name="next" value={next ?? ""} />
      <FormField label="Email address" name="email" type="email" autoComplete="email" required defaultValue={state?.values?.email} errors={state?.fieldErrors?.email} />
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
      <SubmitButton pendingLabel="Signing in…">Sign in</SubmitButton>
      <p className="text-center text-sm text-muted-foreground">
        New to SHREE COLLECTION?{" "}
        <Link href="/register" className={linkClass}>
          Create an account
        </Link>
      </p>
    </form>
  );
}

export function RegisterForm() {
  const [state, action] = useActionState<FormState, FormData>(registerAction, undefined);
  return (
    <form action={action} className="space-y-4" noValidate>
      <FormMessage status={state?.status} message={state?.message} />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <FormField label="First name" name="firstName" autoComplete="given-name" required defaultValue={state?.values?.firstName} errors={state?.fieldErrors?.firstName} />
        <FormField label="Last name (optional)" name="lastName" autoComplete="family-name" defaultValue={state?.values?.lastName} errors={state?.fieldErrors?.lastName} />
      </div>
      <FormField label="Email address" name="email" type="email" autoComplete="email" required defaultValue={state?.values?.email} errors={state?.fieldErrors?.email} />
      <FormField label="Password" name="password" type="password" autoComplete="new-password" required hint="At least 10 characters." errors={state?.fieldErrors?.password} />
      <FormField label="Confirm password" name="confirmPassword" type="password" autoComplete="new-password" required errors={state?.fieldErrors?.confirmPassword} />
      <SubmitButton pendingLabel="Creating your account…">Create account</SubmitButton>
      <p className="text-center text-sm text-muted-foreground">
        Already have an account?{" "}
        <Link href="/login" className={linkClass}>
          Sign in
        </Link>
      </p>
    </form>
  );
}

export function ForgotPasswordForm() {
  const [state, action] = useActionState<FormState, FormData>(forgotPasswordAction, undefined);
  return (
    <form action={action} className="space-y-4" noValidate>
      <FormMessage status={state?.status} message={state?.message} />
      {state?.status !== "success" ? (
        <>
          <FormField label="Email address" name="email" type="email" autoComplete="email" required defaultValue={state?.values?.email} errors={state?.fieldErrors?.email} />
          <SubmitButton pendingLabel="Sending…">Send reset link</SubmitButton>
        </>
      ) : null}
      <p className="text-center text-sm text-muted-foreground">
        <Link href="/login" className={linkClass}>
          Back to sign in
        </Link>
      </p>
    </form>
  );
}

export function ResetPasswordForm({ token }: { token: string }) {
  const [state, action] = useActionState<FormState, FormData>(resetPasswordAction, undefined);
  return (
    <form action={action} className="space-y-4" noValidate>
      <FormMessage status={state?.status} message={state?.message} />
      <input type="hidden" name="token" value={token} />
      <FormField label="New password" name="password" type="password" autoComplete="new-password" required hint="At least 10 characters." errors={state?.fieldErrors?.password} />
      <FormField label="Confirm new password" name="confirmPassword" type="password" autoComplete="new-password" required errors={state?.fieldErrors?.confirmPassword} />
      <SubmitButton pendingLabel="Saving…">Set new password</SubmitButton>
    </form>
  );
}

export function ResendVerificationButton() {
  const [state, setState] = useState<FormState>(undefined);
  const [pending, startTransition] = useTransition();
  return (
    <div className="space-y-2">
      <FormMessage status={state?.status} message={state?.message} />
      {state?.status !== "success" ? (
        <button
          type="button"
          disabled={pending}
          onClick={() => startTransition(async () => setState(await resendVerificationAction()))}
          className="text-sm font-semibold text-wine underline-offset-4 hover:underline disabled:opacity-50"
        >
          {pending ? "Sending…" : "Resend verification email"}
        </button>
      ) : null}
    </div>
  );
}

/** Verification needs a click (not just opening the link) so email scanners cannot consume the token. */
export function VerifyEmailForm({ token }: { token: string }) {
  const [state, action] = useActionState<FormState, FormData>(verifyEmailAction, undefined);
  if (state?.status === "success") {
    return (
      <div className="space-y-4">
        <FormMessage status="success" message={state.message} />
        <Link href="/account" className={linkClass}>
          Go to my account
        </Link>
      </div>
    );
  }
  return (
    <form action={action} className="space-y-4">
      <FormMessage status={state?.status} message={state?.message} />
      <input type="hidden" name="token" value={token} />
      <SubmitButton pendingLabel="Verifying…">Verify my email</SubmitButton>
    </form>
  );
}
