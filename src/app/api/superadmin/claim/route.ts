import { NextResponse } from "next/server";
import { claimSuperadmin, createSessionToken } from "@/lib/superadminAuth";

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Permintaan tidak valid." }, { status: 400 });
    }

    const email = typeof body.email === "string" ? body.email : "";
    const password = typeof body.password === "string" ? body.password : "";
    const confirmPassword =
      typeof body.confirmPassword === "string" ? body.confirmPassword : "";

    if (password !== confirmPassword) {
      return NextResponse.json(
        { error: "Konfirmasi password tidak cocok." },
        { status: 400 }
      );
    }

    const result = claimSuperadmin(email, password);
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    const token = createSessionToken(result.ownerEmail ?? null);
    return NextResponse.json(
      {
        ok: true,
        token,
        ownerEmail: result.ownerEmail ?? null,
      },
      { status: 201 }
    );
  } catch {
    return NextResponse.json({ error: "Terjadi kesalahan pada server." }, { status: 500 });
  }
}
