import { useEffect } from 'react';

/**
 * Locks document body scrolling while a modal or bottom sheet is open,
 * preventing background scroll-through on touch and desktop viewports.
 */
export function useBodyScrollLock(locked: boolean) {
  useEffect(() => {
    if (!locked) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [locked]);
}
