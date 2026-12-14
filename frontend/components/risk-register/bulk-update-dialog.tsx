"use client";

import { useId, useRef, useState } from "react";
import { ArrowDownToLine, ArrowRight, CircleCheck, FileSpreadsheet, Info, TriangleAlert, UploadCloud, X } from "lucide-react";
import { toast } from "sonner";
import { Spinner } from "@/components/auth/auth-ui";
import { Modal } from "@/components/risk-detail/ui";
import { readBase64, saveBase64Xlsx, useBulkTemplate, useBulkUpload, type BulkResult } from "@/hooks/queries/use-bulk-update";
import { cn } from "@/lib/utils";

const MAX_BYTES = 5 * 1024 * 1024;
const SPRING = "motion-safe:transition-all motion-safe:duration-500 motion-safe:ease-[cubic-bezier(0.32,0.72,0,1)]";
const short = (s: string) => (s === "" ? "empty" : s.length > 48 ? `${s.slice(0, 48)}…` : s);

/** One step: a single bordered card, since the dialog around it already has the bezel. */
function Step({ n, title, delay, children }: { n: number; title: string; delay: number; children: React.ReactNode }) {
  return (
    <section className="flex animate-fade-up flex-col gap-3 rounded-xl border border-line bg-surface p-4" style={{ "--delay": `${delay}ms` } as React.CSSProperties}>
      <div className="flex items-center gap-2.5">
        <span className="flex size-6 items-center justify-center rounded-full bg-field text-[12px] font-semibold tabular-nums">{n}</span>
        <h3 className="text-[15px] font-semibold leading-[1.4] tracking-[-0.15px]">{title}</h3>
      </div>
      {children}
    </section>
  );
}

const Tile = ({ label, value, tone }: { label: string; value: number; tone: "brand" | "plain" | "danger" }) => (
  <div className={cn("flex flex-1 flex-col gap-0.5 rounded-xl px-4 py-3", tone === "brand" && "bg-brand-bg text-brand-text-muted", tone === "plain" && "bg-field", tone === "danger" && "bg-danger-bg text-danger-fg")}>
    <span className="text-[24px] font-semibold leading-none tabular-nums tracking-[-0.5px]">{value}</span>
    <span className="text-[13px] font-medium leading-normal">{label}</span>
  </div>
);

