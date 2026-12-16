"use client";

import Link from "next/link";
import { useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { toast } from "sonner";
import { Alert } from "@/components/auth/auth-ui";
import { RiskDialog } from "@/components/risk-detail/dialogs";
import { RiskForm, type RiskFormValues } from "@/components/risk-form/risk-form";
import { Skeleton } from "@/components/risk-detail/ui";
import { usePatchRisk, useRiskDetail } from "@/hooks/queries/use-risk-detail";
import { ApiError } from "@/lib/api-client";
import { useRegisterHref } from "@/hooks/use-register-return";
import type { RiskDetail } from "@/lib/risk-detail";

const startOf = (r: RiskDetail): Partial<RiskFormValues> => ({
  title: r.title,
  description: r.description ?? "",
  category: r.category,
  departmentId: r.department.id,
  ownerId: r.owner?.id ?? "",
  impact: r.impact,
  likelihood: r.likelihood,
  riskResponse: r.riskResponse,
  nextReviewDate: r.nextReviewDate ? r.nextReviewDate.slice(0, 10) : "",
  divisionIds: r.divisions.map((d) => d.id),
});

export default function EditRiskPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const risk = useRiskDetail(id);
  const patch = usePatchRisk(id);
  // Where the user came from (the register with its filters). Only in-app paths count, so a crafted link cannot send them elsewhere.
  const registerHref = useRegisterHref();
  const from = useSearchParams().get("from");
  const back = from && /^\/(?!\/)/.test(from) ? from : `/risks/${id}`;
  const [transferring, setTransferring] = useState(false);

  const onSubmit = (v: RiskFormValues) => {
    const was = startOf(risk.data!);
    const next: Record<string, unknown> = {
      title: v.title,
      description: v.description,
      category: v.category,
      ownerId: v.ownerId,
      impact: v.impact,
      likelihood: v.likelihood,
      riskResponse: v.riskResponse,
      nextReviewDate: v.nextReviewDate,
      divisionIds: v.divisionIds,
    };
    // Send only what changed, so the history records exactly those edits. Empty owner and date mean "cleared".
    const body = Object.fromEntries(
      Object.entries(next)
        .filter(([k, val]) => JSON.stringify(val) !== JSON.stringify(was[k as keyof RiskFormValues]))
        .map(([k, val]) => [k, (k === "ownerId" || k === "nextReviewDate") && !val ? null : val]),
    );
    if (!Object.keys(body).length) {
      toast.info("Nothing to save, no fields were changed");
      return;
    }
    patch.mutate(body, { onSuccess: () => { toast.success("Risk updated"); router.push(back); } });
  };

  const r = risk.data;
  return (
    <div className="flex w-full flex-col gap-8">
      <header className="flex flex-col gap-2">
        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 pb-3 text-[14px] leading-normal">
          <Link href={registerHref} className="text-brand hover:underline">Risk Register</Link>
          <ChevronRight className="size-3 text-ink-muted" aria-hidden />
          {r ? <Link href={`/risks/${id}`} className="text-brand hover:underline">{r.code}</Link> : <span className="text-ink-muted">Risk</span>}
          <ChevronRight className="size-3 text-ink-muted" aria-hidden />
          <span className="text-ink-muted">Edit</span>
        </nav>
        <h1 className="text-[24px] font-semibold leading-tight tracking-[-0.48px]">Edit risk</h1>
      </header>

      {risk.isPending ? (
        <div aria-busy="true" className="flex flex-col gap-4"><Skeleton className="h-14" /><Skeleton className="h-28" /><Skeleton className="h-14" /></div>
      ) : risk.error || !r ? (
        <Alert variant="error" title="Could not load the risk">{risk.error?.message ?? "Try again."}</Alert>
      ) : !r.can.edit ? (
        <Alert variant="error" title="You can't edit this risk">Only the risk&apos;s department can edit it. You can still read it and comment.</Alert>
      ) : r.archived ? (
        <Alert variant="error" title="This risk is archived">Unarchive it from its page before editing.</Alert>
      ) : (
        <RiskForm
          mode="edit"
          defaults={startOf(r)}
          onSubmit={onSubmit}
          pending={patch.isPending}
          error={patch.isError ? (patch.error instanceof ApiError ? patch.error.message : "Try again.") : undefined}
          cancelHref={back}
          departmentHint={
            <>
              The department is set when the risk is created and can&apos;t be edited. To move this risk to another department,{" "}
              <button type="button" onClick={() => setTransferring(true)} className="cursor-pointer text-brand hover:underline">transfer it</button>.
            </>
          }
        />
      )}
      {transferring && r && <RiskDialog kind="transfer" risk={r} onClose={() => setTransferring(false)} onDone={() => router.push(back)} />}
    </div>
  );
}
