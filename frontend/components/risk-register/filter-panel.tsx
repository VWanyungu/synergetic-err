"use client";

import { Check, SlidersHorizontal } from "lucide-react";
import { Dropdown, type DropdownItem } from "@/components/ui/dropdown";
import { currentMonth, DateFilter, monthLabel } from "@/components/risk-register/filter-menus";
import type { RegisterFilters } from "@/hooks/queries/use-risk-register";
import type { RatingBand } from "@/lib/risk";
import { cn } from "@/lib/utils";

// Mitigation is the risk's chosen response.
export const MITIGATION = [
  { id: "", name: "Any" },
  { id: "accept", name: "Accept" },
  { id: "mitigate", name: "Mitigate" },
  { id: "transfer", name: "Transfer" },
  { id: "avoid", name: "Avoid" },
  // Not a response but a gap: risks that have no mitigation plan at all.
  { id: "noPlan", name: "No mitigation plan" },
];

export const ORDERS = [
  { id: "latest", name: "Latest" },
  { id: "rating_desc", name: "Highest rating" },
  { id: "rating_asc", name: "Lowest rating" },
  { id: "reviewed", name: "Last reviewed" },
  { id: "title", name: "Title (A to Z)" },
  { id: "department", name: "Department" },
  { id: "owner", name: "Owner" },
  { id: "status", name: "Status" },
];

const EASE = "ease-[cubic-bezier(0.32,0.72,0,1)]";

/** Sits beside the search bar and matches its height. The badge counts the filters currently narrowing the list. */
export function FilterButton({ open, count, onClick }: { open: boolean; count: number; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-expanded={open}
      aria-controls="register-filters"
      onClick={onClick}
      className={cn(
        "relative flex h-12 shrink-0 cursor-pointer items-center gap-2.5 pl-4 pr-4 text-[15px] font-medium transition-[background-color,transform] duration-500 sm:h-14 sm:pl-5 sm:pr-6",
        EASE,
        // Open, it becomes the tab of the panel: square at the bottom, with a strip carrying its colour down into the panel and a fillet concentric with the search bar's rounded end, so the gap stays even around it.
        open ? "rounded-t-3xl bg-lime-bg sm:rounded-t-[28px] after:absolute after:inset-x-0 after:top-full after:h-2 after:bg-lime-bg sm:after:h-3 before:absolute before:right-full before:top-[calc(100%-24px)] before:size-8 before:bg-[radial-gradient(circle_at_0_0,transparent_32px,var(--color-lime-bg)_32px)] sm:before:top-[calc(100%-28px)] sm:before:size-10 sm:before:bg-[radial-gradient(circle_at_0_0,transparent_40px,var(--color-lime-bg)_40px)]" : "rounded-full bg-field hover:bg-line active:scale-[0.98]",
      )}
    >
      <SlidersHorizontal className="size-[18px]" strokeWidth={1.75} aria-hidden />
      <span className="max-sm:sr-only">Filters</span>
      {count > 0 && <span className="flex size-5 items-center justify-center rounded-full bg-brand text-[11px] font-semibold tabular-nums text-white">{count}</span>}
    </button>
  );
}

/** A label over its controls. Each group fades up a beat after the one before it. */
function Group({ label, children, delay = 0 }: { label: string; children: React.ReactNode; delay?: number }) {
  return (
    <div className="animate-fade-up flex flex-col gap-2.5" style={{ "--delay": `${delay}ms` } as React.CSSProperties}>
      <span className="text-[13px] font-medium text-ink-muted">{label}</span>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </div>
  );
}

/** One line of the scope card: the label on the left, its dropdown on the right. */
function Line({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 [&_button[aria-haspopup]]:border-transparent [&_button[aria-haspopup]]:bg-field [&_button[aria-haspopup]]:shadow-none">
      <span className="text-[14px] text-ink-muted">{label}</span>
      {children}
    </div>
  );
}

/** A multi-select pill: tapping flips it on or off straight away. */
function Toggle({ on, onClick, dot, children }: { on: boolean; onClick: () => void; dot?: string; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        "flex cursor-pointer items-center gap-2 rounded-full py-1.5 pl-3 pr-3.5 text-[13px] font-medium transition-[background-color,color,transform] duration-500 active:scale-[0.97]",
        EASE,
        on ? "bg-brand text-white" : "bg-surface shadow-[0_1px_2px_rgba(17,17,17,0.06)] hover:bg-field",
      )}
    >
      {on ? <Check className="size-3.5" strokeWidth={2.5} aria-hidden /> : dot && <span className={cn("size-2 rounded-full", dot)} aria-hidden />}
      {children}
    </button>
  );
}

const flip = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

const RATINGS: { id: RatingBand; label: string; dot: string }[] = [
  { id: "high", label: "High", dot: "bg-red-500" },
  { id: "medium", label: "Medium", dot: "bg-amber-500" },
  { id: "low", label: "Low", dot: "bg-green-400" },
];

