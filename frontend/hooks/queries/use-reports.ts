import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api-client";

export interface ReportMonth {
  /** YYYY-MM */
  month: string;
  /** Risks that existed, not archived, by the end of that month. */
  total: number;
}

export interface ReportMonths {
  months: ReportMonth[];
  scoped: boolean;
  departmentId: string;
  departments: { id: string; name: string }[];
}

export const useReportMonths = (departmentId: string) => {
  const params = new URLSearchParams({ departmentId });
  return useQuery({
    queryKey: ["report-months", departmentId],
    queryFn: () => api<ReportMonths>(`/dashboard/months?${params}`),
  });
};
