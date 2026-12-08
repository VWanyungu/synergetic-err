"use client";

import { useEffect } from "react";
import Link from "next/link";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Alert, Spinner } from "@/components/auth/auth-ui";
import { ChipGroup, DateField, SegmentGroup, SelectField, TextareaField, TextField } from "@/components/risk-form/fields";
import { useRiskFormOptions } from "@/hooks/queries/use-create-risk";
import { useDepartments } from "@/hooks/queries/use-risks";

const score = z.number({ error: "Choose a score." }).int().min(1).max(5);
const schema = z.object({
  title: z.string().trim().min(1, "Enter a title for this risk.").max(255),
  description: z.string().max(5000),
  category: z.string().min(1, "Choose a category."),
  departmentId: z.string().min(1, "Choose a department."),
  ownerId: z.string(),
  impact: score,
  likelihood: score,
  riskResponse: z.string(),
  nextReviewDate: z.string(),
  divisionIds: z.array(z.string()),
  actionTitle: z.string().max(255),
  actionOwnerId: z.string(),
  actionDueDate: z.string(),
  actionStatus: z.string(),
});
export type RiskFormValues = z.infer<typeof schema>;

const SCORES = [1, 2, 3, 4, 5].map((n) => ({ value: n, label: String(n) }));
const RESPONSES = ["Accept", "Mitigate", "Transfer", "Avoid"].map((l) => ({ value: l.toLowerCase(), label: l }));
const STATUSES = [
  { value: "not_started", label: "Not started" },
  { value: "in_progress", label: "In progress" },
  { value: "completed", label: "Done" },
];
const today = new Date().toISOString().slice(0, 10);

const EMPTY = {
  title: "", description: "", category: "", departmentId: "", ownerId: "", riskResponse: "",
  nextReviewDate: "", divisionIds: [], actionTitle: "", actionOwnerId: "", actionDueDate: "", actionStatus: "not_started",
} as unknown as RiskFormValues;

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-4 border-b border-line py-8 last:border-b-0 md:flex-row md:gap-10">
      <h2 className="w-[200px] shrink-0 text-[11px] font-medium uppercase leading-[1.3] tracking-[0.66px]">{title}</h2>
      <div className="flex min-w-0 flex-1 flex-col gap-5">{children}</div>
    </section>
  );
}

const Row = ({ children }: { children: React.ReactNode }) => <div className="grid gap-4 sm:grid-cols-2">{children}</div>;

/** Same shape as the form, so nothing jumps when the options arrive. */
function FormSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading form">
      {[[56, 120, 56, 56], [40, 40, 56], [34, 34], [120, 56, 40]].map((rows, i) => (
        <Section key={i} title="">
          {rows.map((h, j) => <div key={j} style={{ height: h }} className="animate-pulse rounded-t-sm bg-field" />)}
        </Section>
      ))}
    </div>
  );
}

/**
 * The risk form, shared by "New risk" and "Edit risk". Edit starts from `defaults`, keeps the department fixed (a risk
 * moves by transfer) and leaves out the mitigation plan, which has its own tab on the risk.
 */
