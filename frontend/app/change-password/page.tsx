"use client";

import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ProtectedRoute } from "@/components/auth/protected-route";
import { Alert, AuthField, AuthShell, Spinner } from "@/components/auth/auth-ui";
import { useAuth } from "@/contexts/auth-context";
import { api } from "@/lib/api-client";

const schema = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password."),
    newPassword: z.string().min(8, "Use at least 8 characters."),
    confirm: z.string(),
  })
  .refine((v) => v.newPassword === v.confirm, { path: ["confirm"], message: "Passwords do not match." });
type Values = z.infer<typeof schema>;

function ChangePasswordForm() {
  const router = useRouter();
  const qc = useQueryClient();
  const { logout } = useAuth();
  const { register, handleSubmit, formState } = useForm<Values>({ resolver: zodResolver(schema) });

  const change = useMutation({
    mutationFn: ({ currentPassword, newPassword }: Values) => api("/me/password", { method: "POST", body: { currentPassword, newPassword } }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["me"] });
      toast.success("Password updated");
      router.replace("/");
    },
  });

  return (
    <AuthShell title="Choose a new password" subtitle="Your administrator needs you to set your own password before you continue.">
      <form onSubmit={handleSubmit((v) => change.mutate(v))} noValidate className="flex flex-col gap-5">
        {change.error && <Alert variant="error" title={change.error.message} />}
        <AuthField label="Current password" type="password" autoComplete="current-password" placeholder="The password you signed in with" error={formState.errors.currentPassword?.message} {...register("currentPassword")} />
        <AuthField label="New password" type="password" autoComplete="new-password" placeholder="Enter a new password" helper="Use at least 8 characters." error={formState.errors.newPassword?.message} {...register("newPassword")} />
        <AuthField label="Confirm new password" type="password" autoComplete="new-password" placeholder="Re-enter the new password" error={formState.errors.confirm?.message} {...register("confirm")} />
        <button type="submit" className="btn-primary" disabled={change.isPending}>
          {change.isPending ? <Spinner /> : "Update password"}
        </button>
      </form>
      <button type="button" onClick={() => logout().then(() => router.replace("/login"))} className="text-center text-[14px] font-medium text-brand hover:underline">
        Log out
      </button>
    </AuthShell>
  );
}

export default function ChangePasswordPage() {
  return (
    <ProtectedRoute>
      <ChangePasswordForm />
    </ProtectedRoute>
  );
}
