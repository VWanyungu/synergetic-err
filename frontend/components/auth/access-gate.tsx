"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { AuthShell } from "@/components/auth/auth-ui";
import { useAuth } from "@/contexts/auth-context";
import { useMe } from "@/hooks/queries/use-me";

/** Holds back a user who must set a new password (sent to that page) or who has no role yet (told to contact an admin). */
export function AccessGate({ children }: { children: React.ReactNode }) {
  const me = useMe().data;
  const { logout } = useAuth();
  const router = useRouter();
  const mustReset = me?.mustResetPassword;

  useEffect(() => {
    if (mustReset) router.replace("/change-password");
  }, [mustReset, router]);

  if (mustReset) return null;
  if (me && me.roles.length === 0) {
    return (
      <AuthShell title="No access yet" subtitle="No role has been assigned to your account. Ask an administrator to give you one.">
        <button type="button" onClick={() => logout().then(() => router.replace("/login"))} className="btn-primary">
          Log out
        </button>
      </AuthShell>
    );
  }
  return <>{children}</>;
}
