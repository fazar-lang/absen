"use client";
import { RolePinGate, clearSchoolSession } from "@/components/RolePinGate";
import { AdminQuickNav, isSchoolAdminSession } from "@/components/AdminQuickNav";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { getSchoolProfile, SchoolProfile } from "@/lib/school";
import Link from "next/link";
import {
  isSupabaseConfigured,
  supabase,
} from "@/lib/supabase";
import {
  Activity,
  AlertCircle,
  ArrowDownToLine,
  ArrowUpRight,
  CalendarDays,
  CheckCircle2,
  Clock,
  GraduationCap,
  LayoutDashboard,
  Loader2,
  Radio,
  RefreshCw,
  Search,
  School,
  ScanBarcode,
  Users,
  XCircle,
} from "lucide-react";

interface SchoolClass {
  id: string;
  name: string;
  grade_level: number;
}

interface Student {
  id: string;
  nis: string;
  full_name: string;
  class_id: string | null;
  is_active: boolean;
}

interface AttendanceLog {
  id: string;
  student_id: string;
  date: string;
  check_in_time: string | null;
  check_out_time: string | null;
  status: string;
}

interface AttendanceRow {
  id: string;
  nis: string;
  name: string;
  class_name: string;
  class_id: string | null;
  check_in_time: string | null;
  check_out_time: string | null;
  status: "Hadir" | "Terlambat" | "Pulang" | "Belum Hadir" | "Izin" | "Sakit";
}

type ConnectionStatus = "connected" | "connecting" | "disconnected";