export function RiskForm({
  mode, defaults, onSubmit, pending, error, cancelHref, departmentHint,
}: {
  /** Edit only: why the department is locked, shown behind its help icon. */
  departmentHint?: React.ReactNode;
  mode: "create" | "edit";
  defaults?: Partial<RiskFormValues>;
  onSubmit: (v: RiskFormValues) => void;
  pending: boolean;
  error?: string;
  cancelHref: string;
}) {
  const editing = mode === "edit";
  const options = useRiskFormOptions();
  const departments = useDepartments();
  const {
    register, control, handleSubmit, setValue, getValues,
    formState: { errors, isSubmitted },
  } = useForm<RiskFormValues>({ resolver: zodResolver(schema), defaultValues: { ...EMPTY, ...defaults } });

  // The signed-in user owns a new risk unless the form says otherwise.
  const me = options.data?.currentUserId;
  useEffect(() => {
    if (!editing && me && !getValues("ownerId")) setValue("ownerId", me);
  }, [editing, me, getValues, setValue]);

  // A Risk Champion can only pick their own departments; with one, it is fixed.
  const own = options.data?.scopedDepartmentIds;
  const onlyOne = own?.length === 1 ? own[0] : undefined;
  useEffect(() => {
    if (!editing && onlyOne) setValue("departmentId", onlyOne);
  }, [editing, onlyOne, setValue]);

  const failed = Object.keys(errors).length;
  const names = options.data?.categories.map((c) => ({ id: c, name: c })) ?? [];
  const people = options.data?.owners ?? [];
  const loadError = options.error ?? departments.error;

  if (loadError)
    return (
      <div className="flex flex-col items-start gap-3">
        <Alert variant="error" title="Could not load the form">{loadError.message}</Alert>
        <button type="button" className="btn-secondary btn-auto" onClick={() => { options.refetch(); departments.refetch(); }}>
          Try again
        </button>
      </div>
    );
  if (options.isPending || departments.isPending) return <FormSkeleton />;

  const verb = editing ? "save" : "create";
  return (
    <form noValidate onSubmit={handleSubmit(onSubmit)}>
      {isSubmitted && failed > 0 && (
        <Alert variant="error" title={`${failed} ${failed === 1 ? "field needs" : "fields need"} attention`}>
          Fix the highlighted {failed === 1 ? "field" : "fields"}, then {verb} the risk again.
        </Alert>
      )}
      {error && <Alert variant="error" title={`Could not ${verb} the risk`}>{error}</Alert>}

      <Section title="Risk details">
        <TextField label="Title *" placeholder="Short name for the risk" error={errors.title?.message} {...register("title")} />
        <TextareaField label="Description" placeholder="What could happen, what causes it, and what it would affect." {...register("description")} />
        <Controller name="category" control={control} render={({ field }) => (
          <SelectField label="Category *" value={field.value} items={names} onChange={field.onChange}
            placeholder="Select a category" emptyText="No categories yet" error={errors.category?.message} />
        )} />
        <Row>
          <Controller name="departmentId" control={control} render={({ field }) => (
            <SelectField label="Department *" value={field.value} items={own ? (departments.data ?? []).filter((d) => own.includes(d.id)) : (departments.data ?? [])} onChange={field.onChange}
              disabled={editing} hint={departmentHint}
              placeholder="Select a department" emptyText="No departments yet" error={errors.departmentId?.message} />
          )} />
          <Controller name="ownerId" control={control} render={({ field }) => (
            <SelectField label="Risk owner" value={field.value} items={people} onChange={field.onChange}
              placeholder="Unassigned" emptyText="No users yet" />
          )} />
        </Row>
      </Section>

      <Section title="Assessment">
        <Row>
          <Controller name="impact" control={control} render={({ field }) => (
            <SegmentGroup label="Impact" value={field.value} options={SCORES} onChange={field.onChange}
              ends={["Lowest", "Highest"]} error={errors.impact?.message} />
          )} />
          <Controller name="likelihood" control={control} render={({ field }) => (
            <SegmentGroup label="Likelihood" value={field.value} options={SCORES} onChange={field.onChange}
              ends={["Rare", "Almost certain"]} error={errors.likelihood?.message} />
          )} />
        </Row>
        <Controller name="riskResponse" control={control} render={({ field }) => (
          <SegmentGroup label="Risk response" value={field.value} options={RESPONSES} onChange={field.onChange} />
        )} />
        <Row>
          <DateField label="Next review date" min={editing ? undefined : today} {...register("nextReviewDate")} />
        </Row>
      </Section>

      <Section title="Affected divisions">
        <Controller name="divisionIds" control={control} render={({ field }) => (
          <ChipGroup options={options.data?.divisions ?? []} value={field.value} onChange={field.onChange}
            emptyText="No divisions available." />
        )} />
      </Section>

      {!editing && (
        <Section title="Mitigation plan">
          <TextareaField label="Action" placeholder="Describe the action that reduces this risk." {...register("actionTitle")} />
          <Row>
            <Controller name="actionOwnerId" control={control} render={({ field }) => (
              <SelectField label="Owner" value={field.value} items={people} onChange={field.onChange}
                placeholder="Select an owner" emptyText="No users yet" />
            )} />
            <DateField label="Due date" min={today} {...register("actionDueDate")} />
          </Row>
          <Controller name="actionStatus" control={control} render={({ field }) => (
            <SegmentGroup label="Status" value={field.value} options={STATUSES} onChange={field.onChange} />
          )} />
        </Section>
      )}

      <div className="flex justify-end gap-3 pt-8">
        <Link href={cancelHref} className="btn-secondary btn-auto">Cancel</Link>
        <button type="submit" disabled={pending} className="btn-primary btn-auto">
          {pending && <Spinner />}
          {editing ? "Save changes" : "Create risk"}
        </button>
      </div>
    </form>
  );
}
