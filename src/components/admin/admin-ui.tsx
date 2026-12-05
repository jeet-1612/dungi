import { cn } from "cn";
import { CheckCircle2, ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

/** Server-safe building blocks shared by admin pages. */

export function PageHeader({ eyebrow, title, description, actions, back }: {
  eyebrow?: string;
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
  back?: { href: string; label: string };
}) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {back && (
          <Link href={back.href} className="mb-2 inline-flex items-center gap-1 text-xs font-semibold text-muted-foreground hover:text-wine">
            <ChevronLeft className="size-3.5" /> {back.label}
          </Link>
        )}
        {eyebrow && <p className="text-[11px] font-bold tracking-[0.2em] text-gold uppercase">{eyebrow}</p>}
        <h1 className="font-heading text-2xl font-semibold text-wine sm:text-3xl">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Panel({ title, description, children, className, actions }: {
  title?: string;
  description?: ReactNode;
  children: ReactNode;
  className?: string;
  actions?: ReactNode;
}) {
  return (
    <section className={cn("rounded-xl border border-border bg-white p-4 shadow-[0_1px_2px_rgba(53,35,43,0.04)] sm:p-6", className)}>
      {(title || actions) && (
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            {title && <h2 className="font-heading text-lg font-semibold text-wine">{title}</h2>}
            {description && <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>}
          </div>
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}

export function PrimaryLink({ className, ...props }: ComponentProps<typeof Link>) {
  return (
    <Link
      className={cn("inline-flex h-10 items-center gap-2 rounded-lg bg-wine px-4 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-wine-light", className)}
      {...props}
    />
  );
}

export function SecondaryLink({ className, ...props }: ComponentProps<typeof Link>) {
  return (
    <Link
      className={cn("inline-flex h-10 items-center gap-2 rounded-lg border border-border bg-white px-4 text-sm font-semibold text-wine transition-colors hover:bg-cream", className)}
      {...props}
    />
  );
}

const BADGE_TONES = {
  green: "bg-discount/10 text-discount ring-discount/20",
  grey: "bg-muted text-muted-foreground ring-border",
  gold: "bg-gold/10 text-[#8a6420] ring-gold/30",
  wine: "bg-wine/8 text-wine ring-wine/20",
  red: "bg-destructive/8 text-destructive ring-destructive/20",
} as const;

export function Badge({ tone = "grey", children }: { tone?: keyof typeof BADGE_TONES; children: ReactNode }) {
  return <span className={cn("inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ring-1 ring-inset", BADGE_TONES[tone])}>{children}</span>;
}

export function Notice({ children }: { children: ReactNode }) {
  return (
    <div role="status" className="mb-4 flex items-center gap-2 rounded-lg border border-discount/25 bg-discount/5 px-3 py-2.5 text-sm text-discount">
      <CheckCircle2 className="size-4 shrink-0" aria-hidden /> {children}
    </div>
  );
}

export function EmptyState({ icon, title, children }: { icon: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-gold/40 bg-cream px-6 py-12 text-center">
      <span className="grid size-12 place-items-center rounded-full bg-blush text-wine">{icon}</span>
      <p className="font-heading text-lg font-semibold text-wine">{title}</p>
      {children && <div className="max-w-md text-sm text-muted-foreground">{children}</div>}
    </div>
  );
}

/** Responsive table wrapper: scrolls horizontally inside itself on narrow screens. */
export function DataTable({ children }: { children: ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-border bg-white">
      <table className="w-full min-w-[720px] text-left text-sm [&_td]:px-4 [&_td]:py-3 [&_td]:align-middle [&_th]:px-4 [&_th]:py-3 [&_th]:text-[11px] [&_th]:font-bold [&_th]:tracking-wider [&_th]:text-muted-foreground [&_th]:uppercase [&_thead]:border-b [&_thead]:border-border [&_thead]:bg-cream [&_tbody_tr]:border-b [&_tbody_tr]:border-border/70 [&_tbody_tr:last-child]:border-0 [&_tbody_tr:hover]:bg-cream/50">
        {children}
      </table>
    </div>
  );
}

/** Page links that keep the current filters. */
export function Pagination({ page, pageCount, total, basePath, params }: {
  page: number;
  pageCount: number;
  total: number;
  basePath: string;
  params: Record<string, string | undefined>;
}) {
  if (pageCount <= 1) return <p className="mt-3 text-xs text-muted-foreground">{total} result{total === 1 ? "" : "s"}</p>;
  const href = (target: number) => {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) if (value) query.set(key, value);
    if (target > 1) query.set("page", String(target));
    const qs = query.toString();
    return qs ? `${basePath}?${qs}` : basePath;
  };
  const linkClass = "inline-flex h-9 items-center gap-1 rounded-lg border border-border bg-white px-3 text-sm font-medium text-wine hover:bg-cream";
  return (
    <nav aria-label="Pagination" className="mt-4 flex items-center justify-between gap-3">
      <p className="text-xs text-muted-foreground">
        Page {page} of {pageCount} · {total} results
      </p>
      <div className="flex gap-2">
        {page > 1 ? (
          <Link href={href(page - 1)} className={linkClass} rel="prev">
            <ChevronLeft className="size-4" /> Previous
          </Link>
        ) : null}
        {page < pageCount ? (
          <Link href={href(page + 1)} className={linkClass} rel="next">
            Next <ChevronRight className="size-4" />
          </Link>
        ) : null}
      </div>
    </nav>
  );
}

/** Text search + filter bar (plain GET form, works without JavaScript). */
export function FilterBar({ action, children }: { action: string; children: ReactNode }) {
  return (
    <form action={action} className="mb-4 flex flex-col gap-2 rounded-xl border border-border bg-white p-3 sm:flex-row sm:flex-wrap sm:items-end">
      {children}
      <div className="flex gap-2">
        <button type="submit" className="h-10 rounded-lg bg-wine px-4 text-sm font-semibold text-white hover:bg-wine-light">
          Apply
        </button>
        <Link href={action} className="inline-flex h-10 items-center rounded-lg px-3 text-sm font-medium text-muted-foreground hover:text-wine">
          Reset
        </Link>
      </div>
    </form>
  );
}

const controlClass =
  "h-10 w-full rounded-lg border border-input bg-white px-3 text-sm outline-none transition focus:border-wine focus:ring-3 focus:ring-wine/15 aria-invalid:border-destructive";

export function FilterSearch({ name = "q", defaultValue, placeholder }: { name?: string; defaultValue?: string; placeholder: string }) {
  return (
    <label className="min-w-0 flex-1 sm:min-w-64">
      <span className="sr-only">{placeholder}</span>
      <input type="search" name={name} defaultValue={defaultValue} placeholder={placeholder} maxLength={100} className={controlClass} />
    </label>
  );
}

export function FilterSelect({ name, label, defaultValue, options }: {
  name: string;
  label: string;
  defaultValue?: string;
  options: { value: string; label: string }[];
}) {
  return (
    <label className="block sm:w-44">
      <span className="mb-1 block text-[11px] font-semibold text-muted-foreground">{label}</span>
      <select name={name} defaultValue={defaultValue} className={controlClass}>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export const adminControlClass = controlClass;
