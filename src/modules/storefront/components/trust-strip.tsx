import { BadgeCheck, IndianRupee, MessageCircleHeart, PackageCheck } from "lucide-react";

const ITEMS = [
  { icon: BadgeCheck, title: "100% Quality Checked", text: "Every piece inspected before dispatch" },
  { icon: MessageCircleHeart, title: "Instant WhatsApp Support", text: "Real people, quick answers" },
  { icon: IndianRupee, title: "Best Direct Store Prices", text: "Honest prices, no middlemen" },
  { icon: PackageCheck, title: "Safe & Fast Packaging", text: "Packed with care, shipped quickly" },
] as const;

export function TrustStrip() {
  return (
    <section aria-label="Why shop with us" className="rounded-xl border border-border bg-white">
      <ul className="grid grid-cols-2 lg:grid-cols-4">
        {ITEMS.map(({ icon: Icon, title, text }, index) => (
          <li
            key={title}
            className={[
              "flex min-w-0 items-center gap-3 p-4 sm:p-5",
              index % 2 === 0 ? "border-r border-border" : "lg:border-r",
              index < 2 ? "border-b border-border lg:border-b-0" : "",
              index === 3 ? "lg:border-r-0" : "",
            ].join(" ")}
          >
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-blush text-wine">
              <Icon className="size-5" strokeWidth={1.75} />
            </span>
            <span className="min-w-0">
              <span className="block text-[13px] leading-tight font-semibold text-foreground sm:text-sm">{title}</span>
              <span className="mt-0.5 hidden text-xs text-muted-foreground sm:block">{text}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
