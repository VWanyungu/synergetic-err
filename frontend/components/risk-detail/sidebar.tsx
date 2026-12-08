"use client";

import { useState } from "react";
import { Archive, ArchiveRestore, ArrowLeftRight, CircleCheck, CircleHelp, Link2, Settings } from "lucide-react";
import { toast } from "sonner";
import { ChipGroup, SelectField } from "@/components/risk-form/fields";
import { HoverPopover } from "@/components/ui/hover-popover";
import { Avatar, SectionLabel } from "@/components/risk-detail/ui";
import { RatingDial } from "@/components/risk-detail/rating-dial";
import type { DialogKind } from "@/components/risk-detail/dialogs";
import { useRiskFormOptions } from "@/hooks/queries/use-create-risk";
import { usePatchRisk, useRiskCommand } from "@/hooks/queries/use-risk-detail";
import { useDepartments } from "@/hooks/queries/use-risks";
import { fmtDate, RESPONSE_LABEL, type RiskDetail } from "@/lib/risk-detail";

type Draft = { impact: number; likelihood: number; riskResponse: string; category: string; divisionIds: string[]; ownerId: string };

function Block({ title, children, action, bare }: { title: string; children: React.ReactNode; action?: React.ReactNode; bare?: boolean }) {
  return (
    <section className="py-4">
      {!bare && <div className="mb-2 flex items-center justify-between"><SectionLabel sentence>{title}</SectionLabel>{action}</div>}
      {children}
    </section>
  );
}

