"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { toast } from "sonner";
import { RiskForm, type RiskFormValues } from "@/components/risk-form/risk-form";
import { useCreateRisk } from "@/hooks/queries/use-create-risk";
import { ApiError } from "@/lib/api-client";
import { useRegisterHref } from "@/hooks/use-register-return";

export default function NewRiskPage() {
  const registerHref = useRegisterHref();
  const router = useRouter();
  const create = useCreateRisk();

  const onSubmit = (v: RiskFormValues) =>
    create.mutate(
      {
        title: v.title,
        description: v.description,
        category: v.category,
        departmentId: v.departmentId,
        ownerId: v.ownerId || null,
        impact: v.impact,
        likelihood: v.likelihood,
        riskResponse: v.riskResponse || undefined,
        nextReviewDate: v.nextReviewDate || null,
        divisionIds: v.divisionIds,
        action: v.actionTitle.trim()
          ? { title: v.actionTitle.trim(), ownerId: v.actionOwnerId || null, dueDate: v.actionDueDate || null, status: v.actionStatus }
          : null,
      },
      {
        onSuccess: ({ code }) => {
          toast.success(`Risk ${code} created`);
          router.push("/risks");
        },
      },
    );

  return (
    <div className="flex w-full flex-col gap-8">
      <header className="flex flex-col gap-2">
        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 pb-3 text-[14px] leading-normal">
          <Link href={registerHref} className="text-brand hover:underline">Risk Register</Link>
          <ChevronRight className="size-3 text-ink-muted" aria-hidden />
          <span className="text-ink-muted">New risk</span>
        </nav>
        <h1 className="text-[24px] font-semibold leading-tight tracking-[-0.48px]">New risk</h1>
      </header>
      <RiskForm
        mode="create"
        onSubmit={onSubmit}
        pending={create.isPending}
        error={create.isError ? (create.error instanceof ApiError ? create.error.message : "Try again.") : undefined}
        cancelHref="/risks"
      />
    </div>
  );
}
