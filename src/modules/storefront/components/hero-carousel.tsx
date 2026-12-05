"use client";

import { cn } from "cn";
import { ArrowRight, ChevronLeft, ChevronRight, Flower2 } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

import { HERO_THEMES, HeroArt, type HeroArtKind } from "@/modules/storefront/components/hero-art";

export interface HeroSlide {
  id: string;
  eyebrow?: string | null;
  title: ReactNode;
  subtitle?: string | null;
  ctaLabel?: string | null;
  href?: string | null;
  /** Banner artwork from the CMS; slides without it use the brand gradient. */
  image?: { src: string; mobileSrc?: string | null; alt: string } | null;
  /** Built-in illustration (brand slides only, when there is no photo). */
  art?: HeroArtKind;
}

const AUTOPLAY_MS = 5500;

/** Staggered entrance for the text of the active slide. */
const rise = (step: number): CSSProperties => ({ animationDelay: `${120 + step * 110}ms` });

export function HeroCarousel({ slides }: { slides: HeroSlide[] }) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const touchStartX = useRef<number | null>(null);
  const count = slides.length;

  const go = useCallback((next: number) => setIndex(((next % count) + count) % count), [count]);

  useEffect(() => {
    if (count < 2 || paused) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setTimeout(() => setIndex((current) => (current + 1) % count), AUTOPLAY_MS);
    return () => window.clearTimeout(timer);
  }, [count, paused, index]);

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
            data-active={slideIndex === index}
            className="hero-slide relative min-h-[340px] w-full shrink-0 sm:min-h-[360px] lg:min-h-[420px]"
          >
            <SlideBackground slide={slide} eager={slideIndex === 0} />
            <div className="relative z-10 flex h-full min-h-[inherit] max-w-[34rem] flex-col justify-center gap-4 px-6 py-10 pb-14 sm:px-12 md:max-w-[55%] lg:px-16">
              {slide.eyebrow && (
                <span style={rise(0)} className="hero-rise w-fit rounded-full bg-white/12 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.2em] text-gold-light ring-1 ring-gold-light/30 backdrop-blur-sm">
                  {slide.eyebrow}
                </span>
              )}
              <h2 style={rise(1)} className="hero-rise font-heading text-[2rem] leading-[1.1] font-semibold text-white drop-shadow-sm sm:text-5xl lg:text-[3.5rem]">
                {slide.title}
              </h2>
              {slide.subtitle && (
                <p style={rise(2)} className="hero-rise max-w-md text-sm leading-relaxed text-white/85 sm:text-base">
                  {slide.subtitle}
                </p>
              )}
              {slide.href && slide.ctaLabel && (
                <Link
                  href={slide.href}
                  style={rise(3)}
                  className="hero-rise mt-2 inline-flex h-11 w-fit items-center gap-2 rounded-lg bg-white px-5 text-sm font-semibold text-wine shadow-sm transition-colors hover:bg-cream"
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
                className={cn(
                  "relative h-2 overflow-hidden rounded-full transition-all duration-300",
                  dotIndex === index ? "w-10 bg-white/35" : "w-2 bg-white/50 hover:bg-white/80",
                )}
              >
                {dotIndex === index && (
                  <span
                    key={index}
                    className="hero-progress absolute inset-0 origin-left rounded-full bg-gold-light"
                    style={{ animationDuration: `${AUTOPLAY_MS}ms`, animationPlayState: paused ? "paused" : "running" }}
                  />
                )}
              </button>
            ))}
          </div>
        </>
      )}
    </section>
  );
}

function SlideBackground({ slide, eager }: { slide: HeroSlide; eager: boolean }) {
  if (slide.art) {
    return (
      <div className="absolute inset-0" style={{ background: HERO_THEMES[slide.art].background }}>
        {/* soft light and a fine diagonal sheen */}
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_78%_40%,rgba(255,255,255,0.18),transparent_55%)]" />
        <div className="absolute inset-0 opacity-[0.07] [background-image:repeating-linear-gradient(45deg,#fff_0_1px,transparent_1px_14px)]" />
        <div className="hero-art absolute inset-y-0 -right-16 w-[78%] opacity-30 sm:right-0 sm:w-[60%] sm:opacity-50 md:right-[2%] md:w-[44%] md:opacity-100">
          <div className="flex h-full items-center justify-center py-4">
            <div className="aspect-square h-[92%] max-h-[400px]">
              <HeroArt kind={slide.art} />
            </div>
          </div>
        </div>
      </div>
    );
  }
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
