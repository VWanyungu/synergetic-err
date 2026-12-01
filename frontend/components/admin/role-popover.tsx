"use client";

import type { ReactNode } from "react";
import { EASE, HoverPopover, usePopover } from "@/components/ui/hover-popover";
import type { UserRow } from "@/hooks/queries/use-users";
import { DEPARTMENT_ROLES } from "@/lib/roles";
import { cn } from "@/lib/utils";

interface Row {
  role: string;
  scope: string[];
  empty: string;
}

/** Each role the user holds, with where it applies: departments for department roles, divisions for a Division Lead, everything otherwise. */
function rowsFor(u: UserRow): Row[] {
  return u.roles.map((role) => {
    if (DEPARTMENT_ROLES.includes(role)) return { role, scope: u.departments.map((d) => d.name), empty: "No department" };
    if (role === "Division Lead") return { role, scope: u.divisions.map((d) => d.name), empty: "No division" };
    return { role, scope: ["All departments"], empty: "" };
  });
}

/** Worth a popover only when the badge hides something: several roles, or a role scoped to departments or divisions. */
export const hasRoleDetail = (u: UserRow) => u.roles.length > 1 || u.departments.length > 0 || u.divisions.length > 0;

function RoleList({ rows }: { rows: Row[] }) {
  const { shown } = usePopover();
  return (
    <ul className="flex flex-col">
      {rows.map(({ role, scope, empty }, i) => (
        <li
          key={role}
          style={{ transitionDelay: shown ? `${60 + i * 40}ms` : "0ms" }}
          className={cn("flex items-start rounded-t-sm px-3 py-2.5 transition-[opacity,transform] duration-500 motion-reduce:transition-none", EASE, shown ? "translate-y-0 opacity-100" : "translate-y-1.5 opacity-0")}
        >
          <span className="flex min-w-0 flex-1 flex-col gap-1.5">
            <span className="text-[14px] font-medium leading-[1.2]">{role}</span>
            {scope.length ? (
              <span className="flex flex-wrap gap-1.5">
                {scope.map((s) => (
                  <span key={s} className="rounded-md bg-field px-2 py-0.5 text-[12px] leading-normal text-ink-muted">{s}</span>
                ))}
              </span>
            ) : (
              <span className="text-[12px] leading-normal text-placeholder">{empty}</span>
            )}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Wraps a user's role badges: hover or tap lists every role and where it applies. */
export function RolePopover({ user, children, className }: { user: UserRow; children: ReactNode; className?: string }) {
  return (
    <HoverPopover standalone className={className} label={`${user.first_name} ${user.last_name} roles`} panel={<RoleList rows={rowsFor(user)} />}>
      {children}
    </HoverPopover>
  );
}
