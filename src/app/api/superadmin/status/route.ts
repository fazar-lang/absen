import { NextResponse } from "next/server";
import { getSuperadminStatus, requireSuperadminRequest } from "@/lib/superadminAuth";
import { isSupabaseConfigured } from "@/lib/supabase";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const status = getSuperadminStatus();
  const session = requireSuperadminRequest(request);

  return NextResponse.json({
    ...status,
    authenticated: Boolean(session),
    sessionEmail: session?.email ?? status.ownerEmail,
    supabaseConfigured: isSupabaseConfigured,
  });
}