export function Sidebar({ risk, onDialog }: { risk: RiskDetail; onDialog: (k: DialogKind) => void }) {
  // Fields are always editable; `edits` holds only what the user changed, so everything else follows the saved risk.
  const [edits, setEdits] = useState<Partial<Draft>>({});
  const [editingRating, setEditingRating] = useState(false);
  const options = useRiskFormOptions();
  const departments = useDepartments();
  const patch = usePatchRisk(risk.id);
  const review = useRiskCommand(risk.id, "review");
  const can = risk.can.edit;

  const saved: Draft = { impact: risk.impact, likelihood: risk.likelihood, riskResponse: risk.riskResponse, category: risk.category, divisionIds: risk.divisions.map((x) => x.id), ownerId: risk.owner?.id ?? "" };
  const d: Draft = { ...saved, ...edits };
  // Every change saves at once. The draft stays on screen until the save lands, and is dropped (reverting the field) if it fails.
  const change = (v: Partial<Draft>) => {
    setEdits((prev) => ({ ...prev, ...v }));
    const body = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, k === "ownerId" ? x || null : x]));
    const drop = () => setEdits((prev) => { const n = { ...prev }; (Object.keys(v) as (keyof Draft)[]).forEach((k) => { if (JSON.stringify(n[k]) === JSON.stringify(v[k])) delete n[k]; }); return n; });
    patch.mutate(body, {
      onSuccess: () => { drop(); toast.success(v.riskResponse === "accept" && risk.status !== "closed" ? "Risk updated and made inactive, as its response is Accept" : v.riskResponse && v.riskResponse !== "accept" && risk.status === "closed" ? "Risk updated and made active again" : "Risk updated"); },
      onError: (e) => { drop(); toast.error(e.message); },
    });
  };

  return (
    <aside className="flex min-w-0 flex-col" aria-label="Risk details">
      <Block
        title="Risk rating"
        action={can && !editingRating && (
          <button type="button" aria-label="Edit risk rating" onClick={() => setEditingRating(true)} className="flex size-6 cursor-pointer items-center justify-center rounded text-ink-muted hover:bg-field hover:text-ink">
            <Settings className="size-4" />
          </button>
        )}
      >
        {can && editingRating ? (
          <RatingDial
            rating={risk.rating}
            edit={{
              impact: d.impact,
              likelihood: d.likelihood,
              onChange: (v) => change({ impact: d.impact, likelihood: d.likelihood, ...v }),
              onDone: () => setEditingRating(false),
            }}
          />
        ) : (
          <RatingDial rating={risk.rating} />
        )}
      </Block>

      <Block title="Risk response" bare={can}>
        {can ? (
          <>
            <SelectField label="Risk response" value={d.riskResponse} items={Object.entries(RESPONSE_LABEL).map(([id, name]) => ({ id, name }))} onChange={(v) => change({ riskResponse: v })} placeholder="Select" emptyText="" />
          </>
        ) : (
          <p className="text-[14px] font-medium">{RESPONSE_LABEL[risk.riskResponse]}</p>
        )}
      </Block>

      <Block title="Category" bare={can}>
        {can ? (
          <>
            <SelectField label="Category" value={d.category} items={(options.data?.categories ?? []).map((c) => ({ id: c, name: c }))} onChange={(v) => change({ category: v })} placeholder="Select a category" emptyText={options.isPending ? "Loading…" : "No categories"} />
          </>
        ) : (
          <p className="text-[14px] font-medium">{risk.category}</p>
        )}
      </Block>

      <Block title="Affected divisions">
        {can ? (
          <>
            <ChipGroup options={options.data?.divisions ?? []} value={d.divisionIds} onChange={(v) => change({ divisionIds: v })} emptyText="No divisions available." />
          </>
        ) : risk.divisions.length ? (
          <ul className="flex flex-wrap gap-1.5">
            {risk.divisions.map((x) => <li key={x.id} className="rounded-full bg-brand-bg px-2.5 py-1 text-[11px] font-medium uppercase tracking-[0.5px] text-brand-text-muted">{x.name}</li>)}
          </ul>
        ) : (
          <p className="text-[14px] text-ink-muted">None</p>
        )}
      </Block>

      <Block title="Risk owner" bare={can}>
        {can ? (
          <>
            <SelectField label="Risk owner" value={d.ownerId} items={options.data?.owners ?? []} onChange={(v) => change({ ownerId: v })} placeholder="Unassigned" emptyText={options.isPending ? "Loading…" : "No users"} />
          </>
        ) : risk.owner ? (
          <div className="flex items-center gap-3">
            <Avatar name={risk.owner.name} />
            <div className="min-w-0">
              <p className="text-[14px] font-medium leading-[1.4]">{risk.owner.name}</p>
              <p className="text-[13px] leading-normal text-ink-muted">{[risk.owner.role, risk.owner.department].filter(Boolean).join(", ") || "No role"}</p>
            </div>
          </div>
        ) : (
          <p className="text-[14px] text-ink-muted">Unassigned</p>
        )}
      </Block>

      <section className="py-4">
        <div className="flex items-center gap-1.5">
          <SectionLabel sentence>Review</SectionLabel>
          <HoverPopover standalone label="About reviews" panel={<p className="px-2.5 py-2 text-[13px] leading-normal text-ink-muted">Clicking Log review marks this risk as reviewed. Adding a new comment does the same.</p>}>
            <CircleHelp className="size-4 text-ink-muted" aria-hidden />
          </HoverPopover>
        </div>
        <div className="mt-2 flex items-center justify-between gap-3">
          <div className="flex flex-col gap-0.5">
            <span className="text-[13px] leading-normal text-ink-muted">Last reviewed</span>
            <span className="text-[14px] font-medium leading-[1.4]">{risk.lastReviewedAt ? fmtDate(risk.lastReviewedAt) : "Never"}</span>
          </div>
          {can && (
            <button
              type="button"
              disabled={review.isPending}
              onClick={() => review.mutate(undefined, { onSuccess: () => toast.success("Review logged"), onError: (e) => toast.error(e.message) })}
              className="flex h-8 cursor-pointer items-center gap-1.5 rounded-full bg-field px-3 text-[13px] font-medium transition-[background-color,transform] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] hover:bg-line active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <CircleCheck className="size-3.5 text-brand" aria-hidden />
              Log review
            </button>
          )}
        </div>
      </section>

      <section className="py-4">
        <div className="flex items-center gap-1.5">
          <SectionLabel sentence>Department</SectionLabel>
          <HoverPopover standalone label="About the department" panel={<p className="px-2.5 py-2 text-[13px] leading-normal text-ink-muted">The department is set when the risk is created and can&apos;t be edited. To move this risk to another department, transfer it.</p>}>
            <CircleHelp className="size-4 text-ink-muted" aria-hidden />
          </HoverPopover>
        </div>
        <p className="mt-2 text-[14px] font-medium">{risk.department.name}</p>
      </section>

      <section className="py-4">
        <SectionLabel sentence>Participants</SectionLabel>
        <ul className="mt-2 flex flex-wrap gap-2">
          {risk.participants.map((p) => <li key={p.id}><Avatar name={p.name} /></li>)}
        </ul>
      </section>

      <div className="flex flex-col items-start gap-1 text-[14px]">
        {can && (
          <>
            <button type="button" onClick={() => onDialog("transfer")} className="flex cursor-pointer items-center gap-2 py-1.5 hover:text-brand"><ArrowLeftRight className="size-4" />Transfer risk</button>
            {risk.archived ? (
              <button type="button" onClick={() => onDialog("unarchive")} className="flex cursor-pointer items-center gap-2 py-1.5 hover:text-brand"><ArchiveRestore className="size-4" />Unarchive risk</button>
            ) : (risk.archiveRequest ? (
              <span className="flex items-center gap-2 py-1.5 text-ink-muted"><Archive className="size-4" />Archive requested</span>
            ) : (
              <button type="button" onClick={() => onDialog("archive")} className="flex cursor-pointer items-center gap-2 py-1.5 hover:text-brand"><Archive className="size-4" />{risk.can.archiveDirect ? "Archive risk" : "Request archive"}</button>
            ))}
          </>
        )}
        <button type="button" onClick={() => navigator.clipboard.writeText(window.location.href).then(() => toast.success("Link copied"), () => toast.error("Could not copy the link"))} className="flex cursor-pointer items-center gap-2 py-1.5 hover:text-brand"><Link2 className="size-4" />Copy link</button>
      </div>
    </aside>
  );
}
