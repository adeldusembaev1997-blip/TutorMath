import { useEffect, useRef } from 'react';

declare global {
  interface Window {
    __RENDER_METRICS__?: Record<string, number>;
  }
}

/**
 * Tracks committed component renders in window.__RENDER_METRICS__ for benchmarking.
 */
export function useRenderCounter(componentName: string): void {
  const countRef = useRef(0);

  useEffect(() => {
    countRef.current += 1;
    if (!window.__RENDER_METRICS__) {
      window.__RENDER_METRICS__ = {};
    }
    window.__RENDER_METRICS__[componentName] = countRef.current;
  });
}
