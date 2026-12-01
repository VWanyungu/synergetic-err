"use client";

import { Check } from "lucide-react";
import { EASE, HoverPopover, usePopover } from "@/components/ui/hover-popover";
import { cn } from "@/lib/utils";

const CHIP = "flex h-[34px] cursor-pointer items-center gap-1.5 rounded-t-sm px-3.5 text-[14px] font-medium leading-[1.4]";

/** One role as a toggle chip, in the same style as the other multi-select chips. `count` is how many departments/divisions it is scoped to. */
export function RoleChip({ name, on, count, ...props }: { name: string; on: boolean; count?: number } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" aria-pressed={on} {...props} className={cn(CHIP, on ? "bg-brand-bg text-brand-text-muted" : "bg-field text-ink hover:bg-line")}>
      {on && <Check className="size-3.5" aria-hidden />}
      {name}
      {on && count !== undefined && (
        <span className={cn("rounded-full px-1.5 text-[12px] leading-[1.5]", count ? "bg-brand/15" : "bg-danger-bg text-danger-fg")}>{count}</span>
      )}
    </button>
  );
}

function ScopeList({ title, options, selected, onToggle, onRemove }: {
  title: string;
  options: { id: string; name: string }[];
  selected: string[];
  onToggle: (id: string) => void;
  onRemove?: () => void;
}) {
  const { shown, close } = usePopover();
  const stagger = (i: number) => ({ style: { transitionDelay: shown ? `${50 + i * 30}ms` : "0ms" }, className: cn("transition-[opacity,transform] duration-500 motion-reduce:transition-none", EASE, shown ? "translate-y-0 opacity-100" : "translate-y-1.5 opacity-0") });
  return (
    <div className="flex flex-col">
      <p className="px-3 pb-1 pt-2 text-[12px] font-medium leading-normal text-placeholder">{title}</p>
      {options.length === 0 && <p className="px-3 py-2 text-[13px] text-ink-muted">Nothing to choose from.</p>}
      <ul className="flex flex-col">
        {options.map((o, i) => {
          const on = selected.includes(o.id);
          const s = stagger(i);
          return (
            <li key={o.id} style={s.style} className={s.className}>
              <button type="button" aria-pressed={on} onClick={() => onToggle(o.id)} className={cn("flex h-10 w-full cursor-pointer items-center gap-3 rounded-t-sm px-3 text-left transition-colors duration-300", on ? "bg-brand-bg text-brand-text-muted" : "hover:bg-subtle")}>
                <Check className={cn("size-4 shrink-0 transition-opacity duration-300", on ? "opacity-100" : "opacity-0")} strokeWidth={2} aria-hidden />
                <span className="min-w-0 flex-1 truncate text-[14px] font-medium leading-[1.4]">{o.name}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {onRemove && (
        <>
          <button type="button" onClick={() => { onRemove(); close(); }} className="mt-1.5 flex h-9 w-full cursor-pointer items-center justify-center rounded-t-sm bg-danger-bg px-3 text-center text-[13px] font-medium text-danger-fg transition-opacity duration-300 hover:opacity-80">
            Remove role
          </button>
        </>
      )}
    </div>
  );
}

/**
 * A role chip that is scoped to departments or divisions. Hover (mouse) or tap (touch) opens a menu to choose them; picking one
 * also grants the role. A mouse click on the chip still toggles the role, and the menu's last row removes it for touch.
 */
export function ScopeChip({ name, noun, options, selected, on, onToggleRole, onToggleScope, onRemove }: {
  name: string;
  noun: string;
  options: { id: string; name: string }[];
  selected: string[];
  on: boolean;
  onToggleRole: () => void;
  onToggleScope: (id: string) => void;
  onRemove: () => void;
}) {
  return (
    <HoverPopover label={`${noun} for ${name}`} panel={<ScopeList title={noun} options={options} selected={selected} onToggle={onToggleScope} onRemove={on ? onRemove : undefined} />}>
      <RoleChip name={name} on={on} count={selected.length} onClick={onToggleRole} />
    </HoverPopover>
  );
}
