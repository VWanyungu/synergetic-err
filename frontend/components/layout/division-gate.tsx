"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useMe } from "@/hooks/queries/use-me";
import { divisionHome, isDivisionLead } from "@/lib/roles";

/** A Division Lead can open their divisions' registers, the risks in it, their profile and notifications; anything else goes back to their register. */
export function DivisionGate({ children }: { children: React.ReactNode }) {
  const me = useMe().data;
  const pathname = usePathname();
  const router = useRouter();
  const lead = !!me && isDivisionLead(me.roles.map((r) => r.role));
  const ids = me?.divisionIds ?? [];
  const home = ids.length ? divisionHome(ids).href : "/profile";
  const mine = ids.some((id) => pathname === `/risks/division/${id}`);
  const allowed = mine || pathname === "/risks" || /^\/risks\/[0-9a-f-]{36}$/i.test(pathname) || pathname.startsWith("/profile") || pathname.startsWith("/notifications");

  useEffect(() => {
    if (lead && !allowed) router.replace(home);
  }, [lead, allowed, home, router]);

  return lead && !allowed ? null : <>{children}</>;
}
