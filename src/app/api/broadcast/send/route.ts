import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";

export async function POST(req: Request) {
  try {
    const { phone, message, school_code } = await req.json();
    if (!phone || !message) return NextResponse.json({ success: false, message: "Data kosong" }, { status: 400 });
    const code = (school_code || "KNF").trim().toUpperCase();
    const { data: sch } = await supabase.from("schools").select("fonnte_token, is_active, valid_until").eq("school_code", code).maybeSingle();
    const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
    if (!sch || !sch.is_active || (sch.valid_until && sch.valid_until < today)) return NextResponse.json({ success: false, message: "Lisensi sekolah tidak aktif" }, { status: 403 });
    const token = sch?.fonnte_token?.trim() || process.env.WA_GATEWAY_TOKEN?.trim();
    if (!token) return NextResponse.json({ success: false, message: "Token WA Fonnte sekolah belum diatur" }, { status: 400 });
    const c = String(phone).replace(/\D/g, "");
    const target = c.startsWith("0") ? "62" + c.slice(1) : c.startsWith("8") ? "62" + c : c;
    const res = await fetch("https://fonnte.com", { method: "POST", headers: { "Content-Type": "application/json", Authorization: token }, body: JSON.stringify({ target, message: String(message).trim() }) });
    const out = await res.json().catch(() => ({}));
    if (!res.ok || out.status === false) return NextResponse.json({ success: false, message: out.reason || "Gagal kirim" }, { status: 502 });
    return NextResponse.json({ success: true, message: "Terkirim via Fonnte" });
  } catch { return NextResponse.json({ success: false, message: "Kesalahan server" }, { status: 500 }); }
}
