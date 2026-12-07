/** Popover menus become a bottom sheet on a phone: a few fixed pixels from each edge instead of hanging off a trigger that may sit at the screen's edge. */
export const SHEET = "max-sm:fixed max-sm:!inset-x-3 max-sm:!bottom-3 max-sm:!top-auto max-sm:!mt-0 max-sm:!w-auto max-sm:!min-w-0 max-sm:[&_li]:whitespace-normal max-sm:max-h-[70vh] max-sm:overflow-y-auto max-sm:z-[60] max-sm:shadow-[0_-12px_48px_rgba(0,0,0,0.2)]";

/** Filter menus on a phone stay under their trigger, held inside the screen: capped in width and height, long option names wrap. */
export const BELOW = "max-sm:max-w-[calc(100vw-1.5rem)] max-sm:max-h-[70vh] max-sm:overflow-y-auto max-sm:[&_li]:whitespace-normal";

/** Ref for an absolutely positioned menu: slides it sideways, if it would hang off the screen, so it still sits under its trigger. */
export function clampToViewport(el: HTMLElement | null) {
  if (!el) return;
  const edge = 12;
  const { left, right } = el.getBoundingClientRect();
  const dx = right > innerWidth - edge ? innerWidth - edge - right : left < edge ? edge - left : 0;
  if (dx) el.style.transform = `translateX(${dx}px)`;
}
