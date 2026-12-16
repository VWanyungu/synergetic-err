import { useSyncExternalStore } from "react";
import { useMe } from "@/hooks/queries/use-me";
import { isDivisionLead } from "@/lib/roles";
import { DEFAULT_FILTERS, type RegisterFilters } from "@/hooks/queries/use-risk-register";

const KEY = "register:last";
/** The query a link adds to ask the register page to reopen with the filters it last had. */
export const RESTORE = "restore=1";

type Saved = { path: string; filters: RegisterFilters };

/** Remembers the register being viewed (which one, and its filters) for the tab's lifetime. UI state only: no user data or tokens. */
export const saveRegister = (path: string, filters: RegisterFilters) => sessionStorage.setItem(KEY, JSON.stringify({ path, filters } satisfies Saved));

export function readSavedRegister(path: string): RegisterFilters | null {
  try {
    const s: Saved | null = JSON.parse(sessionStorage.getItem(KEY) ?? "null");
    // Defaults first: a register saved before a filter existed lacks its field.
    return s?.path === path ? { ...DEFAULT_FILTERS, ...s.filters } : null;
  } catch {
    return null;
  }
}

function savedPath() {
  try {
    return (JSON.parse(sessionStorage.getItem(KEY) ?? "null") as Saved | null)?.path ?? null;
  } catch {
    return null;
  }
}

/**
 * Where "Risk Register" leads from a risk's pages: the register the user was last viewing, with its filters.
 * With none remembered (a direct link), a department user's own register, or the enterprise register for roles that see them all.
 */
export function useRegisterHref() {
  const me = useMe().data;
  // sessionStorage is not there on the server, so the server snapshot is "nothing remembered".
  const saved = useSyncExternalStore(() => () => {}, savedPath, () => null);
  if (saved) return `${saved}?${RESTORE}`;
  if (me && isDivisionLead(me.roles.map((r) => r.role))) return "/risks";
  return `/risks/register/${me?.departmentId || "all"}`;
}
