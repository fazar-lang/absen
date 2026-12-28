import { NextResponse } from "next/server";
import { requireSuperadminRequest } from "@/lib/superadminAuth";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";

const ALLOWED_IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);
const ALLOWED_EXT_MAP: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
};
const MAX_LOGO_BYTES = 2 * 1024 * 1024; // 2 MB

export async function GET(request: Request) {
  const session = requireSuperadminRequest(request);
  if (!session) {
    return NextResponse.json({ error: "Akses Superadmin diperlukan." }, { status: 401 });
  }

  if (!isSupabaseConfigured) {
    return NextResponse.json({
      configured: false,
      schools: [],
      message:
        "Supabase belum terhubung. Tambahkan NEXT_PUBLIC_SUPABASE_URL dan NEXT_PUBLIC_SUPABASE_ANON_KEY di pengaturan environment.",
    });
  }

  const { data, error } = await supabase
    .from("schools")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ configured: true, schools: [], error: error.message }, { status: 500 });
  }

  return NextResponse.json({ configured: true, schools: data ?? [] });
}

export async function POST(request: Request) {
  const session = requireSuperadminRequest(request);
  if (!session) {
    return NextResponse.json({ error: "Akses Superadmin diperlukan." }, { status: 401 });
  }

  if (!isSupabaseConfigured) {
    return NextResponse.json(
      {
        error:
          "Supabase belum terhubung. Tambahkan NEXT_PUBLIC_SUPABASE_URL dan NEXT_PUBLIC_SUPABASE_ANON_KEY terlebih dahulu untuk menerbitkan sekolah.",
      },
      { status: 503 }
    );
  }

  try {
    const formData = await request.formData();
    const rawCode = String(formData.get("school_code") || "");
    const rawName = String(formData.get("school_name") || "");
    const rawCheckIn = String(formData.get("check_in_limit") || "07:00").trim();
    const rawAdminPin = String(formData.get("admin_pin") || "123456").trim();
    const rawDuration = String(formData.get("duration_days") || "365");
    const logoEntry = formData.get("logo");

    const cleanCode = rawCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
    const cleanName = rawName.trim().toUpperCase();

    if (!cleanCode || cleanCode.length > 24) {
      return NextResponse.json(
        { error: "Kode Token Sekolah wajib diisi (maks 24 huruf/angka)." },
        { status: 400 }
      );
    }
    if (!cleanName || cleanName.length > 120) {
      return NextResponse.json(
        { error: "Nama Resmi Sekolah wajib diisi." },
        { status: 400 }
      );
    }
    if (!/^\d{2}:\d{2}$/.test(rawCheckIn)) {
      return NextResponse.json(
        { error: "Format batas jam masuk harus HH:MM." },
        { status: 400 }
      );
    }

    const durationDays = Number.parseInt(rawDuration, 10);
    if (!Number.isFinite(durationDays) || durationDays < 1 || durationDays > 3650) {
      return NextResponse.json(
        { error: "Durasi masa aktif lisensi tidak valid." },
        { status: 400 }
      );
    }

    let uploadedLogoUrl: string | null = null;
    if (logoEntry instanceof File && logoEntry.size > 0) {
      if (!ALLOWED_IMAGE_TYPES.has(logoEntry.type)) {
        return NextResponse.json(
          { error: "Format logo harus PNG, JPG, atau WEBP." },
          { status: 400 }
        );
      }
      if (logoEntry.size > MAX_LOGO_BYTES) {
        return NextResponse.json(
          { error: "Ukuran logo maksimal 2 MB." },
          { status: 400 }
        );
      }
      const ext = ALLOWED_EXT_MAP[logoEntry.type] || "png";
      const fileName = `${cleanCode}-${Date.now()}.${ext}`;
      const buffer = Buffer.from(await logoEntry.arrayBuffer());
      const { error: uploadError } = await supabase.storage
        .from("school-logos")
        .upload(fileName, buffer, { upsert: true, contentType: logoEntry.type });
      if (uploadError) {
        return NextResponse.json(
          { error: "Gagal upload logo: " + uploadError.message },
          { status: 500 }
        );
      }
      const { data: publicUrlData } = supabase.storage
        .from("school-logos")
        .getPublicUrl(fileName);
      uploadedLogoUrl = publicUrlData.publicUrl;
    }

    const validDate = new Date();
    validDate.setDate(validDate.getDate() + durationDays);
    const validUntilStr = validDate.toISOString().split("T")[0];

    const { error: insertError } = await supabase.from("schools").insert([
      {
        school_code: cleanCode,
        school_name: cleanName,
        logo_url: uploadedLogoUrl,
        check_in_limit: `${rawCheckIn}:00`,
        valid_until: validUntilStr,
        is_active: true,
        admin_pin: rawAdminPin || "123456",
        allow_card_print: false,
        allow_scanner_mode: false,
      },
    ]);

    if (insertError) {
      return NextResponse.json({ error: insertError.message }, { status: 400 });
    }

    return NextResponse.json(
      { ok: true, message: `Sekolah ${cleanName} (${cleanCode}) berhasil diterbitkan!` },
      { status: 201 }
    );
  } catch {
    return NextResponse.json({ error: "Terjadi kesalahan pada server." }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const session = requireSuperadminRequest(request);
  if (!session) {
    return NextResponse.json({ error: "Akses Superadmin diperlukan." }, { status: 401 });
  }

  if (!isSupabaseConfigured) {
    return NextResponse.json(
      { error: "Supabase belum terhubung. Tambahkan kredensial Supabase terlebih dahulu." },
      { status: 503 }
    );
  }

  try {
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Permintaan tidak valid." }, { status: 400 });
    }

    const id = typeof body.id === "string" ? body.id.trim() : "";
    const action = typeof body.action === "string" ? body.action : "";

    if (!id) {
      return NextResponse.json({ error: "ID sekolah wajib diisi." }, { status: 400 });
    }

    if (action === "toggle_status") {
      const nextActive = Boolean(body.is_active);
      const { error } = await supabase
        .from("schools")
        .update({ is_active: nextActive })
        .eq("id", id);
      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
      return NextResponse.json({ ok: true, is_active: nextActive });
    }

    if (action === "toggle_feature") {
      const field = body.field;
      if (field !== "allow_card_print" && field !== "allow_scanner_mode") {
        return NextResponse.json({ error: "Field fitur tidak valid." }, { status: 400 });
      }
      const nextVal = Boolean(body.value);
      const { error } = await supabase
        .from("schools")
        .update({ [field]: nextVal })
        .eq("id", id);
      if (error) {
        return NextResponse.json(
          {
            error:
              "Gagal menyimpan pengaturan fitur ke database: " +
              error.message +
              " Pastikan kolom allow_card_print dan allow_scanner_mode sudah ditambahkan di tabel schools Supabase.",
          },
          { status: 400 }
        );
      }
      return NextResponse.json({ ok: true, field, value: nextVal });
    }

    if (action === "reset_pins") {
      const { error } = await supabase
        .from("schools")
        .update({ admin_pin: "123456", teacher_pin: "234567", scanner_pin: "345678" })
        .eq("id", id);
      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: "Aksi tidak dikenali." }, { status: 400 });
  } catch {
    return NextResponse.json({ error: "Terjadi kesalahan pada server." }, { status: 500 });
  }
}
