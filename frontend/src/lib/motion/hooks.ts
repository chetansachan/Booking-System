import { useEffect, useRef, useState, type RefObject } from 'react';
import { gsap, useGSAP } from './gsap';
import { dur, ease } from './tokens';

export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() =>
    typeof window !== 'undefined'
      ? window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
      : false,
  );

  useEffect(() => {
    const media = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!media) return;
    const onChange = () => setReduced(media.matches);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);

  return reduced;
}

/** Fades/translates an element in when it enters the viewport. */
export function useReveal<T extends HTMLElement>(
  dependencies: unknown[] = [],
): RefObject<T | null> {
  const ref = useRef<T>(null);

  useGSAP(
    () => {
      if (!ref.current) return;
      const media = gsap.matchMedia();
      media.add('(prefers-reduced-motion: no-preference)', () => {
        gsap.fromTo(
          ref.current,
          { autoAlpha: 0, y: 26 },
          {
            autoAlpha: 1,
            y: 0,
            duration: dur.lg,
            ease: ease.out,
            scrollTrigger: { trigger: ref.current, start: 'top 88%', once: true },
          },
        );
      });
      return () => media.revert();
    },
    { scope: ref, dependencies },
  );

  return ref;
}

/** Staggers direct children matching `selector` inside a scope. */
export function useStaggerIn<T extends HTMLElement>(
  selector: string,
  dependencies: unknown[] = [],
): RefObject<T | null> {
  const ref = useRef<T>(null);

  useGSAP(
    () => {
      if (!ref.current) return;
      const targets = ref.current.querySelectorAll(selector);
      if (targets.length === 0) return;

      const media = gsap.matchMedia();
      media.add('(prefers-reduced-motion: no-preference)', () => {
        gsap.fromTo(
          targets,
          { autoAlpha: 0, y: 16 },
          {
            autoAlpha: 1,
            y: 0,
            duration: dur.md,
            ease: ease.out,
            stagger: Math.min(0.06, 0.4 / targets.length),
            overwrite: 'auto',
            clearProps: 'transform',
          },
        );
      });
      return () => media.revert();
    },
    { scope: ref, dependencies },
  );

  return ref;
}

export function useShake(): (element: HTMLElement | null) => void {
  return (element) => {
    if (!element) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    gsap.fromTo(
      element,
      { x: 0 },
      {
        keyframes: { x: [0, -8, 7, -5, 3, 0] },
        duration: 0.4,
        ease: 'power2.out',
        clearProps: 'transform',
      },
    );
  };
}
