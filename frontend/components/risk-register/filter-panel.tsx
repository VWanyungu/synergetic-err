"use client";

import { Check, SlidersHorizontal } from "lucide-react";
import { Dropdown, MultiDropdown, type DropdownItem } from "@/components/ui/dropdown";
import { currentMonth, DateFilter, monthLabel } from "@/components/risk-register/filter-menus";
import type { RegisterFilters } from "@/hooks/queries/use-risk-register";
import type { RatingBand } from "@/lib/risk";
import { cn } from "@/lib/utils";

// Mitigation is the risk's chosen response.
export const MITIGATION = [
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

/** One card of the panel, built like the register cards: flat surface, 24px radius, no shadow. A `title` labels its pills. */
function Section({ label, title, children, delay = 0, className }: { label: string; title?: string; children: React.ReactNode; delay?: number; className?: string }) {
  return (
    <section role="group" aria-label={label} className={cn("animate-fade-up flex flex-col gap-3 rounded-[24px] bg-surface p-5 sm:p-6", className)} style={{ "--delay": `${delay}ms` } as React.CSSProperties}>
      {title && <span className="text-[13px] font-medium text-ink-muted">{title}</span>}
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </section>
  );
}

/** A dropdown with its label above it. */
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-2 [&_button[aria-haspopup]]:border-transparent [&_button[aria-haspopup]]:bg-field [&_button[aria-haspopup]]:shadow-none">
      <span className="text-[13px] font-medium text-ink-muted">{label}</span>
      {children}
    </div>
  );
}

/** A multi-select pill: tapping flips it on or off straight away. */
function Toggle({ on, onClick, dot, hint, children }: { on: boolean; onClick: () => void; dot?: string; /** What the option means, shown on hover. */ hint?: string; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      title={hint}
      onClick={onClick}
      className={cn(
        "flex cursor-pointer items-center gap-2 rounded-full py-1.5 pl-3 pr-3.5 text-[13px] font-medium transition-[background-color,color,transform] duration-500 active:scale-[0.97]",
        EASE,
        on ? "bg-button text-white" : "bg-field hover:bg-line",
      )}
    >
      {on ? <Check className="size-3.5" strokeWidth={2.5} aria-hidden /> : dot && <span className={cn("size-2 rounded-full", dot)} aria-hidden />}
      {children}
    </button>
  );
}

const flip = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

const RATINGS: { id: RatingBand; label: string; dot: string; hint: string }[] = [
  { id: "high", label: "High", dot: "bg-red-500", hint: "Rating 15 to 25: needs urgent attention." },
  { id: "medium", label: "Medium", dot: "bg-amber-500", hint: "Rating 9 to 14: monitor and mitigate." },
  { id: "low", label: "Low", dot: "bg-green-400", hint: "Rating 1 to 8: acceptable with routine monitoring." },
];

