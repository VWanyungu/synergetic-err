"use client";

import { useRef, useState } from "react";
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, ChevronsUpDown } from "lucide-react";
import { DropdownList } from "@/components/ui/dropdown";
import { useOutsideClick } from "@/hooks/use-outside-click";
import { cn } from "@/lib/utils";

const SIZES = [8, 16, 24, 48].map((n) => ({ id: String(n), name: String(n) }));
const EASE = "ease-[cubic-bezier(0.32,0.72,0,1)]";

function Round({ label, disabled, onClick, children }: { label: string; disabled: boolean; onClick: () => void; children: React.ReactNode }) {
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

/** Register footer: rows per page on the left; first, previous, next and last with "Page X of N" on the right. */
export function RegisterFooter({ summary, page, perPage, total, onPage, onPerPage }: { summary: string; page: number; perPage: number; total: number; onPage: (page: number) => void; onPerPage: (n: number) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useOutsideClick(ref, () => setOpen(false));
  const last = Math.max(Math.ceil(total / perPage), 1);

  return (
    <div className="flex items-center justify-between gap-3 pt-4 text-[14px]">
      <div className="flex items-center gap-4 sm:gap-6">
      <div ref={ref} className="relative flex items-center gap-2 text-ink-muted" onKeyDown={(e) => e.key === "Escape" && setOpen(false)}>
        <span className="hidden text-[14px] leading-normal sm:inline">Rows per page</span>
        <button type="button" aria-haspopup="listbox" aria-expanded={open} aria-label="Rows per page" onClick={() => setOpen((o) => !o)} className="flex cursor-pointer items-center gap-2 rounded-lg px-1.5 py-1 text-[14px] font-medium leading-normal text-ink hover:bg-field">
          {perPage}
          <ChevronsUpDown className="size-3.5" />
        </button>
        {open && (
          <div className="absolute bottom-full left-0 z-20 mb-2 w-max min-w-full rounded-2xl border border-line bg-surface p-1.5 shadow-[0_4px_16px_rgba(0,0,0,0.08)]">
            <DropdownList items={SIZES} selectedId={String(perPage)} onSelect={(id) => { onPerPage(Number(id)); setOpen(false); }} />
          </div>
        )}
      </div>
        <span className="hidden whitespace-nowrap text-[14px] leading-normal text-ink-muted md:inline">{summary}</span>
      </div>
      <div className="flex items-center gap-1.5 sm:gap-2">
        <span className="mr-1 whitespace-nowrap font-medium sm:mr-2">Page {page} of {last}</span>
        <Round label="First page" disabled={page <= 1} onClick={() => onPage(1)}><ChevronsLeft className="size-4" /></Round>
        <Round label="Previous page" disabled={page <= 1} onClick={() => onPage(page - 1)}><ChevronLeft className="size-4" /></Round>
        <Round label="Next page" disabled={page >= last} onClick={() => onPage(page + 1)}><ChevronRight className="size-4" /></Round>
        <Round label="Last page" disabled={page >= last} onClick={() => onPage(last)}><ChevronsRight className="size-4" /></Round>
      </div>
    </div>
  );
}
