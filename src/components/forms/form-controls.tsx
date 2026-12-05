"use client";

import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import { useFormStatus } from "react-dom";
import type { ComponentProps, ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "cn";

/** Labelled input with accessible error text. */
export function FormField({
  label,
  name,
  errors,
  hint,
  labelAction,
  ...inputProps
}: ComponentProps<typeof Input> & {
  label: string;
  name: string;
  errors?: string[];
  hint?: ReactNode;
  labelAction?: ReactNode;
}) {
  const errorId = `${name}-error`;
  const hintId = `${name}-hint`;
  const invalid = Boolean(errors?.length);
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <Label htmlFor={name} className="text-xs font-semibold text-[#5c4850]">
          {label}
        </Label>
        {labelAction}
      </div>
      <Input
        id={name}
        name={name}
        aria-invalid={invalid || undefined}
        aria-describedby={cn(invalid && errorId, hint && hintId) || undefined}
        className="h-10 bg-white"
        {...inputProps}
      />
      {hint && !invalid ? (
        <p id={hintId} className="text-xs text-muted-foreground">
          {hint}
        </p>
      ) : null}
      {invalid ? (
        <p id={errorId} className="text-xs font-medium text-destructive">
          {errors![0]}
        </p>
      ) : null}
    </div>
  );
}

/** Submit button that disables itself and shows progress while the action runs. */
export function SubmitButton({ children, pendingLabel, className }: { children: ReactNode; pendingLabel?: string; className?: string }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending} className={cn("h-10 w-full text-sm font-semibold", className)}>
      {pending ? (
        <>
          <Loader2 className="animate-spin" aria-hidden />
          {pendingLabel ?? "Please wait…"}
        </>
      ) : (
        children
      )}
    </Button>
  );
}

/** Form-level success or error banner, announced to screen readers. */
export function FormMessage({ status, message }: { status?: "error" | "success"; message?: string }) {
  if (!message) return null;
  const isError = status === "error";
  const Icon = isError ? AlertCircle : CheckCircle2;
  return (
    <div
      role={isError ? "alert" : "status"}
      className={cn(
        "flex items-start gap-2 rounded-md border px-3 py-2.5 text-sm",
        isError ? "border-destructive/30 bg-destructive/5 text-destructive" : "border-discount/30 bg-discount/5 text-discount",
      )}
    >
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <span>{message}</span>
    </div>
  );
}
