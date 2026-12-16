import { useSyncExternalStore } from "react";

/** True while the media query matches. Server render says false. */
export const useMedia = (query: string) =>
  useSyncExternalStore(
    (cb) => {
      const mq = window.matchMedia(query);
      mq.addEventListener("change", cb);
      return () => mq.removeEventListener("change", cb);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
