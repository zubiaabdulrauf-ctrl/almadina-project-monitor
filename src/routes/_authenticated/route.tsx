import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { queryOptions, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { getCurrentUserContext } from "@/server/auth-context.functions";
import { AppShell } from "@/components/AppShell";
import { PendingAccessView } from "@/components/PendingAccessView";

export const userContextQueryOptions = queryOptions({
  queryKey: ["current-user-context"],
  queryFn: () => getCurrentUserContext(),
  staleTime: 30_000,
});

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) {
      throw redirect({ to: "/" });
    }
  },
  loader: ({ context }) => context.queryClient.ensureQueryData(userContextQueryOptions),
  component: AuthenticatedLayout,
});

function AuthenticatedLayout() {
  const { data: userCtx } = useSuspenseQuery(userContextQueryOptions);
  const queryClient = useQueryClient();

  if (!userCtx.isActive || !userCtx.role) {
    return (
      <PendingAccessView
        userCtx={userCtx}
        onActivated={() => {
          void queryClient.invalidateQueries({ queryKey: ["current-user-context"] });
        }}
      />
    );
  }

  return (
    <AppShell userCtx={userCtx}>
      <Outlet />
    </AppShell>
  );
}