function DashboardContent() {
  const searchParams = useSearchParams();
  const schoolParam = searchParams.get("sekolah");
  const schoolCode = (schoolParam || "KNF").trim().toUpperCase();
  const query = schoolParam ? `?sekolah=${schoolCode}` : "";
  const [profile, setProfile] = useState<SchoolProfile | null>(null);
  const schoolName = profile?.school_name || "Memuat Sekolah...";
  useEffect(() => { getSchoolProfile(schoolParam).then(setProfile); }, [schoolParam]);

  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [attendanceLogs, setAttendanceLogs] = useState<AttendanceLog[]>([]);
  const [leaveRequests, setLeaveRequests] = useState<any[]>([]);

  const [selectedClass, setSelectedClass] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [downloadingMonthly, setDownloadingMonthly] = useState(false);
  const [reportMonths, setReportMonths] = useState<number>(1);
  const [errorMessage, setErrorMessage] = useState("");

  const [connectionStatus, setConnectionStatus] =
    useState<ConnectionStatus>("connecting");

  const [currentTime, setCurrentTime] = useState("--:--:--");
  const [today, setToday] = useState("");

  // Mendapatkan tanggal WIB
  const getTodayWIB = useCallback(() => {
    const now = new Date();

    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Jakarta",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(now);
  }, []);

  // Jam digital WIB
  useEffect(() => {
    const updateClock = () => {
      const now = new Date();

      setCurrentTime(
        new Intl.DateTimeFormat("id-ID", {
          timeZone: "Asia/Jakarta",
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hourCycle: "h23",
        }).format(now)
      );

      setToday(
        new Intl.DateTimeFormat("id-ID", {
          timeZone: "Asia/Jakarta",
          weekday: "long",
          day: "2-digit",
          month: "long",
          year: "numeric",
        }).format(now)
      );
    };

    updateClock();

    const interval = setInterval(updateClock, 1000);

    return () => clearInterval(interval);
  }, []);

  // Mengambil seluruh data dashboard
  const fetchDashboardData = useCallback(
    async (showRefresh = false) => {
      if (showRefresh) {
        setRefreshing(true);
      }

      if (!isSupabaseConfigured) {
        setClasses([]);
        setStudents([]);
        setAttendanceLogs([]);
        setLeaveRequests([]);
        setConnectionStatus("disconnected");
        setErrorMessage(
          "Mode pratinjau: Supabase belum terhubung. Tambahkan NEXT_PUBLIC_SUPABASE_URL dan NEXT_PUBLIC_SUPABASE_ANON_KEY untuk memuat data asli."
        );
        setLoading(false);
        setRefreshing(false);
        return;
      }

      try {
        setErrorMessage("");

        const attendanceDate = getTodayWIB();

        const [
          classesResponse,
          studentsResponse,
        ] = await Promise.all([
          supabase
            .from("classes")
            .select("id, name, grade_level")
            .eq("school_code", schoolCode)
            .order("grade_level", { ascending: true })
            .order("name", { ascending: true }),

          supabase
            .from("students")
            .select(
              "id, nis, full_name, class_id, is_active"
            )
            .eq("is_active", true)
            .eq("school_code", schoolCode)
            .order("full_name", { ascending: true }),

        ]);

        if (classesResponse.error) {
          throw new Error(classesResponse.error.message);
        }

        if (studentsResponse.error) {
          throw new Error(studentsResponse.error.message);
        }

        const sArr = studentsResponse.data || [];
        const allLogs: AttendanceLog[] = [];
        if (sArr.length > 0) {
          const allIds = sArr.map((x: any) => x.id);
          for (let i = 0; i < allIds.length; i += 150) {
            const { data: logsChunk, error: logErr } = await supabase.from("attendance_logs").select("id, student_id, date, check_in_time, check_out_time, status").eq("date", attendanceDate).in("student_id", allIds.slice(i, i + 150));
            if (logErr) throw new Error(logErr.message);
            if (logsChunk?.length) allLogs.push(...logsChunk);
          }
        }
        setClasses(classesResponse.data || []);
        setStudents(sArr);
        setAttendanceLogs(allLogs);
        if (sArr.length > 0) {
          const allIds = sArr.map((x: any) => x.id);
          const allLv: any[] = [];
          for (let i = 0; i < allIds.length; i += 150) {
            const { data: lv } = await supabase.from("leave_requests").select("*").in("student_id", allIds.slice(i, i + 150)).ilike("status", "pending").order("created_at", { ascending: false });
            if (lv?.length) allLv.push(...lv);
          }
          setLeaveRequests(allLv);
        } else { setLeaveRequests([]); }
      } catch (error) {
        console.error("Dashboard fetch error:", error);

        setErrorMessage(
          error instanceof Error
            ? error.message
            : "Gagal mengambil data dashboard"
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [getTodayWIB, schoolCode]
  );

  // Initial fetch
  useEffect(() => {
    fetchDashboardData();
    const iv = setInterval(() => fetchDashboardData(true), 30000);
    return () => clearInterval(iv);
  }, [fetchDashboardData]);

  // Supabase Realtime Subscription
  useEffect(() => {
    if (!isSupabaseConfigured) return;
    const channel = supabase
      .channel("realtime-attendance")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "leave_requests" }, () => { fetchDashboardData(true); }).on("postgres_changes", { event: "*", schema: "public", table: "attendance_logs",
        },
        (payload) => {
          console.log(
            "Realtime attendance update:",
            payload.eventType
          );

          const changedRecord = (
            payload.new && Object.keys(payload.new).length > 0
              ? payload.new
              : payload.old
          ) as Partial<AttendanceLog>;

          // Update data untuk tanggal hari ini
          if (
            changedRecord.date &&
            changedRecord.date !== getTodayWIB()
          ) {
            return;
          }

          // Ambil ulang data agar dashboard selalu sinkron
          fetchDashboardData();
        }
      )
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          setConnectionStatus("connected");
        } else if (
          status === "CHANNEL_ERROR" ||
          status === "TIMED_OUT" ||
          status === "CLOSED"
        ) {
          setConnectionStatus("disconnected");
        } else {
          setConnectionStatus("connecting");
        }
      });

    return () => {
      supabase.removeChannel(channel);
    };
  }, [fetchDashboardData, getTodayWIB]);

  // Membuat peta absensi berdasarkan ID siswa
  const attendanceMap = useMemo(() => {
    const map = new Map<string, AttendanceLog>();

    attendanceLogs.forEach((log) => {
      map.set(log.student_id, log);
    });

    return map;
  }, [attendanceLogs]);

  // Membuat daftar siswa beserta status absensi
  const attendanceRows = useMemo<AttendanceRow[]>(() => {
    const classMap = new Map(
      classes.map((schoolClass) => [
        schoolClass.id,
        schoolClass.name,
      ])
    );

    return students.map((student) => {
      const attendance = attendanceMap.get(student.id);

      let status: AttendanceRow["status"] = (attendance?.status === "Izin" || attendance?.status === "Sakit") ? attendance.status : "Belum Hadir";
      if (status === "Belum Hadir")

      if (attendance?.check_in_time) {
        if (attendance.status === "Terlambat") {
          status = "Terlambat";
        } else if (attendance.check_out_time) {
          status = "Pulang";
        } else {
          status = "Hadir";
        }
      }

      return {
        id: student.id,
        nis: student.nis,
        name: student.full_name,
        class_name: student.class_id
          ? classMap.get(student.class_id) || "-"
          : "-",
        class_id: student.class_id,
        check_in_time: attendance?.check_in_time || null,
        check_out_time: attendance?.check_out_time || null,
        status,
      };
    });
  }, [students, classes, attendanceMap]);

  // Filter kelas dan pencarian siswa
  const filteredRows = useMemo(() => {
    const keyword = searchQuery.trim().toLowerCase();

    return attendanceRows.filter((student) => {
      const matchesClass =
        selectedClass === "all" ||
        student.class_id === selectedClass;

      const matchesSearch =
        !keyword ||
        student.name.toLowerCase().includes(keyword) ||
        student.nis.toLowerCase().includes(keyword);

      return matchesClass && matchesSearch;
    });
  }, [attendanceRows, selectedClass, searchQuery]);

  // Statistik berdasarkan filter kelas
  const statistics = useMemo(() => {
    const total = filteredRows.length;

    const present = filteredRows.filter(
      (student) => student.status === "Hadir"
    ).length;

    const late = filteredRows.filter(
      (student) => student.status === "Terlambat"
    ).length;

    const absent = filteredRows.filter(
      (student) => student.status === "Belum Hadir"
    ).length;

    const checkedOut = filteredRows.filter(
      (student) => student.status === "Pulang"
    ).length;

    return {
      total,
      present,
      late,
      absent,
      checkedOut,
    };
  }, [filteredRows]);

  const handleLeaveAction = async (req: any, nextStatus: "Approved" | "Rejected") => {
    await supabase.from("leave_requests").update({ status: nextStatus }).eq("id", req.id);
    if (nextStatus === "Approved") await supabase.from("attendance_logs").upsert({ student_id: req.student_id, date: req.date, status: req.type }, { onConflict: "student_id,date" });
    fetchDashboardData(true);
  };
  const handleManualLeave = async (studentId: string, leaveType: "Izin" | "Sakit") => {
    await supabase.from("attendance_logs").upsert({ student_id: studentId, date: getTodayWIB(), status: leaveType }, { onConflict: "student_id,date" });
    fetchDashboardData(true);
  };
  // Badge status
  const getStatusBadge = (status: AttendanceRow["status"]) => {
    switch (status) {
      case "Hadir":
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-green-100 px-3 py-1.5 text-xs font-bold text-green-700">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Hadir
          </span>
        );

      case "Terlambat":
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1.5 text-xs font-bold text-amber-700">
            <AlertCircle className="h-3.5 w-3.5" />
            Terlambat
          </span>
        );

      case "Pulang":
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-100 px-3 py-1.5 text-xs font-bold text-blue-700">
            <ArrowDownToLine className="h-3.5 w-3.5" />
            Pulang
          </span>
        );

      case "Izin":
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-100 px-3 py-1.5 text-xs font-bold text-indigo-700">
            Izin
          </span>
        );

      case "Sakit":
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-purple-100 px-3 py-1.5 text-xs font-bold text-purple-700">
            Sakit
          </span>
        );

      default:
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-red-100 px-3 py-1.5 text-xs font-bold text-red-700">
            <XCircle className="h-3.5 w-3.5" />
            Belum Hadir
          </span>
        );
    }
  };

  const statisticCards = [
    {
      title: "Total Siswa",
      value: statistics.total,
      description: "Jumlah siswa aktif",
      icon: Users,
      color: "blue",
      background: "bg-blue-50",
      iconColor: "text-blue-600",
      numberColor: "text-blue-700",
      border: "border-blue-100",
    },
    {
      title: "Hadir Tepat Waktu",
      value: statistics.present + statistics.checkedOut,
      description: "Siswa hadir tepat waktu",
      icon: CheckCircle2,
      color: "green",
      background: "bg-green-50",
      iconColor: "text-green-600",
      numberColor: "text-green-700",
      border: "border-green-100",
    },
    {
      title: "Terlambat",
      value: statistics.late,
      description: "Siswa datang terlambat",
      icon: AlertCircle,
      color: "amber",
      background: "bg-amber-50",
      iconColor: "text-amber-600",
      numberColor: "text-amber-700",
      border: "border-amber-100",
    },
    {
      title: "Belum Absen / Tidak Hadir",
      value: statistics.absent,
      description: "Belum tercatat kehadirannya",
      icon: XCircle,
      color: "red",
      background: "bg-red-50",
      iconColor: "text-red-600",
      numberColor: "text-red-700",
      border: "border-red-100",
    },
  ];

  const triggerExcelDownload = (filename: string, title: string, sub: string, hdr: string[], rows: string[][]) => {
    const esc = (v: string) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const th = hdr.map((h) => `<th style="background:#1e3a8a;color:#fff;font-weight:bold;border:1px solid #94a3b8;padding:8px 10px;text-align:center;">${esc(h)}</th>`).join("");
    const badge = (v: string) => v === "Hadir" || v === "Pulang" ? "background:#dcfce7;color:#166534;font-weight:bold;" : v === "Terlambat" ? "background:#fef3c7;color:#92400e;font-weight:bold;" : v === "Belum Hadir" ? "background:#fee2e2;color:#991b1b;font-weight:bold;" : "";
    const tb = rows.map((row, ri) => `<tr>${row.map((c, ci) => `<td style="border:1px solid #cbd5e1;padding:6px 10px;background:${ri % 2 ? "#f8fafc" : "#ffffff"};text-align:${ci === 2 ? "left" : "center"};mso-number-format:'\@';${badge(c)}">${esc(c)}</td>`).join("")}</tr>`).join("");
    const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel"><head><meta charset="utf-8"/></head><body style="font-family:Calibri,Arial,sans-serif;"><table><tr><td colspan="${hdr.length}" style="font-size:16pt;font-weight:bold;color:#0f172a;">${esc(schoolName)}</td></tr><tr><td colspan="${hdr.length}" style="font-size:12pt;font-weight:bold;color:#1e3a8a;">${esc(title)}</td></tr><tr><td colspan="${hdr.length}" style="font-size:10pt;color:#475569;padding-bottom:8px;">${esc(sub)}</td></tr>${th}${tb}</table></body></html>`;
    const blob = new Blob(["\uFEFF", html], { type: "application/vnd.ms-excel;charset=utf-8;" });
    const url = URL.createObjectURL(blob); const a = document.createElement("a"); a.href = url; a.download = filename; a.click(); URL.revokeObjectURL(url);
  };

  const handleDownloadDailyCSV = () => {
    const dt = getTodayWIB();
    const cls = selectedClass === "all" ? "Semua-Kelas" : (classes.find((c) => c.id === selectedClass)?.name || "Kelas");
    const hdr = ["No", "NISN", "Nama Siswa", "Kelas", "Tanggal", "Jam Masuk", "Jam Pulang", "Status"];
    const body = filteredRows.map((x, i) => [String(i + 1), x.nis, x.name, x.class_name, dt, x.check_in_time?.slice(0, 8) || "-", x.check_out_time?.slice(0, 8) || "-", x.status]);
    triggerExcelDownload(`Laporan-Harian-${schoolCode}-${cls}-${dt}.xls`, "LAPORAN KEHADIRAN HARIAN SISWA", `Kelas: ${cls} | Tanggal: ${formatDate(dt)} | Total: ${body.length} Siswa`, hdr, body);
  };

  const handleDownloadMonthlyCSV = async () => {
    setDownloadingMonthly(true);
    try {
      const today = getTodayWIB(); const d0 = new Date(`${today.slice(0, 7)}-01T00:00:00+07:00`); d0.setUTCMonth(d0.getUTCMonth() - (reportMonths - 1)); const startDt = d0.toISOString().slice(0, 10); const ym = `${startDt} s.d. ${today}`;
      const target = students.filter((st) => selectedClass === "all" || st.class_id === selectedClass); const ids = target.map((st) => st.id); if (!ids.length) return;
      const logs: { student_id: string; date: string; status: string }[] = []; for (let from = 0; ; from += 1000) { const { data } = await supabase.from("attendance_logs").select("student_id, date, status").in("student_id", ids).gte("date", startDt).lte("date", today).range(from, from + 999); if (!data?.length) break; logs.push(...data); if (data.length < 1000) break; }
      const activeDays = new Set(logs.map((l) => l.date));
      const totalDays = Math.max(activeDays.size, 1);
      const clsMap = new Map(classes.map((c) => [c.id, c.name]));
      const cls = selectedClass === "all" ? "Semua-Kelas" : (clsMap.get(selectedClass) || "Kelas");
      const hdr = ["No", "NISN", "Nama Siswa", "Kelas", "Bulan", "Hari Efektif", "Hadir", "Terlambat", "Alpha", "Persentase (%)"];
      const rows = target.map((st, i) => {
        const sl = logs.filter((l) => l.student_id === st.id);
        const h = sl.filter((l) => l.status === "Hadir" || l.status === "Pulang").length;
        const tl = sl.filter((l) => l.status === "Terlambat").length;
        const al = Math.max(0, totalDays - (h + tl));
        const pct = Math.round(((h + tl) / totalDays) * 100);
        return [String(i + 1), st.nis, st.full_name, clsMap.get(st.class_id || "") || "-", ym, String(totalDays), String(h), String(tl), String(al), `${pct}%`];
      });
      triggerExcelDownload(`Rekap-${reportMonths}Bulan-${schoolCode}-${cls}.xls`, "REKAPITULASI KEHADIRAN SISWA (${reportMonths} BULAN TERAKHIR)", `Kelas: ${cls} | Periode: ${ym} | Hari Efektif: ${totalDays} Hari`, hdr, rows);
    } finally { setDownloadingMonthly(false); }
  };

  const formatTime = (time: string | null) => {
    if (!time) return "-";

    return time.slice(0, 8);
  };

  const formatDate = (date: string) => {
    if (!date) return "";

    return new Intl.DateTimeFormat("id-ID", {
      timeZone: "Asia/Jakarta",
      day: "2-digit",
      month: "long",
      year: "numeric",
    }).format(new Date(`${date}T12:00:00+07:00`));
  };

  return (
    <RolePinGate role="teacher" schoolCode={schoolCode} schoolName={schoolName} isActive={profile?.is_active} adminPin={profile?.admin_pin} teacherPin={profile?.teacher_pin}>
    <main className="min-h-screen bg-slate-50 text-slate-800">
      <AdminQuickNav schoolCode={schoolCode} adminPin={profile?.admin_pin} current="dashboard" />
      {/* HEADER */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white shadow-sm">
        <div className="mx-auto flex max-w-[1600px] flex-col gap-4 px-4 py-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
          <div className="flex items-center gap-3">
            {profile?.logo_url ? <img src={profile.logo_url} alt={schoolName} className="h-12 w-12 shrink-0 rounded-xl bg-white object-contain p-1 shadow-md border border-slate-100" /> : <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-blue-700 text-white shadow-md"><School className="h-7 w-7" /></div>}

            <div>
              <h1 className="text-lg font-extrabold tracking-tight text-slate-900 sm:text-xl">
                {schoolName}
              </h1>

              <div className="mt-1 flex items-center gap-2 text-xs font-medium text-slate-500">
                <LayoutDashboard className="h-3.5 w-3.5" />
                Dashboard Monitoring Kehadiran Siswa
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* REALTIME INDICATOR */}
            <div className="flex items-center gap-2 rounded-full border border-green-200 bg-green-50 px-3 py-2">
              <span className="relative flex h-2.5 w-2.5">
                <span
                  className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-75 ${
                    connectionStatus === "connected"
                      ? "bg-green-500"
                      : connectionStatus === "connecting"
                        ? "bg-amber-500"
                        : "bg-red-500"
                  }`}
                />

                <span
                  className={`relative inline-flex h-2.5 w-2.5 rounded-full ${
                    connectionStatus === "connected"
                      ? "bg-green-600"
                      : connectionStatus === "connecting"
                        ? "bg-amber-500"
                        : "bg-red-500"
                  }`}
                />
              </span>

              <span className="text-xs font-extrabold tracking-wide text-green-700">
                {connectionStatus === "connected"
                  ? "LIVE REAL-TIME"
                  : connectionStatus === "connecting"
                    ? "CONNECTING..."
                    : "DISCONNECTED"}
              </span>
            </div>

            {/* JAM */}
            <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
              <Clock className="h-4 w-4 text-blue-600" />

              <div>
                <p className="font-mono text-lg font-extrabold leading-none text-slate-900">
                  {currentTime}
                </p>

                <p className="mt-1 text-[10px] font-bold text-slate-500">
                  WIB
                </p>
              </div>
            </div>

            {/* SCANNER LINK (GURU & ADMIN) */}
            <Link
              href={`/scan${query}`}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 py-3 text-sm font-bold text-white shadow-md transition hover:bg-blue-800 active:scale-95"
            >
              <ScanBarcode className="h-5 w-5" />
              <span>Mode Pemindai</span>
              <ArrowUpRight className="h-4 w-4" />
            </Link>
            <button onClick={() => { clearSchoolSession(schoolCode); window.location.reload(); }} className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs font-bold text-rose-700 hover:bg-rose-100">Keluar</button>
          </div>
        </div>
      </header>

      {/* MAIN CONTENT */}
      <div className="mx-auto max-w-[1600px] px-4 py-6 sm:px-6 lg:px-8">
        {/* PAGE TITLE */}
        <div className="mb-7 flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div>
            <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-blue-700">
              <Activity className="h-4 w-4" />
              MONITORING KEHADIRAN
            </div>

            <h2 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
              Dashboard Kehadiran Siswa
            </h2>

            <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-slate-500">
              <CalendarDays className="h-4 w-4" />
              {today || "Memuat tanggal..."}
            </p>
          </div>

          <button
            onClick={() => fetchDashboardData(true)}
            disabled={refreshing}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 shadow-sm transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <RefreshCw
              className={`h-4 w-4 ${
                refreshing ? "animate-spin" : ""
              }`}
            />
            Refresh Data
          </button>
        </div>

        {/* ERROR MESSAGE */}
        {errorMessage && (
          <div className="mb-6 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />

            <div>
              <p className="font-bold">
                Gagal memuat data dashboard
              </p>

              <p className="mt-1">{errorMessage}</p>

              <button
                onClick={() => fetchDashboardData(true)}
                className="mt-2 font-bold underline"
              >
                Coba lagi
              </button>
            </div>
          </div>
        )}

        {/* STATISTICS */}
        <section className="mb-8">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-base font-extrabold text-slate-800">
              Ringkasan Kehadiran
            </h3>

            <span className="text-xs font-medium text-slate-400">
              Data mengikuti filter kelas
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {statisticCards.map((card) => {
              const Icon = card.icon;

              return (
                <div
                  key={card.title}
                  className={`rounded-2xl border ${card.border} bg-white p-5 shadow-sm transition hover:-translate-y-1 hover:shadow-md`}
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="text-sm font-semibold text-slate-500">
                        {card.title}
                      </p>

                      <p
                        className={`mt-3 text-4xl font-extrabold tracking-tight ${card.numberColor}`}
                      >
                        {loading ? (
                          <span className="inline-block h-10 w-16 animate-pulse rounded-lg bg-slate-100" />
                        ) : (
                          card.value.toLocaleString("id-ID")
                        )}
                      </p>
                    </div>

                    <div
                      className={`flex h-12 w-12 items-center justify-center rounded-xl ${card.background}`}
                    >
                      <Icon
                        className={`h-6 w-6 ${card.iconColor}`}
                      />
                    </div>
                  </div>

                  <p className="mt-4 text-xs font-medium text-slate-400">
                    {card.description}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        {/* FILTER */}
        <section className="mb-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center gap-2">
            <Search className="h-5 w-5 text-blue-600" />

            <h3 className="font-extrabold text-slate-800">
              Filter Data Siswa
            </h3>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {/* FILTER KELAS */}
            <div>
              <label
                htmlFor="class-filter"
                className="mb-2 block text-xs font-bold uppercase tracking-wide text-slate-500"
              >
                Pilih Kelas
              </label>

              <div className="relative">
                <GraduationCap className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />

                <select
                  id="class-filter"
                  value={selectedClass}
                  onChange={(event) =>
                    setSelectedClass(event.target.value)
                  }
                  className="h-12 w-full appearance-none rounded-xl border border-slate-200 bg-slate-50 pl-11 pr-4 text-sm font-semibold text-slate-700 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                >
                  <option value="all">Semua Kelas</option>

                  {classes.map((schoolClass) => (
                    <option
                      key={schoolClass.id}
                      value={schoolClass.id}
                    >
                      Kelas {schoolClass.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* SEARCH */}
            <div>
              <label
                htmlFor="student-search"
                className="mb-2 block text-xs font-bold uppercase tracking-wide text-slate-500"
              >
                Cari Nama / NISN Siswa
              </label>

              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />

                <input
                  id="student-search"
                  type="text"
                  value={searchQuery}
                  onChange={(event) =>
                    setSearchQuery(event.target.value)
                  }
                  placeholder="Masukkan nama atau NISN siswa..."
                  className="h-12 w-full rounded-xl border border-slate-200 bg-slate-50 pl-11 pr-4 text-sm outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                />
              </div>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4">
            <p className="text-xs font-medium text-slate-500">
              Menampilkan{" "}
              <span className="font-extrabold text-slate-800">
                {filteredRows.length}
              </span>{" "}
              dari{" "}
              <span className="font-extrabold text-slate-800">
                {attendanceRows.length}
              </span>{" "}
              siswa aktif
            </p>

            <div className="flex flex-wrap items-center gap-2">
              <button onClick={handleDownloadDailyCSV} disabled={loading || !filteredRows.length} className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-50"><ArrowDownToLine className="h-3.5 w-3.5" />Laporan Harian (Excel/CSV)</button>
              <select value={reportMonths} onChange={(e) => setReportMonths(Number(e.target.value))} className="rounded-xl border border-blue-200 bg-blue-50 px-2.5 py-2 text-xs font-bold text-blue-900 focus:outline-none"><option value={1}>1 Bulan Ini</option><option value={2}>2 Bulan Terakhir</option><option value={3}>3 Bulan Terakhir</option><option value={6}>6 Bulan (1 Semester)</option></select>
              <button onClick={handleDownloadMonthlyCSV} disabled={loading || downloadingMonthly} className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-blue-800 disabled:opacity-50"><ArrowDownToLine className="h-3.5 w-3.5" />{downloadingMonthly ? "Menyiapkan..." : "Rekap Excel"}</button>
              <button onClick={() => { setSelectedClass("all"); setSearchQuery(""); }} className="ml-1 text-xs font-bold text-slate-600 hover:text-blue-800">Reset Filter</button>
            </div>
          </div>
        </section>

        {/* PERMOHONAN IZIN / SAKIT ORANG TUA */}
        {leaveRequests.length > 0 && (
          <section className="mb-6 rounded-2xl border border-amber-200 bg-amber-50/70 p-5 shadow-sm">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-base font-extrabold text-amber-900">
                Permohonan Izin / Sakit Orang Tua ({leaveRequests.length} Menunggu)
              </h3>
              <span className="text-xs font-semibold text-amber-700">Real-time dari Portal Ortu</span>
            </div>
            <div className="space-y-2.5">
              {leaveRequests.map((req) => {
                const st = students.find((x: any) => x.id === req.student_id);
                const clsName = st?.class_id ? (classes.find((c: any) => c.id === st.class_id)?.name || "-") : "-";
                return (
                  <div key={req.id} className="flex flex-col justify-between gap-3 rounded-xl border border-amber-200 bg-white p-3.5 sm:flex-row sm:items-center">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-extrabold text-slate-900">{st?.full_name || "Siswa"}</span>
                        <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-600">Kelas {clsName}</span>
                        <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${req.type === "Sakit" ? "bg-purple-100 text-purple-700" : "bg-indigo-100 text-indigo-700"}`}>{req.type}</span>
                        <span className="text-xs font-semibold text-slate-500">Tanggal: {req.date}</span>
                      </div>
                      <p className="mt-1 text-xs text-slate-600">Alasan: {req.reason}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <button type="button" onClick={() => handleLeaveAction(req, "Approved")} className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700">Setujui</button>
                      <button type="button" onClick={() => handleLeaveAction(req, "Rejected")} className="rounded-lg bg-rose-100 px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-200">Tolak</button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* ATTENDANCE TABLE */}
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-col justify-between gap-3 border-b border-slate-200 px-5 py-5 sm:flex-row sm:items-center">
            <div>
              <h3 className="text-lg font-extrabold text-slate-900">
                Daftar Kehadiran Siswa
              </h3>

              <p className="mt-1 text-xs text-slate-500">
                Data absensi siswa pada tanggal {getTodayWIB()}
              </p>
            </div>

            <div className="flex items-center gap-2 rounded-lg bg-green-50 px-3 py-2">
              <Radio className="h-4 w-4 text-green-600" />

              <span className="text-xs font-bold text-green-700">
                Monitoring Aktif
              </span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[850px] border-collapse text-left">
              <thead>
                <tr className="bg-slate-50 text-xs font-extrabold uppercase tracking-wider text-slate-500">
                  <th className="px-5 py-4">No</th>
                  <th className="px-5 py-4">NISN</th>
                  <th className="px-5 py-4">Nama Siswa</th>
                  <th className="px-5 py-4">Kelas</th>
                  <th className="px-5 py-4">
                    <span className="flex items-center gap-2">
                      <ArrowUpRight className="h-4 w-4 text-green-600" />
                      Jam Masuk
                    </span>
                  </th>
                  <th className="px-5 py-4">
                    <span className="flex items-center gap-2">
                      <ArrowDownToLine className="h-4 w-4 text-blue-600" />
                      Jam Pulang
                    </span>
                  </th>
                  <th className="px-5 py-4">Status</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-5 py-16 text-center"
                    >
                      <div className="flex flex-col items-center justify-center">
                        <Loader2 className="mb-3 h-9 w-9 animate-spin text-blue-600" />

                        <p className="text-sm font-semibold text-slate-500">
                          Memuat data kehadiran...
                        </p>
                      </div>
                    </td>
                  </tr>
                ) : filteredRows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-5 py-16 text-center"
                    >
                      <div className="flex flex-col items-center justify-center">
                        <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-slate-100">
                          <Users className="h-7 w-7 text-slate-400" />
                        </div>

                        <p className="font-bold text-slate-700">
                          Tidak ada data siswa
                        </p>

                        <p className="mt-1 text-sm text-slate-400">
                          Coba ubah filter kelas atau kata pencarian.
                        </p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  filteredRows.map((student, index) => (
                    <tr
                      key={student.id}
                      className="transition hover:bg-blue-50/50"
                    >
                      <td className="px-5 py-4 text-sm font-semibold text-slate-400">
                        {(index + 1)
                          .toString()
                          .padStart(2, "0")}
                      </td>

                      <td className="px-5 py-4">
                        <span className="rounded-md bg-slate-100 px-2.5 py-1.5 font-mono text-xs font-bold text-slate-700">
                          {student.nis}
                        </span>
                      </td>

                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-50">
                            <GraduationCap className="h-5 w-5 text-blue-600" />
                          </div>

                          <span className="text-sm font-bold text-slate-800">
                            {student.name}
                          </span>
                        </div>
                      </td>

                      <td className="px-5 py-4">
                        <span className="rounded-lg bg-indigo-50 px-3 py-1.5 text-xs font-bold text-indigo-700">
                          {student.class_name}
                        </span>
                      </td>

                      <td className="px-5 py-4">
                        <span
                          className={`font-mono text-sm font-bold ${
                            student.check_in_time
                              ? "text-slate-800"
                              : "text-slate-300"
                          }`}
                        >
                          {formatTime(student.check_in_time)}
                        </span>
                      </td>

                      <td className="px-5 py-4">
                        <span
                          className={`font-mono text-sm font-bold ${
                            student.check_out_time
                              ? "text-slate-800"
                              : "text-slate-300"
                          }`}
                        >
                          {formatTime(student.check_out_time)}
                        </span>
                      </td>

                      <td className="px-5 py-4">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {getStatusBadge(student.status)}
                          {student.status === "Belum Hadir" && (
                            <>
                              <button type="button" onClick={() => handleManualLeave(student.id, "Sakit")} className="rounded-md border border-purple-200 bg-purple-50 px-2 py-1 text-[11px] font-bold text-purple-700 hover:bg-purple-100">+ Sakit</button>
                              <button type="button" onClick={() => handleManualLeave(student.id, "Izin")} className="rounded-md border border-indigo-200 bg-indigo-50 px-2 py-1 text-[11px] font-bold text-indigo-700 hover:bg-indigo-100">+ Izin</button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* TABLE FOOTER */}
          {!loading && (
            <div className="flex flex-col justify-between gap-2 border-t border-slate-200 bg-slate-50 px-5 py-4 sm:flex-row sm:items-center">
              <p className="text-xs font-medium text-slate-500">
                Total ditampilkan:{" "}
                <span className="font-extrabold text-slate-800">
                  {filteredRows.length} siswa
                </span>
              </p>

              <p className="flex items-center gap-2 text-xs font-medium text-slate-400">
                <span className="h-2 w-2 animate-pulse rounded-full bg-green-500" />
                Pembaruan data otomatis melalui Supabase Realtime
              </p>
            </div>
          )}
        </section>

        {/* ADDITIONAL SUMMARY */}
        <section className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-green-100 bg-green-50 p-4">
            <div className="flex items-center gap-2 text-green-700">
              <CheckCircle2 className="h-5 w-5" />
              <span className="text-xs font-bold uppercase">
                Sudah Pulang
              </span>
            </div>

            <p className="mt-2 text-2xl font-extrabold text-green-800">
              {loading ? "-" : statistics.checkedOut}
            </p>
          </div>

          <div className="rounded-xl border border-blue-100 bg-blue-50 p-4">
            <div className="flex items-center gap-2 text-blue-700">
              <Activity className="h-5 w-5" />
              <span className="text-xs font-bold uppercase">
                Masih di Sekolah
              </span>
            </div>

            <p className="mt-2 text-2xl font-extrabold text-blue-800">
              {loading ? "-" : statistics.present + statistics.late}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex items-center gap-2 text-slate-600">
              <GraduationCap className="h-5 w-5" />
              <span className="text-xs font-bold uppercase">
                Jumlah Kelas
              </span>
            </div>

            <p className="mt-2 text-2xl font-extrabold text-slate-800">
              {loading ? "-" : classes.length}
            </p>
          </div>
        </section>
      </div>

      {/* FOOTER */}
      <footer className="mt-8 border-t border-slate-200 bg-white px-4 py-5 text-center">
        <p className="text-xs font-semibold text-slate-500">
          © {new Date().getFullYear()} {schoolName}
        </p>

        <p className="mt-1 text-[11px] text-slate-400">
          Sistem Informasi Monitoring Kehadiran Siswa • ajay@TEKNOKARYA
        </p>
      </footer>
    </main>
    </RolePinGate>
  );
}
export default function DashboardPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-slate-500">Memuat Dashboard...</div>}>
      <DashboardContent />
    </Suspense>
  );
}
