import { NextResponse } from "next/server";
import { createSessionToken, verifySuperadminCredentials } from "@/lib/superadminAuth";

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Permintaan tidak valid." }, { status: 400 });
    }

    const email = typeof body.email === "string" ? body.email : undefined;
    const password = typeof body.password === "string" ? body.password : "";

    if (!password) {
      return NextResponse.json({ error: "Password/PIN wajib diisi." }, { status: 400 });
    }

    const check = verifySuperadminCredentials(email, password);
    if (!check.ok) {
      return NextResponse.json(
        { error: "Kredensial Superadmin salah." },
        { status: 401 }
      );
    }

    const token = createSessionToken(check.ownerEmail);
    return NextResponse.json({
      ok: true,
      token,
      ownerEmail: check.ownerEmail,
    });
  } catch {
    return NextResponse.json({ error: "Terjadi kesalahan pada server." }, { status: 500 });
  }
}
