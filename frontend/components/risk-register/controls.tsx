"use client";

import { useRef, useState } from "react";
import { ChevronRight, ChevronsUpDown, Ellipsis, FileSpreadsheet, Plus, Search, X } from "lucide-react";
import Link from "next/link";
import { DropdownList, type DropdownItem } from "@/components/ui/dropdown";
import { useOutsideClick } from "@/hooks/use-outside-click";
import { BELOW } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

const PILL = "rounded-full";

/** The last breadcrumb crumb as a quick switcher: a bare up/down icon that opens the list of siblings, straight up, with nothing around it. */
function CrumbSwitcher({ items, selectedId, onSelect }: { items: DropdownItem[]; selectedId: string; onSelect: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  useOutsideClick(ref, () => setOpen(false));
  return (
    <span ref={ref} className="flex shrink-0 sm:relative" onKeyDown={(e) => e.key === "Escape" && setOpen(false)}>
      <button type="button" aria-label="Switch register" aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen(!open)} className="flex size-5 cursor-pointer items-center justify-center rounded text-ink-muted hover:text-ink">
        <ChevronsUpDown className="size-3.5" aria-hidden />
      </button>
      {open && (
        <div className={cn(BELOW, "absolute left-0 top-full z-30 mt-2 w-[240px] max-sm:!right-0 max-sm:!w-auto rounded-2xl border border-line bg-surface p-1.5 shadow-[0_4px_16px_rgba(0,0,0,0.08)]")}>
          <DropdownList items={items} selectedId={selectedId} onSelect={(id) => { setOpen(false); onSelect(id); }} />
        </div>
      )}
    </span>
  );
}