/**
 * Every register filter in one panel, opened from the Filters button. It is a double bezel: a soft tray holding a
 * lighter core. Pills apply as they are tapped, so there is no Apply step.
 */
export function FilterPanel({
  filters,
  onChange,
  categories,
  owners,
  departments,
  mitigation,
  onMitigation,
  onClear,
  onClose,
  canClear,
  count,
}: {
  filters: RegisterFilters;
  onChange: (patch: Partial<RegisterFilters>) => void;
  categories: string[];
  owners: DropdownItem[];
  /** Only offered on a division register, where the owning department is an ordinary filter. */
  departments?: DropdownItem[];
  mitigation: string;
  onMitigation: (id: string) => void;
  onClear: () => void;
  onClose: () => void;
  canClear: boolean;
  count: number;
}) {
  return (
    <div id="register-filters" role="region" aria-label="Register filters" className="animate-fade-up relative z-40 -mt-5 rounded-3xl rounded-tr-none bg-lime-bg sm:-mt-4 sm:rounded-[28px] sm:rounded-tr-none">
      <div className="grid grid-cols-1 gap-8 p-5 sm:p-7 lg:grid-cols-[1fr_minmax(0,22rem)] lg:gap-12">
        {/* What state a risk is in: quick pills, applied as they are tapped. */}
        <div className="flex flex-col gap-7">
          <Group label="Status">
            {(["active", "inactive", "archived"] as const).map((s) => (
              <Toggle key={s} on={filters.status.includes(s)} onClick={() => onChange({ status: flip(filters.status, s) })}>
                {s[0]!.toUpperCase() + s.slice(1)}
              </Toggle>
            ))}
          </Group>
          <Group label="Rating" delay={60}>
            {RATINGS.map((r) => (
              <Toggle key={r.id} dot={r.dot} on={filters.rating.includes(r.id)} onClick={() => onChange({ rating: flip(filters.rating, r.id) })}>
                {r.label}
              </Toggle>
            ))}
          </Group>
          <Group label={`Review in ${monthLabel(filters.month || currentMonth())}`} delay={120}>
            <Toggle on={filters.reviewState.includes("reviewed")} onClick={() => onChange({ reviewState: flip(filters.reviewState, "reviewed") })}>
              Reviewed
            </Toggle>
            <Toggle on={filters.reviewState.includes("not_reviewed")} onClick={() => onChange({ reviewState: flip(filters.reviewState, "not_reviewed") })}>
              Not reviewed
            </Toggle>
          </Group>
        </div>

        {/* Who and when: one card, one line per dropdown. */}
        <div className="animate-fade-up flex flex-col justify-center gap-4 rounded-3xl bg-surface p-5 shadow-[0_12px_32px_-16px_rgba(17,17,17,0.12)]" style={{ "--delay": "80ms" } as React.CSSProperties}>
          <Line label="Category">
            <Dropdown align="right" selectedId={filters.category} items={[{ id: "", name: "All categories" }, ...categories.map((c) => ({ id: c, name: c }))]} onSelect={(category) => onChange({ category })} />
          </Line>
          <Line label="Mitigation">
            <Dropdown align="right" selectedId={mitigation} items={MITIGATION} onSelect={onMitigation} />
          </Line>
          <Line label="Owner">
            <Dropdown align="right" selectedId={filters.ownerId} items={[{ id: "", name: "All owners" }, ...owners]} onSelect={(ownerId) => onChange({ ownerId })} />
          </Line>
          {departments && (
            <Line label="Department">
              <Dropdown align="right" selectedId={filters.departmentId} items={[{ id: "", name: "All departments" }, ...departments]} onSelect={(departmentId) => onChange({ departmentId })} />
            </Line>
          )}
          <Line label="Period">
            <DateFilter label="Snapshot" empty={monthLabel(currentMonth())} month={filters.month} onApply={(month) => onChange({ month })} />
          </Line>
          <Line label="Order by">
            <Dropdown align="right" selectedId={filters.sort} items={ORDERS} onSelect={(sort) => onChange({ sort })} />
          </Line>
        </div>

        <div className="flex items-center justify-between gap-4 lg:col-span-2">
          <button type="button" disabled={!canClear} onClick={onClear} className="cursor-pointer text-[14px] font-medium text-brand hover:underline disabled:cursor-default disabled:text-disabled disabled:no-underline">
            {count > 0 ? `Clear ${count} ${count === 1 ? "filter" : "filters"}` : "No filters applied"}
          </button>
          <button type="button" onClick={onClose} className="btn-primary btn-auto group !pr-1.5">
            Done
            <span className="flex size-7 items-center justify-center rounded-full bg-white/15 transition-transform duration-500 ease-[cubic-bezier(0.32,0.72,0,1)] group-hover:translate-x-0.5 group-hover:scale-105">
              <Check className="size-4" strokeWidth={2.25} aria-hidden />
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
