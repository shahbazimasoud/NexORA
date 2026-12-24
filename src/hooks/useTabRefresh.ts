import { useEffect, useRef } from 'react';

export const TAB_ACTIVATED_EVENT = 'nexora:tab-activated';

/**
 * Triggers a data refresh whenever one of the specified keep-alive tabs becomes active in App.tsx.
 */
export function useTabRefresh(tabs: string | string[], onRefresh: () => void): void {
  const callbackRef = useRef(onRefresh);
  callbackRef.current = onRefresh;
  const key = Array.isArray(tabs) ? tabs.join(',') : tabs;

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const allowed = new Set(key.split(',').filter(Boolean));
    const handler = (ev: Event) => {
      const tab = (ev as CustomEvent<{ tab?: string }>).detail?.tab;
      if (tab && allowed.has(tab)) {
        callbackRef.current();
      }
    };
    window.addEventListener(TAB_ACTIVATED_EVENT, handler);
    return () => window.removeEventListener(TAB_ACTIVATED_EVENT, handler);
  }, [key]);
}
