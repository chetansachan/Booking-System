import { useRef, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { gsap, useGSAP } from '@/lib/motion/gsap';
import { usePrefersReducedMotion } from '@/lib/motion/hooks';
import { dur, ease } from '@/lib/motion/tokens';

export function PageTransition({ children }: { children: ReactNode }) {
  const container = useRef<HTMLDivElement>(null);
  const location = useLocation();
  const reduced = usePrefersReducedMotion();

  useGSAP(
    () => {
      if (!container.current || reduced) return;
      gsap.fromTo(
        container.current,
        { autoAlpha: 0, y: 14 },
        { autoAlpha: 1, y: 0, duration: dur.md, ease: ease.out, clearProps: 'transform' },
      );
    },
    { scope: container, dependencies: [location.pathname, reduced] },
  );

  return (
    <div ref={container} id="main">
      {children}
    </div>
  );
}
