import { getSuperadminStatus } from "@/lib/superadminAuth";
import { isSupabaseConfigured } from "@/lib/supabase";
import { SuperAdminClient } from "./SuperAdminClient";

export const dynamic = "force-dynamic";

export default function SuperAdminPage() {
  const status = getSuperadminStatus();
  return (
    <SuperAdminClient
      initialStatus={{
        configuredViaEnv: status.configuredViaEnv,
        claimed: status.claimed,
        ownerEmail: status.ownerEmail,
        requiresSetup: status.requiresSetup,
        supabaseConfigured: isSupabaseConfigured,
      }}
    />
  );
}