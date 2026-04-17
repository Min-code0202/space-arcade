import { useEffect, useState } from 'react';
import type { RefObject } from 'react';

import type { Point } from '../types/game';

const DEFAULT_POSITION: Point = { x: 0, y: 0 };

export function useHammerCursor(containerRef: RefObject<HTMLElement | null>) {
  const [position, setPosition] = useState<Point>(DEFAULT_POSITION);
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    function handleMouseMove(event: MouseEvent) {
      const container = containerRef.current;
      if (!container) {
        return;
      }

      const rect = container.getBoundingClientRect();
      const isInside =
        event.clientX >= rect.left &&
        event.clientX <= rect.right &&
        event.clientY >= rect.top &&
        event.clientY <= rect.bottom;

      setIsVisible(isInside);

      if (isInside) {
        setPosition({
          x: event.clientX,
          y: event.clientY,
        });
      }
    }

    function handleBlur() {
      setIsVisible(false);
    }

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('blur', handleBlur);

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('blur', handleBlur);
    };
  }, [containerRef]);

  return {
    position,
    isVisible,
  };
}