function Review({ result }: { result: BulkResult }) {
  const byRisk = new Map<string, BulkResult["changes"]>();
  for (const c of result.changes) byRisk.set(c.code, [...(byRisk.get(c.code) ?? []), c]);
  return (
    <div className="flex flex-col gap-3" aria-live="polite">
      <div className="flex gap-2">
        <Tile label={result.updated === 1 ? "Risk will update" : "Risks will update"} value={result.updated} tone="brand" />
        <Tile label="Unchanged" value={result.unchanged} tone="plain" />
        <Tile label={result.errors.length === 1 ? "Problem to fix" : "Problems to fix"} value={result.errors.length} tone={result.errors.length ? "danger" : "plain"} />
      </div>
      {result.errors.length > 0 && (
        <div className="flex max-h-48 flex-col gap-1.5 overflow-y-auto rounded-xl bg-danger-bg p-3 text-[14px] leading-normal text-danger-fg">
          <p className="flex items-center gap-2 font-medium">
            <TriangleAlert className="size-4 shrink-0" strokeWidth={1.75} aria-hidden />
            Nothing is saved until the file is clean. Fix these and upload it again.
          </p>
          <ul className="flex flex-col gap-1 pl-6">
            {result.errors.map((e, i) => (
              <li key={i}>
                <span className="font-medium tabular-nums">Row {e.row}{e.code && ` · ${e.code}`}:</span> {e.message}
              </li>
            ))}
          </ul>
        </div>
      )}
      {byRisk.size > 0 && (
        <ul className="flex max-h-60 flex-col divide-y divide-line overflow-y-auto rounded-xl border border-line text-[14px] leading-normal">
          {[...byRisk].map(([code, list]) => (
            <li key={code} className="flex flex-col gap-1 px-3.5 py-2.5">
              <span className="font-semibold tabular-nums">{code}</span>
              {list.map((c) => (
                <p key={c.field} className="flex flex-wrap items-center gap-x-2 text-ink-muted">
                  <span className="w-32 shrink-0">{c.field}</span>
                  <span title={c.from} className="line-through decoration-ink-muted/40">{short(c.from)}</span>
                  <ArrowRight className="size-3.5 shrink-0" aria-hidden />
                  <span title={c.to} className="font-medium text-ink">{short(c.to)}</span>
                </p>
              ))}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function BulkUpdateDialog({ query, onClose }: { query: string; onClose: () => void }) {
  const template = useBulkTemplate();
  const upload = useBulkUpload();
  const inputId = useId();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<{ name: string; data: string } | null>(null);
  const [result, setResult] = useState<BulkResult | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [over, setOver] = useState(false);

  const download = () =>
    template.mutate(query, {
      onSuccess: (d) => {
        saveBase64Xlsx(d.file, d.filename);
        toast.success(`${d.count} ${d.count === 1 ? "risk" : "risks"} in the template`);
      },
      onError: (e) => toast.error(e.message),
    });

  const pick = async (f: File | undefined) => {
    if (!f) return;
    setResult(null);
    setProblem(null);
    if (!f.name.toLowerCase().endsWith(".xlsx")) return setProblem("Choose an .xlsx file: the template you downloaded.");
    if (f.size > MAX_BYTES) return setProblem("That file is over 5 MB.");
    const data = await readBase64(f).catch(() => null);
    if (!data) return setProblem("Could not read the file.");
    setFile({ name: f.name, data });
    upload.mutate({ file: data, dryRun: true }, { onSuccess: setResult, onError: (e) => setProblem(e.message) });
  };
  const clear = () => {
    setFile(null);
    setResult(null);
    setProblem(null);
    if (input.current) input.current.value = "";
  };
  const apply = () =>
    file &&
    upload.mutate(
      { file: file.data, dryRun: false },
      {
        onSuccess: (r) => {
          setResult(r);
          toast.success(`${r.updated} ${r.updated === 1 ? "risk" : "risks"} updated`);
        },
        onError: (e) => setProblem(e.message),
      },
    );

  const checking = upload.isPending && upload.variables?.dryRun !== false;
  const saving = upload.isPending && upload.variables?.dryRun === false;
  const done = result?.applied;
  const ready = !!result && !done && result.errors.length === 0 && result.updated > 0;

  return (
    <Modal title="Bulk update risks" onClose={onClose} width={720}>
      {done ? (
        <div className="flex animate-fade-up flex-col items-center gap-3 px-6 py-12 text-center">
          <span className="flex size-12 items-center justify-center rounded-full bg-brand-bg text-brand">
            <CircleCheck className="size-6" strokeWidth={1.5} aria-hidden />
          </span>
          <p className="text-[18px] font-semibold tracking-[-0.2px]">{result.updated} {result.updated === 1 ? "risk" : "risks"} updated</p>
          <p className="max-w-sm text-[15px] leading-[1.6] text-ink-muted">{result.unchanged > 0 ? `${result.unchanged} were already up to date. ` : ""}Each change is in the risk’s activity history.</p>
          <button type="button" className="btn-primary btn-auto mt-2" onClick={onClose}>Done</button>
        </div>
      ) : (
        <>
          <div className="flex flex-col gap-3 px-5 pb-2 pt-5">
            <Step n={1} title="Download the template" delay={0}>
              <p className="flex items-start gap-2 text-[14px] leading-normal text-ink-muted">
                <Info className="mt-0.5 size-4 shrink-0" strokeWidth={1.75} aria-hidden />
                <span>
                  You can edit existing risks and their mitigation plans. You cannot create new risks here, and you can add at most 25 new mitigation plans per file.
                </span>
              </p>
              <button type="button" onClick={download} disabled={template.isPending} className={cn("btn-secondary btn-auto group self-start !pr-1.5 active:scale-[0.98]", SPRING)}>
                {template.isPending ? <Spinner /> : <FileSpreadsheet className="size-[18px]" strokeWidth={1.5} aria-hidden />}
                Download .xlsx
                <span className="flex size-7 items-center justify-center rounded-full bg-ink/5">
                  <ArrowDownToLine className={cn("size-4 group-hover:translate-y-px", SPRING)} strokeWidth={1.75} aria-hidden />
                </span>
              </button>
            </Step>

            <Step n={2} title="Upload your changes" delay={80}>
              <input id={inputId} ref={input} type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="peer sr-only" onChange={(e) => pick(e.target.files?.[0])} />
              {file ? (
                <div className="flex items-center gap-3 rounded-xl bg-field px-3.5 py-2.5">
                  {checking ? <Spinner /> : <FileSpreadsheet className="size-[18px] shrink-0 text-brand" strokeWidth={1.5} aria-hidden />}
                  <span className="min-w-0 flex-1 truncate text-[14px] font-medium">{file.name}</span>
                  {checking && <span className="text-[13px] text-ink-muted">Checking…</span>}
                  <button type="button" aria-label="Remove file" onClick={clear} disabled={saving} className="flex size-6 cursor-pointer items-center justify-center rounded-full text-ink-muted hover:bg-ink/5 hover:text-ink disabled:opacity-50">
                    <X className="size-4" strokeWidth={1.75} />
                  </button>
                </div>
              ) : (
                <label
                  htmlFor={inputId}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setOver(true);
                  }}
                  onDragLeave={() => setOver(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setOver(false);
                    pick(e.dataTransfer.files[0]);
                  }}
                  className={cn("flex cursor-pointer flex-col items-center gap-1.5 rounded-xl border border-dashed px-4 py-8 text-center peer-focus-visible:ring-2 peer-focus-visible:ring-brand/40", SPRING, over ? "scale-[1.01] border-brand bg-brand-bg" : "border-line-input bg-subtle hover:bg-field")}
                >
                  <UploadCloud className="size-6 text-ink-muted" strokeWidth={1.5} aria-hidden />
                  <span className="text-[14px] font-medium">Drop the filled template here, or <span className="text-brand">browse</span></span>
                  <span className="text-[13px] text-ink-muted">.xlsx, up to 5 MB. You will see every change before anything is saved.</span>
                </label>
              )}
              {problem && (
                <p role="alert" className="flex items-start gap-2 text-[14px] leading-normal text-danger-fg">
                  <TriangleAlert className="mt-0.5 size-4 shrink-0" strokeWidth={1.75} aria-hidden />
                  {problem}
                </p>
              )}
            </Step>

            {result && (
              <div className="animate-fade-up px-1 pt-1">
                <Review result={result} />
              </div>
            )}
          </div>
          <div className="mt-2 flex justify-end gap-3 border-t border-line px-6 py-4">
            <button type="button" className="btn-secondary btn-auto" onClick={onClose} disabled={saving}>Cancel</button>
            <button type="button" className={cn("btn-primary btn-auto active:scale-[0.98]", SPRING)} onClick={apply} disabled={!ready || saving}>
              {saving && <Spinner />}
              {ready ? `Apply ${result.updated} ${result.updated === 1 ? "update" : "updates"}` : "Apply updates"}
            </button>
          </div>
        </>
      )}
    </Modal>
  );
}
