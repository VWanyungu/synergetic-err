"use client";

import { useState } from "react";
import { LoaderCircle, LogOut, X } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api-client";
import { useQuery } from "@tanstack/react-query";
import { RoleChip, ScopeChip } from "@/components/admin/scope-chip";
import { TextField } from "@/components/risk-form/fields";
import { Avatar, SectionLabel } from "@/components/risk-detail/ui";
import { useDepartments } from "@/hooks/queries/use-risks";
import { useCreateUser, useRemoveSessions, useSetForcePasswordReset, useSetUserPassword, useSetUserStatus, useUpdateUser, type RoleName, type UserRow } from "@/hooks/queries/use-users";
import { fmtDate } from "@/lib/risk-detail";
import { cn } from "@/lib/utils";

const DEPARTMENT_ROLES = ["Risk Champion", "Department Lead"];

const useDivisionOptions = () => useQuery({ queryKey: ["division-options"], queryFn: () => api<{ id: string; name: string }[]>("/divisions") });
const lastSeen = (iso: string | null) => (iso ? `${fmtDate(iso)}, ${new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}` : "Never signed in");
const BUTTON = "flex h-8 cursor-pointer items-center gap-1.5 rounded-full px-3 text-[13px] font-medium transition-[background-color,transform] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50";

/** One user beside the list: details, permissions and access. With no `user` it is the form for a new one. */
export function UserPanel({ user, actorIsAdmin, isSelf, onClose }: { user: UserRow | null; actorIsAdmin: boolean; isSelf: boolean; onClose: () => void }) {
  const creating = !user;
  const departments = useDepartments();
  const divisions = useDivisionOptions();
  const create = useCreateUser();
  const update = useUpdateUser(user?.id ?? "");
  const setStatus = useSetUserStatus(user?.id ?? "");
  const removeSessions = useRemoveSessions(user?.id ?? "");
  const forceReset = useSetForcePasswordReset(user?.id ?? "");
  const setPassword = useSetUserPassword(user?.id ?? "");
  const [newPassword, setNewPassword] = useState<string | null>(null);

  const [first, setFirst] = useState(user?.first_name ?? "");
  const [last, setLast] = useState(user?.last_name ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [phone, setPhone] = useState(user?.phone_number ?? "");
  const [departmentIds, setDepartmentIds] = useState<string[]>(user?.departments.map((d) => d.id) ?? []);
  const [divisionIds, setDivisionIds] = useState<string[]>(user?.divisions.map((d) => d.id) ?? []);
  const [roles, setRoles] = useState<string[]>(user?.roles ?? []);
  const [confirming, setConfirming] = useState(false);

  // A Risk Officer cannot touch an Admin's account or hand out Admin.
  const locked = !actorIsAdmin && !!user?.roles.includes("Admin");
  const roleOptions = ["Department Lead", "Risk Champion", "Division Lead", "Risk Officer", ...(actorIsAdmin ? ["Admin"] : [])];
  const isDivisionLead = roles.includes("Division Lead");
  const departmentRole = roles.find((r) => DEPARTMENT_ROLES.includes(r));
  const needsDepartment = !!departmentRole && departmentIds.length === 0;
  const needsDivision = isDivisionLead && divisionIds.length === 0;
  const roleChanged = !creating && (roles.length !== user.roles.length || roles.some((r) => !(user.roles as string[]).includes(r)));
  const emailChanged = !creating && email.trim().toLowerCase() !== user.email.toLowerCase();
  const differs = (a: string[], b: string[]) => a.length !== b.length || a.some((x) => !b.includes(x));
  const scopeChanged = !creating && ((!!departmentRole && differs(departmentIds, user.departments.map((d) => d.id))) || (isDivisionLead && differs(divisionIds, user.divisions.map((d) => d.id))));
  const dirty = creating
    ? !!first.trim() && !!last.trim() && !!email.trim()
    : first.trim() !== user.first_name || last.trim() !== user.last_name || phone.trim() !== (user.phone_number ?? "") || emailChanged || roleChanged || scopeChanged;
  const invalid = !first.trim() || !last.trim() || !email.trim() || needsDepartment || needsDivision || (creating && roles.length === 0);

  const body = { firstName: first.trim(), lastName: last.trim(), phone: phone.trim() || null, ...(departmentRole && { departmentIds }), ...(isDivisionLead && { divisionIds }), globalRoles: roles as RoleName[] };
  const save = () =>
    creating
      ? create.mutate({ ...body, email: email.trim() }, { onSuccess: () => { toast.success("User created"); onClose(); }, onError: (e) => toast.error(e.message) })
      : update.mutate(emailChanged ? { ...body, email: email.trim() } : body, {
          onSuccess: () => {
            toast.success(roleChanged || scopeChanged || emailChanged ? "Saved. They will be signed out to apply the change." : "Details saved");
            onClose();
          },
          onError: (e) => toast.error(e.message),
        });

  const deactivated = user?.status === "deactivated";
  const toggleStatus = () =>
    setStatus.mutate(deactivated ? "active" : "deactivated", {
      onSuccess: () => toast.success(deactivated ? "Account reactivated" : "Account deactivated and signed out"),
      onError: (e) => toast.error(e.message),
    });
  const mustReset = !!user?.must_reset_password;
  const toggleForceReset = () =>
    forceReset.mutate(!mustReset, {
      onSuccess: () => toast.success(mustReset ? "Password reset no longer required" : "They must set a new password at next sign-in"),
      onError: (e) => toast.error(e.message),
    });
  const savePassword = () =>
    setPassword.mutate(newPassword ?? "", {
      onSuccess: () => {
        toast.success("Password changed. They must set a new one at next sign-in");
        setNewPassword(null);
      },
      onError: (e) => toast.error(e.message),
    });
  const signOut = () =>
    removeSessions.mutate(undefined, {
      onSuccess: () => {
        toast.success("Signed out everywhere");
        setConfirming(false);
      },
      onError: (e) => toast.error(e.message),
    });
  const busy = create.isPending || update.isPending;

  return (
    <aside aria-label={creating ? "New user" : "User details"} className="animate-fade-up flex min-w-0 flex-col self-start">
      <header className="flex items-center justify-between gap-3 border-b border-line px-1 py-4 lg:px-6">
        {creating ? (
          <h2 className="text-[16px] font-semibold leading-[1.4] tracking-[-0.16px]">New user</h2>
        ) : (
          <div className="flex min-w-0 items-center gap-3">
            <Avatar name={`${user.first_name} ${user.last_name}`.trim()} />
            <div className="flex min-w-0 flex-col">
              <span className="truncate text-[16px] font-semibold leading-[1.3]">{user.first_name} {user.last_name}</span>
              <span className="truncate text-[13px] leading-normal text-ink-muted">{user.email}</span>
            </div>
          </div>
        )}
        <button type="button" aria-label="Close" onClick={onClose} className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-ink-muted hover:bg-field hover:text-ink">
          <X className="size-[18px]" />
        </button>
      </header>

      <div className="flex flex-col gap-6 px-1 py-5 lg:px-6">
        {locked && <p className="rounded-lg bg-subtle px-3 py-2 text-[13px] leading-normal text-ink-muted">This is an Admin account. Only an Admin can change it.</p>}

        <section className="flex flex-col gap-3" aria-label="Details">
          <SectionLabel>Details</SectionLabel>
          <div className="grid gap-3 sm:grid-cols-2">
            <TextField label="First name" value={first} onChange={(e) => setFirst(e.target.value)} disabled={locked} />
            <TextField label="Last name" value={last} onChange={(e) => setLast(e.target.value)} disabled={locked} />
          </div>
          <TextField label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} disabled={locked || (!creating && !actorIsAdmin)} placeholder="name@organisation.co.ke" />
          <TextField label="Phone" value={phone} onChange={(e) => setPhone(e.target.value)} disabled={locked} placeholder="Optional" />
          {!creating && <p className="text-[13px] leading-normal text-ink-muted">Member since {fmtDate(user.created_at)}. Last sign-in: {lastSeen(user.last_login)}.</p>}
        </section>

        <section className="flex flex-col gap-3" aria-label="Permissions">
          <SectionLabel>Permissions</SectionLabel>
          <div className={cn("flex flex-col gap-2", locked && "pointer-events-none opacity-60")}>
            <span className="text-[13px] font-medium leading-normal text-ink-muted">Roles</span>
            <div className="flex flex-wrap gap-2">
              {roleOptions.map((r) => {
                const on = roles.includes(r);
                const toggleRole = () => setRoles((cur) => (cur.includes(r) ? cur.filter((x) => x !== r) : [...cur, r]));
                const department = DEPARTMENT_ROLES.includes(r);
                if (!department && r !== "Division Lead") return <RoleChip key={r} name={r} on={on} onClick={toggleRole} />;
                const [ids, setIds] = department ? [departmentIds, setDepartmentIds] : [divisionIds, setDivisionIds];
                return (
                  <ScopeChip
                    key={r}
                    name={r}
                    noun={department ? "Departments" : "Divisions"}
                    options={(department ? departments.data : divisions.data) ?? []}
                    selected={ids}
                    on={on}
                    onToggleRole={toggleRole}
                    onToggleScope={(id) => {
                      setIds((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
                      setRoles((cur) => (cur.includes(r) ? cur : [...cur, r]));
                    }}
                    onRemove={() => setRoles((cur) => cur.filter((x) => x !== r))}
                  />
                );
              })}
            </div>
          </div>
          {creating && roles.length === 0 && <p className="text-[13px] leading-normal text-ink-muted">Choose at least one role. A user without a role cannot see anything.</p>}
          {needsDepartment && <p className="text-[13px] leading-normal text-danger-fg">A {departmentRole} needs at least one department. Choose from the role chip above.</p>}
          {needsDivision && <p className="text-[13px] leading-normal text-danger-fg">A Division Lead needs at least one division. Choose from the role chip above.</p>}
        </section>

        {creating ? (
          <p className="rounded-lg bg-subtle px-3 py-2 text-[13px] leading-normal text-ink-muted">Default password is ChangeMe123! They will be asked to choose a new one at first sign-in.</p>
        ) : (
          <section className="flex flex-col gap-3" aria-label="Access">
            <SectionLabel>Access</SectionLabel>
            <div className="flex gap-2 flex-wrap">
              {confirming ? (
                <div className="flex gap-2">
                  <button type="button" disabled={removeSessions.isPending || locked} onClick={signOut} className="btn-primary btn-auto !py-1.5 !text-[14px]">
                    {removeSessions.isPending && <LoaderCircle className="size-3.5 animate-spin" />}
                    Sign out
                  </button>
                  <button type="button" onClick={() => setConfirming(false)} className="btn-secondary btn-auto !py-1.5 !text-[14px]">Cancel</button>
                </div>
              ) : (
                <button type="button" disabled={locked} onClick={() => setConfirming(true)} className={cn(BUTTON, "bg-field hover:bg-line")}>
                  <LogOut className="size-3.5" aria-hidden />
                  Remove sessions
                </button>
              )}

              <button type="button" disabled={locked || isSelf || forceReset.isPending} onClick={toggleForceReset} title={isSelf ? "Change your own password from your profile" : mustReset ? "Click to stop requiring a reset" : "Signs them out and asks for a new password at next sign-in"} className={cn(BUTTON, mustReset ? "bg-warning-bg text-warning-fg hover:opacity-80" : "bg-field hover:bg-line")}>
                {forceReset.isPending && <LoaderCircle className="size-3.5 animate-spin" />}
                {mustReset ? "Reset required" : "Force password reset"}
              </button>

              {actorIsAdmin && !isSelf &&
                (newPassword === null ? (
                  <button type="button" disabled={locked} onClick={() => setNewPassword("")} className={cn(BUTTON, "bg-field hover:bg-line")}>Change password</button>
                ) : (
                  <div className="flex gap-2">
                    <input type="text" autoComplete="off" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="New password (8+ characters)" className="h-8 rounded-full bg-field px-3 text-[13px]" />
                    <button type="button" disabled={newPassword.length < 8 || setPassword.isPending} onClick={savePassword} className="btn-primary btn-auto !py-1.5 !text-[14px]">
                      {setPassword.isPending && <LoaderCircle className="size-3.5 animate-spin" />}
                      Save
                    </button>
                    <button type="button" onClick={() => setNewPassword(null)} className="btn-secondary btn-auto !py-1.5 !text-[14px]">Cancel</button>
                  </div>
                ))}

              <button type="button" disabled={locked || isSelf || setStatus.isPending} onClick={toggleStatus} title={isSelf ? "You cannot deactivate your own account" : undefined} className={cn(BUTTON, deactivated ? "bg-success-bg text-success-fg hover:opacity-80" : "bg-danger-bg text-danger-fg hover:opacity-80")}>
                  {setStatus.isPending && <LoaderCircle className="size-3.5 animate-spin" />}
                  {deactivated ? "Reactivate" : "Deactivate"}
                </button>
            </div>
            
            {/* <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line px-4 py-3">
              <div className="flex flex-col">
                <span className="text-[14px] font-medium leading-[1.4]">Sessions</span>
                <span className="text-[13px] leading-normal text-ink-muted">Signs them out of every device. They can sign back in.</span>
              </div>
              {confirming ? (
                <div className="flex gap-2">
                  <button type="button" disabled={removeSessions.isPending || locked} onClick={signOut} className="btn-primary btn-auto !py-1.5 !text-[14px]">
                    {removeSessions.isPending && <LoaderCircle className="size-3.5 animate-spin" />}
                    Sign out
                  </button>
                  <button type="button" onClick={() => setConfirming(false)} className="btn-secondary btn-auto !py-1.5 !text-[14px]">Cancel</button>
                </div>
              ) : (
                <button type="button" disabled={locked} onClick={() => setConfirming(true)} className={cn(BUTTON, "bg-field hover:bg-line")}>
                  <LogOut className="size-3.5" aria-hidden />
                  Remove sessions
                </button>
              )}
            </div> */}
            {/* <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line px-4 py-3">
              <div className="flex flex-col">
                <span className="text-[14px] font-medium leading-[1.4]">{deactivated ? "Account is deactivated" : "Account is active"}</span>
                <span className="text-[13px] leading-normal text-ink-muted">{deactivated ? "They cannot sign in until you reactivate it." : "Deactivating also signs them out. Their records stay."}</span>
              </div>
              <button type="button" disabled={locked || isSelf || setStatus.isPending} onClick={toggleStatus} title={isSelf ? "You cannot deactivate your own account" : undefined} className={cn(BUTTON, deactivated ? "bg-success-bg text-success-fg hover:opacity-80" : "bg-danger-bg text-danger-fg hover:opacity-80")}>
                {setStatus.isPending && <LoaderCircle className="size-3.5 animate-spin" />}
                {deactivated ? "Reactivate" : "Deactivate"}
              </button>
            </div> */}
          </section>
        )}
      </div>

      <footer className="flex justify-end gap-3 px-1 py-4 lg:px-6">
        <button type="button" onClick={onClose} className="btn-secondary btn-auto">{creating ? "Cancel" : "Close"}</button>
        <button type="button" disabled={locked || !dirty || invalid || busy} onClick={save} className="btn-primary btn-auto">
          {busy && <LoaderCircle className="size-4 animate-spin" />}
          {creating ? "Create user" : "Save changes"}
        </button>
      </footer>
    </aside>
  );
}
