import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api-client";
import type { MitigationAction, QuickFilter, RatingBand, RegisterData } from "@/lib/risk";

export const PER_PAGE = 8;

export interface RegisterFilters {
  departmentId: string;
  /** Show the risks that affect this department rather than the ones it owns. */
  divisionId: string;
  q: string;
  quick: QuickFilter[];
  /** Active / inactive: both or neither means no filter. Archived shows archived risks (the "deleted" ones) instead. */
  status: ("active" | "inactive" | "archived")[];
  /** Several allowed at once: a risk matches if it is any of them. Empty means no filter. */
  categories: string[];
  rating: RatingBand[];
  /** YYYY-MM: show the register as the monthly snapshot recorded it. Empty means today. */
  month: string;
  /** Last review column filter: reviewed (ever) and/or never reviewed. */
  reviewState: ("reviewed" | "not_reviewed")[];
  ownerIds: string[];
  /** Risk responses (the Mitigation filter): accept, mitigate, transfer, avoid, or "noPlan" for risks with no mitigation plan. */
  responses: string[];
  /** The department filter of a division register (a department register's department is its route). */
  departmentIds: string[];
  sort: string;
  page: number;
  perPage: number;
}

export const DEFAULT_FILTERS: RegisterFilters = {
  departmentId: "",
  divisionId: "",
  q: "",
  quick: [],
  status: [],
  categories: [],
  rating: [],
  month: "",
  reviewState: [],
  ownerIds: [],
  responses: [],
  departmentIds: [],
  sort: "rating_desc",
  page: 1,
  perPage: PER_PAGE,
};

export function toQuery(f: RegisterFilters) {
  const p = new URLSearchParams({ page: String(f.page), perPage: String(f.perPage), sort: f.sort });
  const live = f.status.filter((x) => x !== "archived");
  if (live.length === 1) p.set("status", live[0]!);
  if (f.departmentId) p.set("departmentId", f.departmentId);
  if (f.divisionId) p.set("divisionId", f.divisionId);
  if (f.q) p.set("q", f.q);
  const quick = f.status.includes("archived") ? [...f.quick, "archived"] : f.quick;
  if (quick.length) p.set("quick", quick.join(","));
  if (f.categories.length) p.set("categories", f.categories.join(","));
  if (f.rating.length) p.set("rating", f.rating.join(","));
  if (f.month) p.set("month", f.month);
  // Reviewed / not reviewed is always about a period: the one picked, or this month.
  if (f.reviewState.length) {
    p.set("reviewState", f.reviewState.join(","));
    p.set("reviewMonth", f.month || new Date().toISOString().slice(0, 7));
  }
  if (f.ownerIds.length) p.set("owners", f.ownerIds.join(","));
  if (f.responses.length) p.set("responses", f.responses.join(","));
  if (f.departmentIds.length) p.set("departments", f.departmentIds.join(","));
  return p.toString();
}

export const useRiskRegister = (filters: RegisterFilters) =>
  useQuery({
    queryKey: ["risk-register", filters],
    queryFn: () => api<RegisterData>(`/risks/register?${toQuery(filters)}`),
    placeholderData: keepPreviousData,
  });

export const useMitigationActions = (riskId: string, enabled: boolean) =>
  useQuery({
    queryKey: ["mitigation-actions", riskId],
    queryFn: () => api<MitigationAction[]>(`/risks/${riskId}/actions`),
    enabled,
  });

/** True when the Status column is narrowing the list: anything but the both-or-neither of active and inactive. */
export const statusFiltered = (status: RegisterFilters["status"]) =>
  status.includes("archived") || status.length === 1;
