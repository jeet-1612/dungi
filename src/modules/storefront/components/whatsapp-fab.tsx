import { WhatsAppIcon } from "@/components/icons/whatsapp-icon";
import { whatsappUrl } from "@/lib/whatsapp";

/** Floating support button (bottom-right, clear of the iOS home indicator). */
export function WhatsAppFab() {
  return (
    <a
      href={whatsappUrl()}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Chat with us on WhatsApp"
      className="group fixed right-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-40 flex items-center gap-2 rounded-full bg-[#25d366] p-3.5 text-white shadow-[0_10px_25px_-8px_rgba(18,140,126,0.7)] transition hover:bg-[#1ebe5b] sm:right-6 sm:bottom-6"
    >
      <WhatsAppIcon className="size-7" />
      <span className="hidden pr-1 text-sm font-semibold md:group-hover:inline">Chat with us</span>
    </a>
  );
}
