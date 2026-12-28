"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { getSchoolProfile, SchoolProfile } from "@/lib/school";
import { AdminQuickNav } from "@/components/AdminQuickNav";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import {
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  Clock3,
  FileText,
  HeartPulse,
  Loader2,
  Search,
  Send,
  ShieldCheck,
  UserRound,
  Wifi,
  WifiOff,
  XCircle,
} from "lucide-react";

interface Student {
  id: string;
  nis: string;
  full_name: string;
  class_id: string | null;
  is_active: boolean;
  photo_url?: string | null;
  parent_phone?: string | null;
  telegram_chat_id?: string | null;
  telegram_id?: string | null;
  classes: { name: string; check_in_limit?: string | null; check_out_start?: string | null } | { name: string; check_in_limit?: string | null; check_out_start?: string | null }[] | null;
}

interface AttendanceLog {
  id: string;
  student_id: string;
  date: string;
  check_in_time: string | null;
  check_out_time: string | null;
  status: string;
}

interface LeaveRequest {
  id: string;
  student_id: string;
  date: string;
  type: string;
  reason: string;
  status: string;
  created_at?: string;
}

interface AttendanceToday {
  check_in_time: string | null;
  check_out_time: string | null;
  status: string | null;
}

interface LeaveForm {
  type: "Izin" | "Sakit";
  date: string;
  reason: string;
}

const INITIAL_LEAVE_FORM: LeaveForm = {
  type: "Izin",
  date: "",
  reason: "",
};

function getWIBDate(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function formatDate(dateValue: string): string {
  if (!dateValue) return "-";

  const date = new Date(`${dateValue}T00:00:00+07:00`);

  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "long",
    year: "numeric",
  }).format(date);
}

function formatTime(timeValue: string | null): string {
  if (!timeValue) return "-";

  return timeValue.slice(0, 5);
}

function getClassName(student: Student): string {
  if (!student.classes) return "-";

  if (Array.isArray(student.classes)) {
    return student.classes[0]?.name ?? "-";
  }

  return student.classes.name ?? "-";
}

function getAttendanceLabel(
  attendance: AttendanceToday | null
): string {
  if (!attendance || !attendance.check_in_time) {
    return "Belum Absen";
  }

  if (attendance.check_out_time) {
    return "Pulang";
  }

  if (attendance.status?.toLowerCase() === "terlambat") {
    return "Terlambat";
  }

  return "Hadir";
}

function getAttendanceBadgeClass(status: string): string {
  switch (status) {
    case "Hadir":
      return "bg-emerald-100 text-emerald-700";
    case "Terlambat":
      return "bg-amber-100 text-amber-700";
    case "Pulang":
      return "bg-blue-100 text-blue-700";
    default:
      return "bg-slate-100 text-slate-600";
  }
}

function getLeaveBadgeClass(status: string): string {
  switch (status.toLowerCase()) {
    case "approved":
      return "bg-emerald-100 text-emerald-700";
    case "rejected":
      return "bg-red-100 text-red-700";
    case "pending":
    default:
      return "bg-amber-100 text-amber-700";
  }
}

function getLeaveStatusLabel(status: string): string {
  switch (status.toLowerCase()) {
    case "approved":
      return "Disetujui";
    case "rejected":
      return "Ditolak";
    case "pending":
    default:
      return "Menunggu";
  }
}

function formatStatusLabel(status: string): string {
  if (!status) return "-";

  const normalized = status.toLowerCase();

  if (normalized === "hadir") return "Hadir";
  if (normalized === "terlambat") return "Terlambat";

  return status;
}

