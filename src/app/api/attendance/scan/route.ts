import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
const schoolCache = new Map<string, { data: Record<string, unknown>; exp: number }>();

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const barcode_token = body?.barcode_token;
    const school_code = body?.school_code ? String(body.school_code).trim().toUpperCase() : null;
    const scan_mode = String(body?.scan_mode || "auto");
    const early_reason = String(body?.early_reason || "").trim();

    if (!barcode_token || typeof barcode_token !== "string" || !barcode_token.trim()) {
      return NextResponse.json(
        { success: false, status_type: "ERROR", message: "Barcode kosong" },
        { status: 400 }
      );
    }

    const barcode = barcode_token.trim();
    const now = new Date();

    const dateFormatter = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Jakarta",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });

    const timeFormatter = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Jakarta",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    });

    const today = dateFormatter.format(now);
    const currentTime = timeFormatter.format(now);

    let q = supabase.from("students").select("id, nis, full_name, photo_url, class_id, school_code, classes(name, check_in_limit, check_out_start)").eq("is_active", true).or(`barcode_token.eq."${barcode}",nis.eq."${barcode}"`);
    if (school_code) q = q.eq("school_code", school_code);
    const { data: student, error: studentError } = await q.limit(1).maybeSingle();

    if (studentError) {
      return NextResponse.json(
        { success: false, status_type: "ERROR", message: `Gagal mencari data siswa: ${studentError.message}` },
        { status: 500 }
      );
    }

    if (!student) {
      return NextResponse.json(
        { success: false, status_type: "ERROR", message: "Kartu Tidak Terdaftar" },
        { status: 404 }
      );
    }

    const sc = school_code || student.school_code || "KNF";
    const cached = schoolCache.get(sc);
    let settings: any = cached && cached.exp > Date.now() ? cached.data : null;
    if (!settings) {
      const { data: sData } = await supabase.from("schools").select("*").eq("school_code", sc).maybeSingle();
      settings = sData;
      if (settings) schoolCache.set(sc, { data: settings, exp: Date.now() + 60000 });
    }
    const rawCls = Array.isArray((student as any).classes) ? (student as any).classes[0] : (student as any).classes;
    const cls = rawCls || null;
    const studentInfo = { name: student.full_name, photo_url: student.photo_url || null, nis: student.nis, class_name: cls?.name || "-" };

    if (!settings || settings.is_active === false || (settings.valid_until && settings.valid_until < today)) return NextResponse.json({ success: false, status_type: "ERROR", message: "Lisensi Sekolah Tidak Aktif / Kedaluwarsa" }, { status: 403 });
    const checkInLimitTime = cls?.check_in_limit || settings?.check_in_limit || "07:00:00";

    const { data: attendance, error: attendanceError } = await supabase
      .from("attendance_logs")
      .select("id, student_id, date, check_in_time, check_out_time, status")
      .eq("student_id", student.id)
      .eq("date", today)
      .maybeSingle();

    if (attendanceError) {
      return NextResponse.json(
        { success: false, status_type: "ERROR", message: "Gagal mengambil data absensi" },
        { status: 500 }
      );
    }

    const timeToSeconds = (time: string): number => {
      const [hours, minutes, seconds] = time.split(":").map(Number);
      return hours * 3600 + minutes * 60 + (seconds || 0);
    };

    if (!attendance && scan_mode === "early_out") {
      return NextResponse.json({ success: false, status_type: "WARNING", action: "COOLDOWN", student: studentInfo, time: currentTime, status_label: "Belum Masuk", message: "Siswa Belum Absen Masuk Hari Ini" }, { status: 200 });
    }
    if (!attendance) {
      const currentSeconds = timeToSeconds(currentTime);
      const limitSeconds = timeToSeconds(checkInLimitTime);
      const status = currentSeconds <= limitSeconds ? "Hadir" : "Terlambat";

      const { error: insertError } = await supabase
        .from("attendance_logs")
        .insert({
          student_id: student.id,
          date: today,
          check_in_time: currentTime,
          status: status,
        });

      if (insertError) {
        if (insertError.code === "23505") return NextResponse.json({ success: false, status_type: "WARNING", action: "COOLDOWN", student: studentInfo, time: currentTime, status_label: "Sudah Masuk", message: "Absensi Masuk Sudah Tercatat" }, { status: 200 });
        return NextResponse.json(
          { success: false, status_type: "ERROR", message: "Gagal menyimpan absensi masuk" },
          { status: 500 }
        );
      }

      return NextResponse.json(
        {
          success: true,
          status_type: status === "Hadir" ? "SUCCESS" : "WARNING",
          action: "CHECK_IN",
          student: studentInfo,
          time: currentTime,
          status_label: status,
          message: status === "Hadir" ? "Absen Masuk Berhasil" : "Absen Masuk (Terlambat)",
        },
        { status: 200 }
      );
    }

    if (attendance.check_in_time && !attendance.check_out_time) {
      const currentSeconds = timeToSeconds(currentTime);
      const outStart = cls?.check_out_start || settings?.check_out_start || "12:00:00";
      if (settings?.enable_checkout === false) return NextResponse.json({ success: false, status_type: "WARNING", action: "COOLDOWN", student: studentInfo, time: currentTime, status_label: "Sudah Masuk", message: "Sudah Absen Masuk (Mode Masuk Saja)" }, { status: 200 });
      if (scan_mode === "in_only") return NextResponse.json({ success: false, status_type: "WARNING", action: "COOLDOWN", student: studentInfo, time: currentTime, status_label: "Sudah Absen", message: `Siswa Sudah Absen Masuk (Pukul ${String(attendance.check_in_time).slice(0, 5)} WIB)` }, { status: 200 });
      if (scan_mode !== "early_out" && currentSeconds < timeToSeconds(outStart)) return NextResponse.json({ success: false, status_type: "WARNING", action: "COOLDOWN", student: studentInfo, time: currentTime, status_label: "Belum Pulang", message: `Belum Waktunya Pulang (Jadwal ${studentInfo.class_name}: Mulai ${outStart.slice(0, 5)} WIB)` }, { status: 200 });

      const nextStatus = scan_mode === "early_out" ? (early_reason ? `Pulang Awal (${early_reason})` : "Pulang Awal Resmi") : attendance.status;
      const { error: updateError } = await supabase
        .from("attendance_logs")
        .update({ check_out_time: currentTime, status: nextStatus })
        .eq("id", attendance.id);

      if (updateError) {
        return NextResponse.json(
          { success: false, status_type: "ERROR", message: "Gagal menyimpan absensi pulang" },
          { status: 500 }
        );
      }

      return NextResponse.json(
        {
          success: true,
          status_type: "SUCCESS",
          action: "CHECK_OUT",
          student: studentInfo,
          time: currentTime,
          status_label: scan_mode === "early_out" ? "Pulang Awal" : "Pulang",
          message: scan_mode === "early_out" ? `Pulang Awal Resmi${early_reason ? " - " + early_reason : ""}` : "Absen Pulang Berhasil",
        },
        { status: 200 }
      );
    }

    return NextResponse.json(
      {
        success: false,
        status_type: "WARNING",
        action: "COMPLETED",
        student: studentInfo,
        time: currentTime,
        status_label: "Selesai",
        message: "Absensi Hari Ini Sudah Lengkap",
      },
      { status: 200 }
    );
  } catch {
    return NextResponse.json(
      { success: false, status_type: "ERROR", message: "Terjadi kesalahan pada server" },
      { status: 500 }
    );
  }
}
