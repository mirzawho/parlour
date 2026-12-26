import { useSyncExternalStore } from 'react';

const noopSubscribe = () => () => {};

/** The static HTML is visible before its event handlers are attached. */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
}