const STATUS_HINT = {
  active: "Risks being actively managed",
  inactive: "Risks no longer being managed",
  archived: "Soft deleted risks taken off the live register",
};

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
  multiDepartment,
  onClear,
  onClose,
  canClear,
  count,
}: {
  filters: RegisterFilters;
  onChange: (patch: Partial<RegisterFilters>) => void;
  categories: string[];
  owners: DropdownItem[];
  /** Picking one filters a division register, or opens that department's register. */
  departments: DropdownItem[];
  mitigation: string[];
  onMitigation: (ids: string[]) => void;
  /** Pick several departments at once. Off on one department's register, where the picker opens another register. */
  multiDepartment: boolean;
  onClear: () => void;
  onClose: () => void;
  canClear: boolean;
  count: number;
}) {
  return (
    <div id="register-filters" role="region" aria-label="Register filters" className="animate-fade-up relative z-40 -mt-5 rounded-3xl rounded-tr-none bg-lime-bg sm:-mt-4 sm:rounded-[28px] sm:rounded-tr-none">
      <div className="flex flex-col gap-1 p-1">
        {/* Where a risk stands: quick pills, applied as they are tapped. */}
        <div className="grid grid-cols-1 gap-1 md:grid-cols-3">
          <Section label="Status" title="Status">
            {(["active", "inactive", "archived"] as const).map((s) => (
              <Toggle key={s} hint={STATUS_HINT[s]} on={filters.status.includes(s)} onClick={() => onChange({ status: flip(filters.status, s) })}>
                {s[0]!.toUpperCase() + s.slice(1)}
              </Toggle>
            ))}
          </Section>
          <Section label="Rating" title="Rating" delay={60}>
            {RATINGS.map((r) => (
              <Toggle key={r.id} dot={r.dot} hint={r.hint} on={filters.rating.includes(r.id)} onClick={() => onChange({ rating: flip(filters.rating, r.id) })}>
                {r.label}
              </Toggle>
            ))}
          </Section>
          <Section label="Last review" title="Review" delay={120}>
            <Toggle hint="Reviewed during the selected period (this month unless a snapshot is picked)." on={filters.reviewState.includes("reviewed")} onClick={() => onChange({ reviewState: flip(filters.reviewState, "reviewed") })}>
              Reviewed
            </Toggle>
            <Toggle hint="Not reviewed at all during the selected period." on={filters.reviewState.includes("not_reviewed")} onClick={() => onChange({ reviewState: flip(filters.reviewState, "not_reviewed") })}>
              Not reviewed
            </Toggle>
          </Section>
        </div>

        {/* Who, what and when: labelled dropdowns in a grid. */}
        <Section label="Narrow by" delay={180} >
          <div className="grid w-full grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-3 lg:gap-x-0 lg:[&>*]:border-line lg:[&>*]:px-6 lg:[&>*:nth-child(3n)]:border-l lg:[&>*:nth-child(3n)]:pr-0 lg:[&>*:nth-child(3n+1)]:pl-0 lg:[&>*:nth-child(3n+2)]:border-l">
            <Field label="Department">
              {multiDepartment ? (
                <MultiDropdown fullWidth allLabel="All departments" selectedIds={filters.departmentIds} items={departments} onChange={(departmentIds) => onChange({ departmentIds })} />
              ) : (
                <Dropdown fullWidth selectedId={filters.departmentId} items={[{ id: "", name: "All departments" }, ...departments]} onSelect={(departmentId) => onChange({ departmentId })} />
              )}
            </Field>
            <Field label="Owner">
              <MultiDropdown fullWidth allLabel="All owners" selectedIds={filters.ownerIds} items={owners} onChange={(ownerIds) => onChange({ ownerIds })} />
            </Field>
            <Field label="Category">
              <MultiDropdown fullWidth allLabel="All categories" selectedIds={filters.categories} items={categories.map((c) => ({ id: c, name: c }))} onChange={(categories) => onChange({ categories })} />
            </Field>
            <Field label="Mitigation">
              <MultiDropdown fullWidth allLabel="Any" selectedIds={mitigation} items={MITIGATION} onChange={onMitigation} />
            </Field>
            <Field label="Period">
              <DateFilter fullWidth label="Snapshot" empty={monthLabel(currentMonth())} month={filters.month} onApply={(month) => onChange({ month })} />
            </Field>
            <Field label="Order by">
              <Dropdown fullWidth selectedId={filters.sort} items={ORDERS} onSelect={(sort) => onChange({ sort })} />
            </Field>
          </div>
        </Section>

        <div className="flex items-center justify-between gap-4 px-5 py-3 sm:px-6">
          <button type="button" disabled={!canClear} onClick={onClear} className="cursor-pointer text-[14px] font-medium text-brand hover:underline disabled:cursor-default disabled:text-disabled disabled:no-underline">
            {count > 0 ? `Clear ${count} ${count === 1 ? "filter" : "filters"}` : "No filters applied"}
          </button>
          <button type="button" onClick={onClose} className="btn-secondary btn-auto group !bg-transparent !bg-none !shadow-none hover:!bg-surface/60">
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
