import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api-client";

export interface Me {
  firstName: string;
  lastName: string;
  email: string;
  mustResetPassword: boolean;
  createdAt: string;
  avatarUrl: string | null;
  bannerUrl: string | null;
  departmentId: string | null;
  department: string | null;
  divisionId: string | null;
  /** Departments and divisions the user's role grants are scoped to. */
  departmentIds: string[];
  divisionIds: string[];
  /** One entry per grant: a role held for two departments appears twice. */
  roles: { role: string; since: string; grantedBy: string | null; departmentId: string | null; department: string | null; divisionId: string | null; division: string | null }[];
}

export const useMe = () => useQuery({ queryKey: ["me"], queryFn: () => api<Me>("/me") });

/** Profile pictures by full name, for the people who have one. */
export const useAvatars = () => useQuery({ queryKey: ["avatars"], queryFn: () => api<Record<string, string>>("/avatars"), staleTime: 5 * 60_000 });

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export const useUploadProfileImage = (kind: "avatar" | "banner") => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (file: File) =>
      new Promise<{ url: string }>((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error("Could not read the file."));
        reader.onload = () => api<{ url: string }>(`/me/${kind}`, { method: "PUT", body: { name: file.name, mimeType: file.type, data: reader.result } }).then(resolve, reject);
        reader.readAsDataURL(file);
      }),
    onSuccess: () => Promise.all([qc.invalidateQueries({ queryKey: ["me"] }), qc.invalidateQueries({ queryKey: ["avatars"] })]),
  });
};

export const useRemoveProfileImage = (kind: "avatar" | "banner") => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api(`/me/${kind}`, { method: "DELETE" }),
    onSuccess: () => Promise.all([qc.invalidateQueries({ queryKey: ["me"] }), qc.invalidateQueries({ queryKey: ["avatars"] })]),
  });
};
