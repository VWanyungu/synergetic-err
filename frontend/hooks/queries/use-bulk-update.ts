import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api-client";

export interface BulkResult {
  updated: number;
  unchanged: number;
  errors: { row: number; code: string; message: string }[];
  changes: { row: number; code: string; field: string; from: string; to: string }[];
  applied: boolean;
}

/** The register's current filters as the template wants them: every page of the risks on screen. */
export const useBulkTemplate = () =>
  useMutation({ mutationFn: (query: string) => api<{ file: string; filename: string; count: number }>(`/risks/bulk-update/template?${query}`) });

/** dryRun true only checks the file; false saves it. Saving refreshes everything that shows risks. */
export const useBulkUpload = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { file: string; dryRun: boolean }) => api<BulkResult>("/risks/bulk-update", { method: "POST", body: v }),
    onSuccess: (_data, v) => {
      if (v.dryRun) return;
      for (const key of ["risk-register", "risks", "risk-registers", "risk-form-options", "dashboard"]) qc.invalidateQueries({ queryKey: [key] });
    },
  });
};

/** Saves a base64 xlsx from the API as a file download. */
export function saveBase64Xlsx(base64: string, filename: string) {
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  const url = URL.createObjectURL(new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: filename });
  a.click();
  URL.revokeObjectURL(url);
}

/** A picked file as base64, the way the API takes uploads. */
export const readBase64 = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(",")[1] ?? "");
    r.onerror = () => reject(new Error("Could not read the file."));
    r.readAsDataURL(file);
  });
