"use client";

import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { SHEET } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

export const EASE = "ease-[cubic-bezier(0.32,0.72,0,1)]";

const PopoverContext = createContext<{ close: () => void; shown: boolean }>({ close: () => {}, shown: true });
/** For panel content: `close()` dismisses the panel, `shown` flips true once it has faded in (drive staggered entrances from it). */
export const usePopover = () => useContext(PopoverContext);
const WIDTH = 300;
const EDGE = 8;
const GAP = 8;

/**
 * A floating panel for whatever it wraps. A mouse opens it on hover; touch opens it on a tap, and the tap does NOT reach the
 * wrapped control (a mouse click and the keyboard still do). It is portalled because tables scroll horizontally and would clip an
 * absolutely positioned panel. On phones the app's SHEET style docks it to the bottom of the screen, like its other menus.
 *
 * `standalone` makes the wrapper itself the focusable button (for plain content); without it the wrapper surrounds a control that already is one.
 */
export function HoverPopover({ label, panel, children, className, standalone = false }: {
  label: string;
  panel: ReactNode;
  children: ReactNode;
  className?: string;
  standalone?: boolean;
}) {
  const trigger = useRef<HTMLSpanElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const closing = useRef<number | undefined>(undefined);
  const lastPointer = useRef<string>("mouse");
  const [open, setOpen] = useState(false);
  const [shown, setShown] = useState(false);
  const [pos, setPos] = useState<{ left: number; top: number; width: number } | null>(null);

  const cancelClose = () => window.clearTimeout(closing.current);
  const hide = useCallback(() => {
    window.clearTimeout(closing.current);
    setShown(false);
    closing.current = window.setTimeout(() => setOpen(false), 200);
  }, []);
  const show = () => {
    cancelClose();
    setOpen(true);
  };
  const hideSoon = () => {
    cancelClose();
    closing.current = window.setTimeout(hide, 140);
  };

  // Place under the trigger (above when there is no room), kept inside the screen, then let it fade in.
  useLayoutEffect(() => {
    if (!open || !trigger.current || !box.current) return;
    const t = trigger.current.getBoundingClientRect();
    const height = box.current.offsetHeight;
    const width = Math.min(WIDTH, window.innerWidth - EDGE * 2);
    const below = t.bottom + GAP;
    const top = below + height > window.innerHeight - EDGE && t.top - GAP - height > EDGE ? t.top - GAP - height : below;
    setPos({ left: Math.max(EDGE, Math.min(t.left, window.innerWidth - width - EDGE)), top, width });
    const frame = requestAnimationFrame(() => setShown(true));
    return () => cancelAnimationFrame(frame);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const el = e.target as Node;
      if (!trigger.current?.contains(el) && !box.current?.contains(el)) hide();
    };
    const onKey = (e: globalThis.KeyboardEvent) => e.key === "Escape" && hide();
    // Picking inside the panel scrolls nothing; a page scroll or resize would strand it, so close.
    const onScroll = (e: Event) => !box.current?.contains(e.target as Node) && hide();
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", hide);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", hide);
    };
  }, [open, hide]);

  useEffect(() => () => window.clearTimeout(closing.current), []);

  const toggle = () => (open && shown ? hide() : show());
  const standaloneKey = (e: KeyboardEvent) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    e.preventDefault();
    e.stopPropagation();
    lastPointer.current = "key";
    toggle();
  };

  return (
    <>
      <span
        ref={trigger}
        {...(standalone && { role: "button", tabIndex: 0, "aria-haspopup": "dialog" as const, "aria-expanded": open, onKeyDown: standaloneKey })}
        onPointerDownCapture={(e) => (lastPointer.current = e.pointerType)}
        onPointerEnter={(e) => e.pointerType === "mouse" && show()}
        onPointerLeave={(e) => e.pointerType === "mouse" && hideSoon()}
        // Keyboard focus opens it; a click or tap focusing the control must not (the click handler decides).
        onFocus={(e) => (e.target as HTMLElement).matches(":focus-visible") && show()}
        onClickCapture={(e) => {
          const mouse = lastPointer.current === "mouse";
          // The wrapper may sit inside a row that is itself a button, so nothing it handles should reach the row.
          if (standalone) {
            e.stopPropagation();
            if (mouse || !(open && shown)) show();
            else hide();
          } else if (lastPointer.current !== "mouse" && lastPointer.current !== "key") {
            e.preventDefault();
            e.stopPropagation();
            toggle();
          }
        }}
        className={cn(standalone && "cursor-pointer rounded-full outline-none focus-visible:ring-2 focus-visible:ring-brand/40", className)}
      >
        {children}
      </span>
      {open &&
        createPortal(
          <div
            ref={box}
            role="dialog"
            aria-label={label}
            onClick={(e) => e.stopPropagation()}
            onPointerEnter={(e) => e.pointerType === "mouse" && cancelClose()}
            onPointerLeave={(e) => e.pointerType === "mouse" && hideSoon()}
            style={{ position: "fixed", left: pos?.left ?? 0, top: pos?.top ?? 0, width: pos?.width ?? WIDTH, visibility: pos ? "visible" : "hidden" }}
            className="z-50"
          >
            <div
              className={cn(
                SHEET,
                "max-h-[min(70dvh,420px)] origin-top overflow-y-auto rounded-t-sm border border-line [scrollbar-width:none] [&::-webkit-scrollbar]:hidden bg-surface p-1.5 shadow-[0_18px_50px_-12px_rgba(17,17,17,0.18)] transition-[opacity,transform] duration-300 motion-reduce:transition-none",
                EASE,
                shown ? "translate-y-0 scale-100 opacity-100" : "-translate-y-1 scale-[0.97] opacity-0 max-sm:translate-y-6 max-sm:scale-100",
              )}
            >
              <PopoverContext.Provider value={{ close: hide, shown }}>{panel}</PopoverContext.Provider>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
