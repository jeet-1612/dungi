import Image from "next/image";
import { cn } from "cn";

/** SHREE COLLECTION logos from public/brand (originals supplied by the owner). */
const LOGOS = {
  royal: { src: "/brand/logo-royal.png", width: 2048, height: 682, alt: "SHREE COLLECTION" },
  emblem: { src: "/brand/logo-emblem.jpg", width: 505, height: 460, alt: "SHREE COLLECTION – Fashion for Every Beautiful You" },
} as const;

export function BrandLogo({
  variant = "royal",
  className,
  priority = false,
  sizes,
}: {
  variant?: keyof typeof LOGOS;
  className?: string;
  priority?: boolean;
  sizes?: string;
}) {
  const logo = LOGOS[variant];
  return (
    <Image
      src={logo.src}
      width={logo.width}
      height={logo.height}
      alt={logo.alt}
      // `priority` is deprecated in Next 16: preload + eager for above-the-fold logos.
      preload={priority}
      loading={priority ? "eager" : undefined}
      sizes={sizes ?? (variant === "royal" ? "220px" : "180px")}
      className={cn("h-auto object-contain mix-blend-multiply", className)}
    />
  );
}
