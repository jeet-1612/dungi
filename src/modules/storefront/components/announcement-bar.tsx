import { Sparkle } from "lucide-react";

import { SITE } from "@/config/site";

/** Thin wine strip above the header. One message on small screens, all from sm up. */
export function AnnouncementBar() {
  return (
    <div className="bg-wine text-[11px] font-semibold uppercase tracking-[0.18em] text-gold-light">
      <ul className="mx-auto flex h-8 max-w-7xl items-center justify-center gap-4 px-4">
        {SITE.announcements.map((message, index) => (
          <li key={message} className={index === 0 ? "flex items-center gap-4" : "hidden items-center gap-4 sm:flex"}>
            {index > 0 && <Sparkle className="size-2.5 fill-current" aria-hidden />}
            <span className="truncate">{message}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