function ParentPortalContent() {
  const searchParams = useSearchParams();
  const schoolParam = searchParams.get("sekolah");
  const schoolCode = (schoolParam || "KNF").trim().toUpperCase();
  const query = schoolParam ? `?sekolah=${schoolCode}` : "";
  const [profile, setProfile] = useState<SchoolProfile | null>(null);
  const schoolName = profile?.school_name || "Memuat Sekolah...";
  useEffect(() => { getSchoolProfile(schoolParam).then(setProfile); }, [schoolParam]);

  const [nis, setNis] = useState("");
  const [waPin, setWaPin] = useState("");
  const [student, setStudent] = useState<Student | null>(null);

  const [todayAttendance, setTodayAttendance] =
    useState<AttendanceToday | null>(null);

  const [attendanceHistory, setAttendanceHistory] = useState<
    AttendanceLog[]
  >([]);

  const [leaveRequests, setLeaveRequests] = useState<LeaveRequest[]>([]);
  const [leaveForm, setLeaveForm] = useState<LeaveForm>({
    ...INITIAL_LEAVE_FORM,
    date: getWIBDate(),
  });

  const [loadingStudent, setLoadingStudent] = useState(false);
  const [loadingLeave, setLoadingLeave] = useState(false);
  const [submittingLeave, setSubmittingLeave] = useState(false);

  const [notification, setNotification] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const [searched, setSearched] = useState(false);

  const showNotification = useCallback(
    (type: "success" | "error", message: string) => {
      setNotification({ type, message });
      window.setTimeout(() => setNotification(null), 4500);
    },
    []
  );

  const clearStudentData = useCallback(() => {
    try { localStorage.removeItem("ortu_session_" + schoolCode); } catch {}
    setStudent(null);
    setTodayAttendance(null);
    setAttendanceHistory([]);
    setLeaveRequests([]);
  }, []);

  const fetchStudentData = useCallback(
    async (studentId: string) => {
      const today = getWIBDate();

      const date14DaysAgo = new Date(
        `${today}T00:00:00+07:00`
      );
      date14DaysAgo.setUTCDate(date14DaysAgo.getUTCDate() - 180);

      const startDate = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Jakarta",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(date14DaysAgo);

      const [todayResult, historyResult, leaveResult] = await Promise.all([
        supabase
          .from("attendance_logs")
          .select(
            "id, student_id, date, check_in_time, check_out_time, status"
          )
          .eq("student_id", studentId)
          .eq("date", today)
          .maybeSingle(),

        supabase
          .from("attendance_logs")
          .select(
            "id, student_id, date, check_in_time, check_out_time, status"
          )
          .eq("student_id", studentId)
          .gte("date", startDate)
          .lte("date", today)
          .order("date", { ascending: false }),

        supabase
          .from("leave_requests")
          .select("id, student_id, date, type, reason, status, created_at")
          .eq("student_id", studentId)
          .order("date", { ascending: false }),
      ]);

      if (todayResult.error) throw todayResult.error;
      if (historyResult.error) throw historyResult.error;
      if (leaveResult.error) throw leaveResult.error;

      setTodayAttendance(
        (todayResult.data as AttendanceToday | null) ?? null
      );

      setAttendanceHistory(
        (historyResult.data ?? []) as AttendanceLog[]
      );

      setLeaveRequests((leaveResult.data ?? []) as LeaveRequest[]);
    },
    []
  );

  useEffect(() => {
    try { const raw = localStorage.getItem("ortu_session_" + schoolCode); if (raw) { const st = JSON.parse(raw) as Student; if (st?.id) { setStudent(st); setSearched(true); fetchStudentData(st.id); } } } catch {}
  }, [schoolCode, fetchStudentData]);

  useEffect(() => {
    if (!student?.id) return;
    const ch = supabase.channel("ortu-rt-" + student.id)
      .on("postgres_changes", { event: "*", schema: "public", table: "leave_requests", filter: `student_id=eq.${student.id}` }, () => { fetchStudentData(student.id); })
      .on("postgres_changes", { event: "*", schema: "public", table: "attendance_logs", filter: `student_id=eq.${student.id}` }, () => { fetchStudentData(student.id); })
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [student?.id, fetchStudentData]);

  const handleSearch = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const cleanNis = nis.trim();

    if (!cleanNis) {
      showNotification("error", "Silakan masukkan NISN siswa terlebih dahulu.");
      return;
    }

    setLoadingStudent(true);
    setSearched(true);
    clearStudentData();

    try {
      const { data, error } = await supabase
        .from("students")
        .select(
          "*"
        )
        .eq("nis", cleanNis)
        .eq("school_code", schoolCode)
        .eq("is_active", true)
        .maybeSingle();

      if (error) throw error;

      if (!data) {
        showNotification(
          "error",
          "Data siswa tidak ditemukan atau siswa tidak aktif. Periksa kembali NISN."
        );
        return;
      }

      const { data: cls } = data.class_id ? await supabase.from("classes").select("name, check_in_limit, check_out_start").eq("id", data.class_id).maybeSingle() : { data: null };
      const foundStudent = { ...(data as unknown as Student), classes: cls };
      const digits = (foundStudent.parent_phone || "").replace(/\D/g, "");
      if (digits.length >= 4 && waPin.trim() !== digits.slice(-4)) {
        showNotification("error", "Verifikasi gagal: 4 digit terakhir No. WA Orang Tua tidak cocok.");
        return;
      }

      setStudent(foundStudent);
      try { localStorage.setItem("ortu_session_" + schoolCode, JSON.stringify(foundStudent)); } catch {}
      await fetchStudentData(foundStudent.id);
    } catch (error) {
      console.error("Gagal mencari data siswa:", error);
      showNotification(
        "error",
        "Terjadi kesalahan saat mengambil data. Silakan coba kembali."
      );
    } finally {
      setLoadingStudent(false);
    }
  };

  const refreshStudentData = useCallback(async () => {
    if (!student) return;

    setLoadingLeave(true);

    try {
      await fetchStudentData(student.id);
    } catch (error) {
      console.error("Gagal memperbarui data:", error);
      showNotification("error", "Gagal memperbarui data kehadiran.");
    } finally {
      setLoadingLeave(false);
    }
  }, [student, fetchStudentData, showNotification]);

  const handleLeaveSubmit = async (
    event: React.FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();

    if (!student) {
      showNotification("error", "Data siswa belum ditemukan.");
      return;
    }

    const reason = leaveForm.reason.trim();

    if (!leaveForm.date || !reason) {
      showNotification(
        "error",
        "Tanggal dan alasan pengajuan wajib diisi."
      );
      return;
    }

    if (leaveForm.date < getWIBDate()) {
      showNotification(
        "error",
        "Tanggal pengajuan tidak boleh menggunakan tanggal yang sudah lewat."
      );
      return;
    }

    setSubmittingLeave(true);

    try {
      const { error } = await supabase.from("leave_requests").insert({
        student_id: student.id,
        date: leaveForm.date,
        type: leaveForm.type,
        reason,
        status: "Pending",
      });

      if (error) throw error;

      setLeaveForm({
        ...INITIAL_LEAVE_FORM,
        date: getWIBDate(),
      });

      await fetchStudentData(student.id);

      showNotification(
        "success",
        "Pengajuan izin berhasil dikirim dan menunggu persetujuan sekolah."
      );
    } catch (error) {
      console.error("Gagal mengirim pengajuan izin:", error);
      showNotification(
        "error",
        "Pengajuan izin gagal disimpan. Silakan coba kembali."
      );
    } finally {
      setSubmittingLeave(false);
    }
  };

  const attendanceStatus = useMemo(
    () => getAttendanceLabel(todayAttendance),
    [todayAttendance]
  );

  const telegramConnected = Boolean(
    student?.telegram_chat_id || student?.telegram_id
  );

  const todayDate = getWIBDate();

  useEffect(() => {
    setLeaveForm((previous) => ({
      ...previous,
      date: previous.date || getWIBDate(),
    }));
  }, []);

  return (
    <main className="min-h-screen bg-slate-50 text-slate-800">
      <AdminQuickNav schoolCode={schoolCode} adminPin={profile?.admin_pin} current="ortu" />
      <header className="border-b border-slate-200 bg-white shadow-sm">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
              <UserRound size={25} />
            </div>

            <div>
              <h1 className="text-lg font-extrabold tracking-tight text-slate-900 sm:text-xl">
                Portal Orang Tua
              </h1>
              <p className="text-xs font-medium text-slate-500 sm:text-sm">
                {schoolName}
              </p>
            </div>
          </div>

          {student ? (
            <button onClick={() => { setStudent(null); setNis(""); setWaPin(""); setSearched(false); clearStudentData(); }} className="inline-flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100">
              <ArrowLeft size={15} /> Keluar / Ganti Siswa
            </button>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1.5 text-xs font-bold text-emerald-700">
              <ShieldCheck size={14} /> Portal Orang Tua
            </span>
          )}
        </div>
      </header>

      <div className="mx-auto max-w-6xl space-y-6 px-4 py-7 sm:px-6 lg:px-8">
        {notification && (
          <div
            className={`flex items-start gap-3 rounded-xl border p-4 ${
              notification.type === "success"
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-red-200 bg-red-50 text-red-800"
            }`}
          >
            {notification.type === "success" ? (
              <CheckCircle2 size={20} className="mt-0.5 shrink-0" />
            ) : (
              <XCircle size={20} className="mt-0.5 shrink-0" />
            )}

            <p className="flex-1 text-sm font-medium">
              {notification.message}
            </p>

            <button
              onClick={() => setNotification(null)}
              aria-label="Tutup notifikasi"
              className="rounded-md p-1 transition hover:bg-black/5"
            >
              <XCircle size={17} />
            </button>
          </div>
        )}

        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="bg-gradient-to-r from-emerald-700 to-emerald-600 px-5 py-6 text-white sm:px-7">
            <div className="flex items-center gap-3">
              <div className="rounded-xl bg-white/15 p-3">
                <Search size={24} />
              </div>
              <div>
                <h2 className="text-lg font-bold sm:text-xl">
                  Cek Kehadiran Siswa
                </h2>
                <p className="mt-1 text-sm text-emerald-50">
                  Masukkan NISN siswa untuk melihat informasi kehadiran dan
                  pengajuan izin.
                </p>
              </div>
            </div>
          </div>

          <form
            onSubmit={handleSearch}
            className="flex flex-col gap-3 p-5 sm:flex-row sm:items-end sm:p-7"
          >
            <div className="flex-1">
              <label
                htmlFor="nis-search"
                className="mb-2 block text-sm font-bold text-slate-700"
              >
                Nomor Induk Siswa Nasional (NISN)
              </label>
              <input
                id="nis-search"
                type="text"
                inputMode="numeric"
                autoComplete="off"
                value={nis}
                onChange={(event) => setNis(event.target.value)}
                placeholder="Masukkan NISN siswa..."
                className="w-full rounded-xl border border-slate-300 px-4 py-3.5 text-sm outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100"
              />
            </div>
            <div className="sm:w-52"><label className="mb-2 block text-sm font-bold text-slate-700">4 Digit Akhir WA Ortu</label><input type="password" inputMode="numeric" maxLength={4} value={waPin} onChange={(e) => setWaPin(e.target.value)} placeholder="Contoh: 4589" className="w-full rounded-xl border border-slate-300 px-4 py-3.5 text-sm outline-none focus:border-emerald-500" /></div>

            <button
              type="submit"
              disabled={loadingStudent}
              className="inline-flex min-h-[50px] items-center justify-center gap-2 rounded-xl bg-emerald-600 px-6 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loadingStudent ? (
                <Loader2 size={19} className="animate-spin" />
              ) : (
                <Search size={19} />
              )}
              {loadingStudent ? "Memeriksa..." : "Cek Kehadiran"}
            </button>
          </form>
        </section>

        {loadingStudent && (
          <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center shadow-sm">
            <Loader2
              size={34}
              className="mx-auto animate-spin text-emerald-600"
            />
            <p className="mt-4 text-sm font-medium text-slate-500">
              Sedang mengambil data siswa...
            </p>
          </div>
        )}

        {!loadingStudent && searched && !student && (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-8 text-center">
            <UserRound size={35} className="mx-auto text-amber-500" />
            <h3 className="mt-3 font-bold text-amber-900">
              Data Siswa Belum Ditemukan
            </h3>
            <p className="mt-1 text-sm text-amber-800">
              Silakan periksa kembali NISN yang dimasukkan.
            </p>
          </div>
        )}

        {student && !loadingStudent && (
          <>
            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="border-b border-slate-100 bg-slate-50 px-5 py-4 sm:px-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-bold text-slate-900">
                      Profil Siswa
                    </h2>
                    <p className="mt-1 text-xs text-slate-500">
                      Informasi siswa yang terdaftar di sekolah.
                    </p>
                  </div>

                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1.5 text-xs font-bold text-emerald-700">
                    <CheckCircle2 size={14} />
                    Siswa Aktif
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-5 p-5 sm:grid-cols-[auto_1fr] sm:p-6">
                <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl border-2 border-emerald-200 bg-emerald-100 text-emerald-700 shadow-xs">
                  {student.photo_url ? <img src={student.photo_url} alt={student.full_name} className="h-full w-full object-cover" /> : <UserRound size={38} />}
                </div>

                <div className="min-w-0">
                  <h3 className="break-words text-xl font-extrabold text-slate-900">
                    {student.full_name}
                  </h3>

                  {(() => {
                    const clsObj = Array.isArray(student.classes) ? student.classes[0] : student.classes;
                    const shiftIn = (clsObj?.check_in_limit || profile?.check_in_limit || "07:00:00").slice(0, 5);
                    const shiftOut = (clsObj?.check_out_start || profile?.check_out_start || "12:00:00").slice(0, 5);
                    const rawWa = (student.parent_phone || "").replace(/\D/g, "");
                    const maskedWa = rawWa.length >= 6 ? `${rawWa.slice(0, 4)}••••${rawWa.slice(-4)}` : rawWa || "Belum Diisi";
                    return (
                      <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                        <div className="rounded-xl border border-slate-200/70 bg-slate-50 p-3">
                          <p className="text-[11px] font-semibold text-slate-500">NISN</p>
                          <p className="mt-0.5 font-mono text-sm font-extrabold text-slate-800">{student.nis}</p>
                        </div>
                        <div className="rounded-xl border border-slate-200/70 bg-slate-50 p-3">
                          <p className="text-[11px] font-semibold text-slate-500">Kelas</p>
                          <p className="mt-0.5 text-sm font-extrabold text-slate-800">{getClassName(student)}</p>
                        </div>
                        <div className="rounded-xl border border-indigo-100 bg-indigo-50/70 p-3">
                          <p className="text-[11px] font-semibold text-indigo-700">Jadwal Shift Kelas</p>
                          <p className="mt-0.5 font-mono text-sm font-extrabold text-indigo-950">{shiftIn} - {shiftOut} WIB</p>
                        </div>
                        <div className="rounded-xl border border-emerald-100 bg-emerald-50/70 p-3">
                          <p className="text-[11px] font-semibold text-emerald-700">WhatsApp Orang Tua</p>
                          <p className="mt-0.5 font-mono text-xs font-extrabold text-emerald-900">{maskedWa} {rawWa ? "• Terdaftar" : ""}</p>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              </div>
            </section>

            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
                <div>
                  <h2 className="font-bold text-slate-900">
                    Status Kehadiran Hari Ini
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    {formatDate(todayDate)} · Waktu Indonesia Barat
                  </p>
                </div>

                <span
                  className={`rounded-full px-3 py-1.5 text-xs font-bold ${getAttendanceBadgeClass(
                    attendanceStatus
                  )}`}
                >
                  {attendanceStatus}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-2 sm:p-6">
                <div className="rounded-xl border border-emerald-100 bg-emerald-50 p-5">
                  <div className="flex items-center gap-3">
                    <div className="rounded-xl bg-emerald-100 p-3 text-emerald-700">
                      <Clock3 size={22} />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-emerald-800">
                        Jam Masuk
                      </p>
                      <p className="mt-1 text-2xl font-extrabold tabular-nums text-emerald-900">
                        {formatTime(todayAttendance?.check_in_time ?? null)}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-blue-100 bg-blue-50 p-5">
                  <div className="flex items-center gap-3">
                    <div className="rounded-xl bg-blue-100 p-3 text-blue-700">
                      <Clock3 size={22} />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-blue-800">
                        Jam Pulang
                      </p>
                      <p className="mt-1 text-2xl font-extrabold tabular-nums text-blue-900">
                        {formatTime(todayAttendance?.check_out_time ?? null)}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="border-t border-slate-100 bg-slate-50 px-5 py-3 sm:px-6">
                <p className="text-xs text-slate-500">
                  Status kehadiran diperbarui berdasarkan data absensi sekolah.
                </p>
              </div>
            </section>

            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
                <div>
                  <h2 className="font-bold text-slate-900">
                    Riwayat Kehadiran
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Catatan kehadiran 14 hari terakhir.
                  </p>
                </div>

                <button
                  onClick={refreshStudentData}
                  disabled={loadingLeave}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
                >
                  {loadingLeave ? (
                    <Loader2 size={15} className="animate-spin" />
                  ) : (
                    <CalendarDays size={15} />
                  )}
                  Perbarui Data
                </button>
              </div>

              {attendanceHistory.length > 0 && (
                <div className="grid grid-cols-3 gap-2.5 border-b border-slate-100 bg-slate-50/70 px-5 py-3.5 sm:px-6">
                  <div className="rounded-xl border border-emerald-200 bg-white px-3 py-2 text-center">
                    <p className="text-[11px] font-semibold text-slate-500">Tepat Waktu</p>
                    <p className="text-base font-extrabold text-emerald-700">{attendanceHistory.filter((x) => /hadir|pulang/i.test(x.status) && !/terlambat/i.test(x.status)).length} hari</p>
                  </div>
                  <div className="rounded-xl border border-amber-200 bg-white px-3 py-2 text-center">
                    <p className="text-[11px] font-semibold text-slate-500">Terlambat</p>
                    <p className="text-base font-extrabold text-amber-700">{attendanceHistory.filter((x) => /terlambat/i.test(x.status)).length} hari</p>
                  </div>
                  <div className="rounded-xl border border-blue-200 bg-white px-3 py-2 text-center">
                    <p className="text-[11px] font-semibold text-slate-500">Izin / Sakit</p>
                    <p className="text-base font-extrabold text-blue-700">{attendanceHistory.filter((x) => /izin|sakit/i.test(x.status)).length} hari</p>
                  </div>
                </div>
              )}
              {attendanceHistory.length === 0 ? (
                <div className="px-5 py-12 text-center">
                  <CalendarDays
                    size={34}
                    className="mx-auto text-slate-300"
                  />
                  <p className="mt-3 text-sm font-semibold text-slate-600">
                    Belum ada riwayat kehadiran
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    Data kehadiran akan muncul setelah siswa melakukan absensi.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[620px] text-left text-sm">
                    <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
                      <tr>
                        <th className="px-5 py-3 font-bold">Tanggal</th>
                        <th className="px-5 py-3 font-bold">Jam Masuk</th>
                        <th className="px-5 py-3 font-bold">Jam Pulang</th>
                        <th className="px-5 py-3 font-bold">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {attendanceHistory.map((log) => {
                        const rowStatus = getAttendanceLabel({
                          check_in_time: log.check_in_time,
                          check_out_time: log.check_out_time,
                          status: log.status,
                        });

                        return (
                          <tr key={log.id} className="hover:bg-slate-50">
                            <td className="whitespace-nowrap px-5 py-4 font-medium text-slate-700">
                              {formatDate(log.date)}
                            </td>
                            <td className="px-5 py-4 tabular-nums text-slate-600">
                              {formatTime(log.check_in_time)}
                            </td>
                            <td className="px-5 py-4 tabular-nums text-slate-600">
                              {formatTime(log.check_out_time)}
                            </td>
                            <td className="px-5 py-4">
                              <span
                                className={`inline-flex rounded-full px-2.5 py-1 text-xs font-bold ${getAttendanceBadgeClass(
                                  rowStatus
                                )}`}
                              >
                                {rowStatus}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="border-b border-slate-100 px-5 py-4 sm:px-6">
                <div className="flex items-center gap-3">
                  <div className="rounded-xl bg-amber-100 p-2.5 text-amber-700">
                    <FileText size={21} />
                  </div>
                  <div>
                    <h2 className="font-bold text-slate-900">
                      Pengajuan Izin / Sakit Online
                    </h2>
                    <p className="mt-1 text-xs text-slate-500">
                      Kirim pemberitahuan ketidakhadiran kepada pihak sekolah.
                    </p>
                  </div>
                </div>
              </div>

              <form
                onSubmit={handleLeaveSubmit}
                className="space-y-4 p-5 sm:p-6"
              >
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="leave-type"
                      className="mb-2 block text-sm font-semibold text-slate-700"
                    >
                      Jenis Pengajuan
                    </label>
                    <select
                      id="leave-type"
                      value={leaveForm.type}
                      onChange={(event) =>
                        setLeaveForm((previous) => ({
                          ...previous,
                          type: event.target.value as "Izin" | "Sakit",
                        }))
                      }
                      className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm outline-none transition focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100"
                    >
                      <option value="Izin">Izin</option>
                      <option value="Sakit">Sakit</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="leave-date"
                      className="mb-2 block text-sm font-semibold text-slate-700"
                    >
                      Tanggal Tidak Hadir
                    </label>
                    <input
                      id="leave-date"
                      type="date"
                      min={todayDate}
                      value={leaveForm.date}
                      onChange={(event) =>
                        setLeaveForm((previous) => ({
                          ...previous,
                          date: event.target.value,
                        }))
                      }
                      required
                      className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm outline-none transition focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="leave-reason"
                    className="mb-2 block text-sm font-semibold text-slate-700"
                  >
                    Alasan Singkat
                  </label>
                  <textarea
                    id="leave-reason"
                    value={leaveForm.reason}
                    onChange={(event) =>
                      setLeaveForm((previous) => ({
                        ...previous,
                        reason: event.target.value,
                      }))
                    }
                    rows={4}
                    maxLength={500}
                    placeholder="Tuliskan alasan izin atau sakit secara singkat..."
                    required
                    className="w-full resize-y rounded-xl border border-slate-300 px-4 py-3 text-sm outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100"
                  />
                  <p className="mt-1 text-right text-xs text-slate-400">
                    {leaveForm.reason.length}/500 karakter
                  </p>
                </div>

                <div className="rounded-xl border border-amber-100 bg-amber-50 p-3">
                  <div className="flex items-start gap-2 text-amber-800">
                    <ShieldCheck size={18} className="mt-0.5 shrink-0" />
                    <p className="text-xs leading-relaxed">
                      Pengajuan akan dikirim kepada pihak sekolah dengan status
                      awal <strong>Pending</strong> dan menunggu persetujuan
                      admin.
                    </p>
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={submittingLeave}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {submittingLeave ? (
                      <Loader2 size={18} className="animate-spin" />
                    ) : (
                      <Send size={18} />
                    )}
                    {submittingLeave
                      ? "Mengirim Pengajuan..."
                      : "Kirim Pengajuan"}
                  </button>
                </div>
              </form>
            </section>

            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="border-b border-slate-100 px-5 py-4 sm:px-6">
                <h2 className="font-bold text-slate-900">
                  Riwayat Pengajuan Izin
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Daftar pengajuan izin dan sakit yang pernah dikirim.
                </p>
              </div>

              {leaveRequests.length === 0 ? (
                <div className="px-5 py-12 text-center">
                  <HeartPulse
                    size={35}
                    className="mx-auto text-slate-300"
                  />
                  <p className="mt-3 text-sm font-semibold text-slate-600">
                    Belum ada pengajuan izin
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    Pengajuan yang dikirim akan tampil pada bagian ini.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {leaveRequests.map((request) => (
                    <div
                      key={request.id}
                      className="flex flex-col gap-3 p-5 sm:flex-row sm:items-start sm:justify-between sm:px-6"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`rounded-md px-2.5 py-1 text-xs font-bold ${
                              request.type.toLowerCase() === "sakit"
                                ? "bg-rose-100 text-rose-700"
                                : "bg-blue-100 text-blue-700"
                            }`}
                          >
                            {request.type}
                          </span>

                          <span className="text-xs font-medium text-slate-500">
                            {formatDate(request.date)}
                          </span>
                        </div>

                        <p className="mt-2 break-words text-sm leading-relaxed text-slate-700">
                          {request.reason}
                        </p>
                      </div>

                      <div className="shrink-0">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold ${getLeaveBadgeClass(
                            request.status
                          )}`}
                        >
                          {request.status.toLowerCase() === "approved" ? (
                            <CheckCircle2 size={14} />
                          ) : request.status.toLowerCase() === "rejected" ? (
                            <XCircle size={14} />
                          ) : (
                            <Clock3 size={14} />
                          )}
                          {getLeaveStatusLabel(request.status)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}

        {!student && !loadingStudent && !searched && (
          <section className="rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-14 text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
              <ShieldCheck size={32} />
            </div>
            <h2 className="mt-4 text-lg font-bold text-slate-800">
              Selamat Datang di Portal Orang Tua
            </h2>
            <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-slate-500">
              Pantau kehadiran putra-putri Anda, lihat riwayat absensi, dan
              kirim pengajuan izin atau sakit secara online melalui portal ini.
            </p>
          </section>
        )}

        <footer className="py-3 text-center">
          <p className="text-xs text-slate-400">
            © {new Date().getFullYear()} {schoolName}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Portal Informasi Kehadiran Siswa • ajay@TEKNOKARYA
          </p>
        </footer>
      </div>
    </main>
  );
}
export default function ParentPortalPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-slate-500">Memuat Portal Orang Tua...</div>}>
      <ParentPortalContent />
    </Suspense>
  );
}