export function PageHeader({ kind, name, switcher, canCreate = true, onBulk }: { kind: "department" | "division"; name: string; canCreate?: boolean; /** Opens the bulk update dialog; omitted for roles that cannot edit. */ onBulk?: () => void; switcher?: { items: DropdownItem[]; selectedId: string; onSelect: (id: string) => void } }) {
  return (
    <div className="flex flex-col gap-2">
      <nav aria-label="Breadcrumb" className="relative flex items-center gap-1.5 pb-3 text-[14px] leading-normal sm:static sm:flex-wrap">
        {/* On a phone the first crumb is dropped: the next one lands on the same list, and one line is all there is room for. */}
        <Link href="/risks" className="text-brand hover:underline max-sm:hidden">All registers</Link>
        <ChevronRight className="size-3 text-ink-muted max-sm:hidden" aria-hidden />
        <Link href={kind === "division" ? "/risks?kind=division" : "/risks"} className="shrink-0 text-brand hover:underline">{kind === "division" ? "Division register" : "Department register"}</Link>
        <ChevronRight className="size-3 shrink-0 text-ink-muted" aria-hidden />
        <span className="min-w-0 truncate text-ink-muted sm:overflow-visible sm:whitespace-normal">{name}</span>
        {switcher && <CrumbSwitcher {...switcher} />}
      </nav>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between sm:gap-3">
        <h1 className="text-[26px] sm:text-[32px] font-semibold leading-[1.15] tracking-[-0.96px]">Risk Register</h1>
        <div className="flex items-center justify-end gap-3 max-sm:hidden">
          {onBulk && (
            <button type="button" onClick={onBulk} className="btn-secondary btn-auto">
              <FileSpreadsheet className="size-[18px]" strokeWidth={1.5} aria-hidden />
              Bulk update
            </button>
          )}
          {canCreate && (
            <Link href="/risks/new" className="btn-primary btn-auto">
              <Plus className="size-[18px]" strokeWidth={2.5} />
              New risk
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}

const MORE_ROW = "group flex w-full cursor-pointer items-center gap-3 rounded-xl py-2 pl-2 pr-4 text-left text-[15px] font-medium transition-[background-color,transform] duration-500 ease-[cubic-bezier(0.32,0.72,0,1)] hover:bg-field active:scale-[0.98]";
const MORE_ICON = "flex size-9 shrink-0 items-center justify-center rounded-full transition-transform duration-500 ease-[cubic-bezier(0.32,0.72,0,1)] group-hover:scale-105 group-active:scale-95";

/** Phone only: the page actions (new risk, bulk update) folded into one round button beside the filters, so the header is just a title. */
export function MoreMenu({ canCreate, onBulk }: { canCreate: boolean; onBulk?: () => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useOutsideClick(ref, () => setOpen(false));
  if (!canCreate && !onBulk) return null;
  return (
    <div ref={ref} className="relative shrink-0 sm:hidden" onKeyDown={(e) => e.key === "Escape" && setOpen(false)}>
      <button
        type="button"
        aria-label="More actions"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className={cn("flex size-12 cursor-pointer items-center justify-center rounded-full transition-[background-color,transform] duration-500 ease-[cubic-bezier(0.32,0.72,0,1)] active:scale-[0.96]", open ? "bg-line" : "bg-field")}
      >
        <Ellipsis className="size-5" strokeWidth={1.75} aria-hidden />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-full z-30 mt-2 flex w-[230px] animate-[fade-up_450ms_cubic-bezier(0.32,0.72,0,1)] flex-col gap-0.5 rounded-2xl border border-line bg-surface p-1.5 shadow-[0_4px_16px_rgba(0,0,0,0.08)]">
            {canCreate && (
              <Link role="menuitem" href="/risks/new" className={MORE_ROW} onClick={() => setOpen(false)}>
                <span className={cn(MORE_ICON, "bg-brand text-white")}><Plus className="size-[18px]" strokeWidth={2} aria-hidden /></span>
                New risk
              </Link>
            )}
            {onBulk && (
              <button type="button" role="menuitem" className={MORE_ROW} onClick={() => { setOpen(false); onBulk(); }}>
                <span className={cn(MORE_ICON, "bg-field")}><FileSpreadsheet className="size-[18px]" strokeWidth={1.5} aria-hidden /></span>
                Bulk update
              </button>
            )}
        </div>
      )}
    </div>
  );
}

export function SearchBar({ value, onSearch }: { value: string; onSearch: (q: string) => void }) {
  const [draft, setDraft] = useState(value);
  // Keep the box in step when the filter is cleared from its chip.
  const [seen, setSeen] = useState(value);
  if (value !== seen) {
    setSeen(value);
    setDraft(value);
  }

  return (
    <form
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        onSearch(draft.trim());
      }}
      className="flex h-12 items-center gap-3 rounded-full bg-field px-5 sm:h-14 sm:pl-[26px] sm:pr-2"
    >
      <input
        enterKeyHint="search"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        placeholder="Search risks"
        aria-label="Search risks"
        className="min-w-0 flex-1 bg-transparent text-[15px] leading-[1.6] outline-none placeholder:text-placeholder"
      />
      <button type="submit" aria-label="Search" className="btn-primary btn-auto !size-10 !p-0 max-sm:!hidden">
        <Search className="size-5" />
      </button>
    </form>
  );
}

export interface Chip {
  id: string;
  label: string;
  /** Omitted when the filter is fixed and cannot be removed. */
  onRemove?: () => void;
}

export function ActiveFilters({ chips, onClearAll }: { chips: Chip[]; onClearAll: () => void }) {
  if (chips.length === 0) return null;
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
      <div className="flex flex-wrap items-center gap-2">
        {chips.map((c) => (
          <span key={c.id} className={cn(PILL, "flex items-center gap-1.5 bg-field py-1.5 pl-3 text-[14px] font-medium leading-[1.4]", c.onRemove ? "pr-2" : "pr-3")}>
            {c.label}
            {c.onRemove && (
              <button type="button" aria-label={`Remove ${c.label}`} onClick={c.onRemove} className="cursor-pointer">
                <X className="size-3" strokeWidth={2.5} />
              </button>
            )}
          </span>
        ))}
      </div>
      <button type="button" onClick={onClearAll} className="shrink-0 cursor-pointer self-start py-1.5 text-[14px] font-medium text-brand hover:underline">
        Clear filters
      </button>
    </div>
  );
}
