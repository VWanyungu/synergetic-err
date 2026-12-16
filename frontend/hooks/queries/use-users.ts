import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api-client";

export type RoleName = "Admin" | "Risk Officer" | "Risk Champion" | "Department Lead" | "Division Lead";

export interface UserRow {
  id: string;
  first_name: string;
  last_name: string;
  email: string;
  phone_number: string | null;
  status: "active" | "deactivated";
  must_reset_password: boolean;
  is_verified: boolean;
  last_login: string | null;
  created_at: string;
  /** Deprecated: the most privileged role. Use `roles`. */
  global_role: RoleName | null;
  roles: RoleName[];
  /** Departments and divisions the role grants are scoped to. */
  departments: { id: string; name: string }[];
  divisions: { id: string; name: string }[];
  department_id: string | null;
  department: string | null;
  division_id: string | null;
  division: string | null;
}

export interface UserFilters {
  page: number;
  perPage: number;
  search: string;
  role: string;
  status: string;
}

export const USERS_PER_PAGE = 10;

interface UserList {
  response: { users: UserRow[]; pagination: { page: number; limit: number; total: number; pages: number }; activeCount: number };
}

export const useUsers = (f: UserFilters) => {
  const p = new URLSearchParams({ type: "multiple", page: String(f.page), limit: String(f.perPage) });
  if (f.search) p.set("search", f.search);
  if (f.role) p.set("globalRole", f.role);
  if (f.status) p.set("status", f.status);
  return useQuery({ queryKey: ["users", p.toString()], queryFn: () => api<UserList>(`/users?${p}`), placeholderData: keepPreviousData });
};

export interface UserUpdate {
  email?: string;
  firstName?: string;
  lastName?: string;
  phone?: string | null;
  globalRoles?: RoleName[];
  departmentIds?: string[];
  divisionIds?: string[];
}

export interface NewUser extends UserUpdate {
  firstName: string;
  lastName: string;
  email: string;
}

/** Every write on a user refetches the list, so the table and the open dialog agree. */
function useUserWrite<V>(send: (v: V) => Promise<unknown>) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: send, onSuccess: () => qc.invalidateQueries({ queryKey: ["users"] }) });
}

export const useUpdateUser = (id: string) => useUserWrite((body: UserUpdate) => api(`/users/${id}`, { method: "PUT", body }));
export const useSetUserStatus = (id: string) => useUserWrite((status: "active" | "deactivated") => api(`/users/${id}/status`, { method: "PATCH", body: { status } }));
export const useSetForcePasswordReset = (id: string) => useUserWrite((value: boolean) => api(`/users/${id}/force-password-reset`, { method: "PATCH", body: { value } }));
export const useSetUserPassword = (id: string) => useUserWrite((password: string) => api(`/users/${id}/password`, { method: "PUT", body: { password } }));
export const useRemoveSessions = (id: string) => useUserWrite(() => api(`/users/${id}/invalidate-sessions`, { method: "POST", body: {} }));
export const useCreateUser = () => useUserWrite((body: NewUser) => api("/users", { method: "POST", body }));
