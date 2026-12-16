import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from "lucide-react";
import { cn } from "@/lib/utils";

const BTN = "flex size-9 items-center justify-center rounded-lg text-[13px] font-medium";
const EASE = "ease-[cubic-bezier(0.32,0.72,0,1)]";

/** Round page-step button, shared with the register footer. */
export function Round({ label, disabled, onClick, children }: { label: string; disabled: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={cn("flex size-9 items-center justify-center rounded-full border border-line bg-surface transition duration-300 active:scale-95 disabled:text-ink-muted disabled:opacity-50", EASE, !disabled && "cursor-pointer hover:bg-field")}
    >
      {children}
    </button>
  );
}

export function Pagination({
  page,
  perPage,
  total,
  label,
  compact,
  onPageChange,
}: {
  page: number;
  perPage: number;
  total: number;
  label: string;
  /** Narrow columns: previous/next only, count above. */
  compact?: boolean;
  onPageChange: (page: number) => void;
}) {
  const last = Math.max(Math.ceil(total / perPage), 1);
  if (last === 1) return null;

  const from = (page - 1) * perPage + 1;
  const to = Math.min(page * perPage, total);
  const nav = (target: number, disabled: boolean, aria: string, icon: React.ReactNode) => (
    <button
      type="button"
      aria-label={aria}
      disabled={disabled}
      onClick={() => onPageChange(target)}
      className={cn(BTN, "border border-line bg-surface hover:bg-field disabled:opacity-40 disabled:hover:bg-surface", !disabled && "cursor-pointer")}
    >
      {icon}
    </button>
  );

  const short = (
      <div className="flex items-center justify-between gap-2 pt-4 lg:px-3">
        <span className="text-[13px] text-ink-muted">{from}–{to} of {total}</span>
        <div className="flex items-center gap-1.5">
          {nav(page - 1, page === 1, "Previous page", <ChevronLeft className="size-3.5" />)}
          {nav(page + 1, page === last, "Next page", <ChevronRight className="size-3.5" />)}
        </div>
      </div>
    );
  if (compact) return short;

  return (
    <>
    {/* Phones: the same "Page X of N" with round first, previous, next and last buttons as the register footer. */}
    <div className="flex items-center justify-end gap-1.5 pt-4 text-[14px] sm:hidden">
      <span className="mr-1 whitespace-nowrap font-medium">Page {page} of {last}</span>
      <Round label="First page" disabled={page <= 1} onClick={() => onPageChange(1)}><ChevronsLeft className="size-4" /></Round>
      <Round label="Previous page" disabled={page <= 1} onClick={() => onPageChange(page - 1)}><ChevronLeft className="size-4" /></Round>
      <Round label="Next page" disabled={page >= last} onClick={() => onPageChange(page + 1)}><ChevronRight className="size-4" /></Round>
      <Round label="Last page" disabled={page >= last} onClick={() => onPageChange(last)}><ChevronsRight className="size-4" /></Round>
    </div>
    <div className="hidden items-center justify-between gap-3 pt-4 sm:flex">
      <span className="text-[13px] text-ink-muted">
        {from}–{to} of {total} {label}
      </span>
      <div className="flex items-center gap-1.5">
        {nav(1, page === 1, "First page", <ChevronsLeft className="size-3.5" />)}
        {nav(page - 1, page === 1, "Previous page", <ChevronLeft className="size-3.5" />)}
        {Array.from({ length: last }, (_, i) => i + 1).map((p) => (
          <button
            key={p}
            type="button"
            aria-current={p === page ? "page" : undefined}
            onClick={() => onPageChange(p)}
            className={cn(BTN, "cursor-pointer", p === page ? "bg-field font-semibold" : "hover:bg-field")}
          >
            {p}
          </button>
        ))}
        {nav(page + 1, page === last, "Next page", <ChevronRight className="size-3.5" />)}
        {nav(last, page === last, "Last page", <ChevronsRight className="size-3.5" />)}
      </div>
    </div>
    </>
  );
}