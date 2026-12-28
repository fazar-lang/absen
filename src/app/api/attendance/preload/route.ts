import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const schoolCode = (searchParams.get("sekolah") || "KNF").trim().toUpperCase();
    const today = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Jakarta",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());

    const [{ data: school }, { data: students }] = await Promise.all([
      supabase.from("schools").select("school_code, is_active, valid_until, check_in_limit, check_out_start, enable_checkout").eq("school_code", schoolCode).maybeSingle(),
      supabase.from("students").select("id, nis, full_name, photo_url, barcode_token, classes(name, check_in_limit, check_out_start)").eq("school_code", schoolCode).eq("is_active", true),
    ]);

    const list = (students || []).map((s) => {
      const cls = Array.isArray(s.classes) ? s.classes[0] : s.classes;
      return {
        id: s.id,
        nis: String(s.nis || "").trim(),
        name: s.full_name,
        photo_url: s.photo_url || null,
        token: String(s.barcode_token || "").trim(),
        class_name: cls?.name || "-",
        check_in_limit: cls?.check_in_limit || school?.check_in_limit || "07:00:00",
        check_out_start: cls?.check_out_start || school?.check_out_start || "12:00:00",
      };
    });

    const ids = list.map((s) => s.id);
    let logs: Record<string, { in?: string; out?: string }> = {};
    if (ids.length > 0) {
      const { data: att } = await supabase.from("attendance_logs").select("student_id, check_in_time, check_out_time").eq("date", today).in("student_id", ids);
      for (const r of att || []) {
        logs[r.student_id] = { in: r.check_in_time || undefined, out: r.check_out_time || undefined };
      }
    }

    return NextResponse.json({ today, school, students: list, logs });
  } catch {
    return NextResponse.json({ students: [], logs: {} }, { status: 500 });
  }
}
