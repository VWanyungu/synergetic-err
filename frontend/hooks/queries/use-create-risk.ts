import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api-client";

export interface FormOptions {
  categories: string[];
  owners: { id: string; name: string }[];
  /** Every division, unscoped: the picker for a risk's affected divisions, whatever the user's access. */
  divisions: { id: string; name: string }[];
  currentUserId: string | null;
  /** Set for a Risk Champion: the only department they can log risks in. */
  scopedDepartmentIds: string[] | null;
}

export interface NewRisk {
  title: string;
  description: string;
  category: string;
  departmentId: string;
  ownerId: string | null;
  impact: number;
  likelihood: number;
  riskResponse?: string;
  nextReviewDate: string | null;
  divisionIds: string[];
  action: { title: string; ownerId: string | null; dueDate: string | null; status: string } | null;
}

export const useRiskFormOptions = () =>
  useQuery({ queryKey: ["risk-form-options"], queryFn: () => api<FormOptions>("/risks/form-options"), staleTime: 5 * 60_000 });

export const useCreateRisk = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: NewRisk) => api<{ id: string; code: string }>("/risks", { method: "POST", body }),
    onSuccess: () => {
      // A new risk can introduce a category, so the form options go stale too.
      qc.invalidateQueries({ queryKey: ["risk-form-options"] });
      return qc.invalidateQueries({ queryKey: ["risks"] });
    },
  });
};
