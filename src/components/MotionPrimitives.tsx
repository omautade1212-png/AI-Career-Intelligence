import { useEffect, useRef, useState, type ReactNode } from 'react';

export const EASE_OUT_EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1];

interface RevealOnScrollProps {
  children: ReactNode;
  className?: string;
  delayMs?: number;
  variant?: 'fade-up' | 'mask';
}

/**
 * Bidirectional scroll-reveal wrapper powered by IntersectionObserver.
 * Reveals smoothly when entering from either top (scrolling up) or bottom (scrolling down),
 * and resets only after fully exiting the viewport so re-entry replays without flicker.
 */
export function RevealOnScroll({
  children,
  className = '',
  delayMs = 0,
  variant = 'fade-up',
}: RevealOnScrollProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [isVisible, setIsVisible] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    if (typeof IntersectionObserver === 'undefined') return true;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });
  const [enterDirection, setEnterDirection] = useState<'down' | 'up'>('down');

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced || typeof IntersectionObserver === 'undefined') {
      setIsVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setIsVisible(true);
          } else {
            // Reset only once completely outside the viewport; record side for natural re-entry
            const exitedTop = entry.boundingClientRect.bottom <= 0;
            setEnterDirection(exitedTop ? 'up' : 'down');
            setIsVisible(false);
          }
        }
      },
      {
        threshold: 0.01,
        rootMargin: '0px 0px -8px 0px',
      }
    );

    observer.observe(el);
    return () => {
      observer.disconnect();
    };
  }, []);

  const hiddenClass =
    variant === 'mask'
      ? enterDirection === 'up'
        ? 'app-reveal-mask-hidden-up'
        : 'app-reveal-mask-hidden-down'
      : enterDirection === 'up'
        ? 'app-reveal-hidden-up'
        : 'app-reveal-hidden-down';

  return (
    <div
      ref={ref}
      style={delayMs > 0 && isVisible ? { transitionDelay: `${delayMs}ms` } : undefined}
      className={`app-reveal ${isVisible ? 'app-reveal-visible' : hiddenClass} ${className}`}
    >
      {children}
    </div>
  );
}
