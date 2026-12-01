/** Roles that work inside one department. A Department Lead has a Risk Champion's permissions. */
export const DEPARTMENT_ROLES = ["Risk Champion", "Department Lead"];

/** Where a Division Lead's "My division" link goes: straight to the register when they have one division, else the list of theirs. */
export const divisionHome = (divisionIds: string[]) =>
  divisionIds.length === 1 ? { href: `/risks/division/${divisionIds[0]}`, label: "My division" } : { href: "/risks?kind=division", label: "My divisions" };

/** Which divisions the division register lists for these roles. Mirrors the backend's divisionListScope. */
export const divisionAccess = (roles: string[]): "all" | "own" | "none" =>
  roles.includes("Admin") || roles.includes("Risk Officer") ? "all" : roles.includes("Division Lead") ? "own" : roles.some((r) => DEPARTMENT_ROLES.includes(r)) ? "none" : "all";

/** A Division Lead is read-only and limited to their division's register, unless they also hold a wider role. */
export const isDivisionLead = (roles: string[]) => roles.includes("Division Lead") && !roles.some((r) => r === "Admin" || r === "Risk Officer" || DEPARTMENT_ROLES.includes(r));
