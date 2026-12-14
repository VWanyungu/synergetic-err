"use client";

import { useRef, useState } from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import { useOutsideClick } from "@/hooks/use-outside-click";
import { BELOW, clampToViewport } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

export interface DropdownItem {
  id: string;
  name: string;
}

/** The option list on its own: a search box (for longer lists) over the options, with a check on the active one. */
export function DropdownList({ items, selectedId, selectedIds, onSelect }: { items: DropdownItem[]; selectedId?: string; /** Several checked at once (multiselect): overrides `selectedId`. */ selectedIds?: string[]; onSelect: (id: string) => void }) {
  const isSelected = (id: string) => (selectedIds ? selectedIds.includes(id) : id === selectedId);
  const [query, setQuery] = useState("");
  // Short lists (sort order, a handful of filters) are quicker to scan than to search.
  const searchable = items.length > 5;
  const shown = items.filter((i) => i.name.toLowerCase().includes(query.trim().toLowerCase()));
  return (
    <>
      {searchable && (
        <label className="mb-1 flex items-center gap-2 rounded-xl bg-field px-3 py-1.5">
          <Search className="size-3.5 shrink-0 text-ink-muted" aria-hidden />
          <input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search" aria-label="Search options" className="w-full min-w-28 bg-transparent text-[13px] outline-none placeholder:text-placeholder" />
        </label>
      )}
      <ul role="listbox" className="max-h-60 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {shown.length === 0 && <li className="px-3 py-1.5 text-[13px] text-ink-muted">No matches</li>}
        {shown.map((item) => (
          <li
            key={item.id}
            role="option"
            aria-selected={isSelected(item.id)}
            onClick={() => onSelect(item.id)}
            className={cn("flex cursor-pointer items-center gap-3 whitespace-nowrap rounded-xl px-3 py-1.5 text-[13px] hover:bg-field", isSelected(item.id) && "bg-field font-medium")}
          >
            {item.name}
            {isSelected(item.id) && <Check className="ml-auto size-4 shrink-0 text-brand" />}
          </li>
        ))}
      </ul>
    </>
  );
}

/** Custom select: pill trigger with an optional muted label, and a popover list with a check on the active item. */
export function Dropdown({
  label,
  items,
  selectedId,
  onSelect,
  align = "left",
  fullWidth,
}: {
  /** Stretch the trigger to its container instead of hugging its text. */
  fullWidth?: boolean;
  label?: string;
  items: DropdownItem[];
  selectedId: string;
  onSelect: (id: string) => void;
  align?: "left" | "right";
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const close = () => setOpen(false);
  useOutsideClick(ref, close);

  const selected = items.find((i) => i.id === selectedId);

  return (
    <div
      ref={ref}
      className={cn("relative max-w-full", fullWidth ? "w-full" : "w-max")}
      onKeyDown={(e) => e.key === "Escape" && close()}
    >
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => (open ? close() : setOpen(true))}
        className={cn("flex max-w-full cursor-pointer items-center gap-2 rounded-full border border-line-input bg-surface py-1.5 pl-3 pr-2 text-[13px] sm:gap-3 sm:pl-4 sm:pr-3", fullWidth ? "w-full" : "w-max")}
      >
        {label && <span className="shrink-0 border-r border-line-input pr-2 text-ink-muted sm:pr-3">{label.replace(/:$/, "")}</span>}
        <span className={cn("truncate whitespace-nowrap font-medium leading-[1.4]", fullWidth && "flex-1 text-left")}>{selected?.name ?? ""}</span>
        <ChevronDown className={cn("size-4 shrink-0 transition-transform", open && "rotate-180")} />
      </button>

      {open && (
        <div ref={clampToViewport} className={cn(BELOW, "absolute top-full z-20 mt-2 w-max min-w-full rounded-2xl border border-line bg-surface p-1.5 shadow-[0_4px_16px_rgba(0,0,0,0.08)]", align === "right" ? "right-0" : "left-0")}>
          <DropdownList items={items} selectedId={selectedId} onSelect={(id) => { onSelect(id); close(); }} />
        </div>
      )}
    </div>
  );
}

/** Like Dropdown, but any number of items can be checked. It stays open while you pick; empty means "all" (`allLabel`). */
export function MultiDropdown({ items, selectedIds, onChange, allLabel, fullWidth }: { items: DropdownItem[]; selectedIds: string[]; onChange: (ids: string[]) => void; allLabel: string; fullWidth?: boolean }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const close = () => setOpen(false);
  useOutsideClick(ref, close);
  const names = items.filter((i) => selectedIds.includes(i.id)).map((i) => i.name);
  const text = names.length === 0 ? allLabel : names.length <= 2 ? names.join(", ") : `${names.length} selected`;

  return (
    <div ref={ref} className={cn("relative max-w-full", fullWidth ? "w-full" : "w-max")} onKeyDown={(e) => e.key === "Escape" && close()}>
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={cn("flex max-w-full cursor-pointer items-center gap-2 rounded-full border border-line-input bg-surface py-1.5 pl-3 pr-2 text-[13px] sm:gap-3 sm:pl-4 sm:pr-3", fullWidth ? "w-full" : "w-max")}
      >
        <span className={cn("truncate whitespace-nowrap font-medium leading-[1.4]", fullWidth && "flex-1 text-left")}>{text}</span>
        <ChevronDown className={cn("size-4 shrink-0 transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <div ref={clampToViewport} className={cn(BELOW, "absolute left-0 top-full z-20 mt-2 w-max min-w-full rounded-2xl border border-line bg-surface p-1.5 shadow-[0_4px_16px_rgba(0,0,0,0.08)]")}>
          <DropdownList items={items} selectedIds={selectedIds} onSelect={(id) => onChange(selectedIds.includes(id) ? selectedIds.filter((x) => x !== id) : [...selectedIds, id])} />
        </div>
      )}
    </div>
  );
}
