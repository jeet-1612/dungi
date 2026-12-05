"use client";

import { cn } from "cn";
import { ArrowRight, ChevronLeft, ChevronRight, Flower2 } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

export interface HeroSlide {
  id: string;
  eyebrow?: string | null;
  title: ReactNode;
  subtitle?: string | null;
  ctaLabel?: string | null;
  href?: string | null;
  /** Banner artwork from the CMS; slides without it use the brand gradient. */
  image?: { src: string; mobileSrc?: string | null; alt: string } | null;
}

const AUTOPLAY_MS = 6000;

export function HeroCarousel({ slides }: { slides: HeroSlide[] }) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const touchStartX = useRef<number | null>(null);
  const count = slides.length;

  const go = useCallback((next: number) => setIndex(((next % count) + count) % count), [count]);

  useEffect(() => {
    if (count < 2 || paused) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(() => setIndex((current) => (current + 1) % count), AUTOPLAY_MS);
    return () => window.clearInterval(timer);
  }, [count, paused]);

  if (count === 0) return null;

  return (
    <section
      aria-roledescription="carousel"
      aria-label="Highlights"
      className="relative overflow-hidden rounded-2xl bg-wine shadow-[0_18px_40px_-24px_rgba(101,13,50,0.6)]"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
      onTouchStart={(event) => (touchStartX.current = event.touches[0]?.clientX ?? null)}
      onTouchEnd={(event) => {
        const start = touchStartX.current;
        const end = event.changedTouches[0]?.clientX;
        touchStartX.current = null;
        if (start == null || end == null || Math.abs(end - start) < 40) return;
        go(index + (end < start ? 1 : -1));
      }}
    >
      <div className="flex transition-transform duration-700 ease-out motion-reduce:transition-none" style={{ transform: `translateX(-${index * 100}%)` }}>
        {slides.map((slide, slideIndex) => (
          <div
            key={slide.id}
            role="group"
            aria-roledescription="slide"
            aria-label={`${slideIndex + 1} of ${count}`}
            aria-hidden={slideIndex !== index}
            inert={slideIndex !== index}
            className="relative min-h-[300px] w-full shrink-0 sm:min-h-[340px] lg:min-h-[400px]"
          >
            <SlideBackground slide={slide} eager={slideIndex === 0} />
            <div className="relative z-10 flex h-full min-h-[inherit] max-w-3xl flex-col justify-center gap-4 px-6 py-10 sm:px-12 lg:px-16">
              {slide.eyebrow && (
                <span className="w-fit rounded bg-white/12 px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.2em] text-gold-light ring-1 ring-white/15">
                  {slide.eyebrow}
                </span>
              )}
              <h2 className="font-heading text-[2rem] leading-[1.1] font-semibold text-white sm:text-5xl lg:text-[3.5rem]">{slide.title}</h2>
              {slide.subtitle && <p className="max-w-md text-sm leading-relaxed text-white/85 sm:text-base">{slide.subtitle}</p>}
              {slide.href && slide.ctaLabel && (
                <Link
                  href={slide.href}
                  className="mt-2 inline-flex h-11 w-fit items-center gap-2 rounded-lg bg-white px-5 text-sm font-semibold text-wine shadow-sm transition-colors hover:bg-cream"
                >
                  {slide.ctaLabel}
                  <ArrowRight className="size-4" />
                </Link>
              )}
            </div>
          </div>
        ))}
      </div>

      {count > 1 && (
        <>
          <button
            type="button"
            onClick={() => go(index - 1)}
            className="absolute top-1/2 left-3 z-20 hidden size-10 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-wine shadow-md transition hover:bg-white sm:grid"
            aria-label="Previous slide"
          >
            <ChevronLeft className="size-5" />
          </button>
          <button
            type="button"
            onClick={() => go(index + 1)}
            className="absolute top-1/2 right-3 z-20 hidden size-10 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-wine shadow-md transition hover:bg-white sm:grid"
            aria-label="Next slide"
          >
            <ChevronRight className="size-5" />
          </button>
          <div className="absolute bottom-4 left-1/2 z-20 flex -translate-x-1/2 gap-2">
            {slides.map((slide, dotIndex) => (
              <button
                key={slide.id}
                type="button"
                onClick={() => go(dotIndex)}
                aria-label={`Go to slide ${dotIndex + 1}`}
                aria-current={dotIndex === index}
                className={cn("h-2 rounded-full transition-all", dotIndex === index ? "w-6 bg-gold-light" : "w-2 bg-white/50 hover:bg-white/80")}
              />
            ))}
          </div>
        </>
      )}
    </section>
  );
}

function SlideBackground({ slide, eager }: { slide: HeroSlide; eager: boolean }) {
  if (slide.image) {
    return (
      <>
        <Image
          src={slide.image.src}
          alt={slide.image.alt}
          fill
          sizes="(min-width: 1280px) 1248px, 100vw"
          preload={eager}
          loading={eager ? "eager" : "lazy"}
          className="object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-wine/85 via-wine/55 to-transparent" />
      </>
    );
  }
  return (
    <div className="absolute inset-0 bg-[linear-gradient(115deg,#4d0825_0%,#650d32_35%,#8e1e50_70%,#b8587c_100%)]">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_85%_30%,rgba(255,255,255,0.16),transparent_45%)]" />
      <Flower2 className="absolute top-1/2 right-[6%] hidden size-56 -translate-y-1/2 text-white/12 md:block lg:size-72" strokeWidth={1} aria-hidden />
      <Flower2 className="absolute -bottom-10 right-[30%] hidden size-28 rotate-12 text-gold/20 lg:block" strokeWidth={1} aria-hidden />
    </div>
  );
}
