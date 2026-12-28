"use client";
import React, { useCallback, useState } from "react";
import Link from "next/link";
import {
  ShieldCheck,
  Plus,
  Upload,
  Building2,
  CheckCircle2,
  XCircle,
  Image as ImageIcon,
  RefreshCw,
  Copy,
  Check,
  Lock,
  Unlock,
  ArrowLeft,
  LogOut,
  AlertCircle,
  Eye,
  EyeOff,
} from "lucide-react";

interface School {
  id: string;
  school_code: string;
  school_name: string;
  logo_url: string | null;
  check_in_limit: string;
  valid_until: string;
  is_active: boolean;
  admin_pin?: string;
  teacher_pin?: string;
  scanner_pin?: string;
  allow_card_print?: boolean;
  allow_scanner_mode?: boolean;
}

interface AuthStatus {
  configuredViaEnv: boolean;
  claimed: boolean;
  ownerEmail: string | null;
  requiresSetup: boolean;
  supabaseConfigured: boolean;
}

const DURATIONS = [
  { val: "30", label: "30 Hari - Uji Coba / 1 Bulan" },
  { val: "180", label: "180 Hari - 1 Semester (6 Bulan)" },
  { val: "365", label: "365 Hari - 1 Tahun Ajaran" },
  { val: "1825", label: "5 Tahun - Lisensi Putus" },
];

export function SuperAdminClient({ initialStatus }: { initialStatus: AuthStatus }) {
  const [authStatus, setAuthStatus] = useState<AuthStatus>(initialStatus);
  // Bearer token held strictly in React state memory (never localStorage/sessionStorage)
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [activeEmail, setActiveEmail] = useState<string | null>(null);

  // Claim / Login form state
  const [claimEmail, setClaimEmail] = useState("");
  const [claimPassword, setClaimPassword] = useState("");
  const [claimConfirm, setClaimConfirm] = useState("");
  const [loginEmail, setLoginEmail] = useState("");
  const [pinInput, setPinInput] = useState("");
  const [showPin, setShowPin] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authSubmitting, setAuthSubmitting] = useState(false);

  // Schools panel state
  const [schools, setSchools] = useState<School[]>([]);
  const [supabaseReady, setSupabaseReady] = useState(initialStatus.supabaseConfigured);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [confirmResetId, setConfirmResetId] = useState<string | null>(null);

  const [schoolCode, setSchoolCode] = useState("");
  const [schoolName, setSchoolName] = useState("");
  const [checkInLimit, setCheckInLimit] = useState("07:00");
  const [adminPin, setAdminPin] = useState("123456");
  const [durationDays, setDurationDays] = useState("365");
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const loadStatus = useCallback(async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const res = await fetch("/api/superadmin/status", {
        cache: "no-store",
        signal: controller.signal,
      });
      const data = await res.json();
      setAuthStatus({
        configuredViaEnv: Boolean(data.configuredViaEnv),
        claimed: Boolean(data.claimed),
        ownerEmail: data.ownerEmail ?? null,
        requiresSetup: Boolean(data.requiresSetup),
        supabaseConfigured: Boolean(data.supabaseConfigured),
      });
      setSupabaseReady(Boolean(data.supabaseConfigured));
    } catch {
      // Keep last known status if refresh times out
    } finally {
      clearTimeout(timer);
    }
  }, []);

  const fetchSchools = useCallback(
    async (tokenOverride?: string) => {
      const token = tokenOverride ?? authToken;
      if (!token) return;
      setLoading(true);
      try {
        const res = await fetch("/api/superadmin/schools", {
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
        });
        const data = await res.json().catch(() => ({}));
        if (res.status === 401) {
          setAuthToken(null);
          setAuthError("Sesi Superadmin berakhir. Silakan masuk kembali.");
          return;
        }
        setSupabaseReady(data.configured !== false);
        if (res.ok && Array.isArray(data.schools)) {
          setSchools(data.schools);
        } else if (data.error) {
          setMessage({ type: "error", text: data.error });
        }
      } catch {
        setMessage({ type: "error", text: "Gagal memuat daftar sekolah." });
      } finally {
        setLoading(false);
      }
    },
    [authToken]
  );

  const handleClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthSubmitting(true);
    try {
      const res = await fetch("/api/superadmin/claim", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: claimEmail,
          password: claimPassword,
          confirmPassword: claimConfirm,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAuthError(data.error || "Gagal mengklaim akun Superadmin.");
        return;
      }
      setAuthToken(data.token);
      setActiveEmail(data.ownerEmail ?? claimEmail.trim().toLowerCase());
      setAuthStatus((prev) =>
        prev
          ? {
              ...prev,
              claimed: true,
              requiresSetup: false,
              ownerEmail: data.ownerEmail ?? claimEmail.trim().toLowerCase(),
            }
          : prev
      );
      setClaimPassword("");
      setClaimConfirm("");
      await fetchSchools(data.token);
    } catch {
      setAuthError("Koneksi gagal. Silakan coba lagi.");
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLogin = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setAuthError(null);
    const formData = new FormData(e.currentTarget);
    const submittedEmail = String(formData.get("email") ?? loginEmail).trim();
    const submittedPin = String(formData.get("password") ?? pinInput);
    if (!submittedPin.trim()) {
      setAuthError("Password / PIN Pengelola wajib diisi.");
      return;
    }
    setAuthSubmitting(true);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
      const res = await fetch("/api/superadmin/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          email: submittedEmail || undefined,
          password: submittedPin,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAuthError(
          data.error ||
            `Login gagal (kode ${res.status}). Pastikan email dan PIN sesuai Settings → Secrets.`
        );
        return;
      }
      if (!data.token) {
        setAuthError("Server tidak mengembalikan token sesi. Silakan coba lagi.");
        return;
      }
      setAuthToken(data.token);
      setActiveEmail(data.ownerEmail ?? (submittedEmail.toLowerCase() || null));
      setPinInput("");
      await fetchSchools(data.token);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        setAuthError("Waktu tunggu server habis. Silakan coba lagi.");
      } else {
        setAuthError("Koneksi gagal. Pastikan server berjalan lalu coba lagi.");
      }
    } finally {
      clearTimeout(timer);
      setAuthSubmitting(false);
    }
  };

  const handleLogout = () => {
    setAuthToken(null);
    setSchools([]);
    setMessage(null);
    setAuthError(null);
    loadStatus();
  };

  const copyLink = (key: string, path: string) => {
    navigator.clipboard.writeText(`${window.location.origin}${path}`);
    setCopiedCode(key);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setLogoFile(file);
      setLogoPreview(URL.createObjectURL(file));
    }
  };

  const handleCreateSchool = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authToken) return;
    setMessage(null);
    const cleanCode = schoolCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (!cleanCode || !schoolName.trim()) {
      setMessage({ type: "error", text: "Kode Token dan Nama Sekolah wajib diisi." });
      return;
    }
    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append("school_code", cleanCode);
      formData.append("school_name", schoolName.trim());
      formData.append("check_in_limit", checkInLimit);
      formData.append("admin_pin", adminPin.trim() || "123456");
      formData.append("duration_days", durationDays);
      if (logoFile) formData.append("logo", logoFile);

      const res = await fetch("/api/superadmin/schools", {
        method: "POST",
        headers: { Authorization: `Bearer ${authToken}` },
        body: formData,
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) {
        setAuthToken(null);
        setAuthError("Sesi Superadmin berakhir. Silakan masuk kembali.");
        return;
      }
      if (!res.ok) throw new Error(data.error || "Terjadi kesalahan.");
      setMessage({
        type: "success",
        text: data.message || `Sekolah ${schoolName.toUpperCase()} (${cleanCode}) berhasil diterbitkan!`,
      });
      setSchoolCode("");
      setSchoolName("");
      setLogoFile(null);
      setLogoPreview(null);
      await fetchSchools();
    } catch (err: unknown) {
      const text = err instanceof Error ? err.message : "Terjadi kesalahan.";
      setMessage({ type: "error", text });
    } finally {
      setSubmitting(false);
    }
  };

  const toggleStatus = async (school: School) => {
    if (!authToken) return;
    setMessage(null);
    const res = await fetch("/api/superadmin/schools", {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({
        id: school.id,
        action: "toggle_status",
        is_active: !school.is_active,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401) {
      setAuthToken(null);
      setAuthError("Sesi Superadmin berakhir. Silakan masuk kembali.");
      return;
    }
    if (!res.ok) {
      setMessage({ type: "error", text: data.error || "Gagal memperbarui status sekolah." });
      return;
    }
    await fetchSchools();
  };

  const toggleFeature = async (
    school: School,
    field: "allow_card_print" | "allow_scanner_mode"
  ) => {
    if (!authToken) return;
    setMessage(null);
    const nextVal = !school[field];
    const res = await fetch("/api/superadmin/schools", {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({
        id: school.id,
        action: "toggle_feature",
        field,
        value: nextVal,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401) {
      setAuthToken(null);
      setAuthError("Sesi Superadmin berakhir. Silakan masuk kembali.");
      return;
    }
    if (!res.ok) {
      setMessage({
        type: "error",
        text: data.error || "Gagal menyimpan pengaturan fitur ke database.",
      });
      return;
    }
    setSchools((prev) =>
      prev.map((x) => (x.id === school.id ? { ...x, [field]: nextVal } : x))
    );
  };

  const resetPins = async (s: School) => {
    if (!authToken) return;
    setMessage(null);
    const res = await fetch("/api/superadmin/schools", {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ id: s.id, action: "reset_pins" }),
    });
    const data = await res.json().catch(() => ({}));
    setConfirmResetId(null);
    if (res.status === 401) {
      setAuthToken(null);
      setAuthError("Sesi Superadmin berakhir. Silakan masuk kembali.");
      return;
    }
    if (!res.ok) {
      setMessage({ type: "error", text: data.error || "Gagal mereset PIN sekolah." });
      return;
    }
    setSchools((prev) =>
      prev.map((x) =>
        x.id === s.id
          ? { ...x, admin_pin: "123456", teacher_pin: "234567", scanner_pin: "345678" }
          : x
      )
    );
    setMessage({
      type: "success",
      text: `PIN ${s.school_name} berhasil direset ke default (123456 / 234567 / 345678).`,
    });
  };

  if (!authToken) {
    const isSetupMode = Boolean(authStatus?.requiresSetup);

    return (
      <main className="min-h-screen bg-[#F8F7F4] text-[#18181B] flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-md bg-white border border-[#E4E4E7] rounded-lg p-6 sm:p-8 space-y-6">
          <div className="border-b border-[#E4E4E7] pb-5 space-y-2">
            <div className="flex items-center gap-2 text-[#0F5132]">
              <ShieldCheck className="w-5 h-5 shrink-0" />
              <span className="text-xs font-semibold tracking-wider uppercase">
                TEKNOKARYA · Panel Pengelola
              </span>
            </div>
            <h1 className="text-2xl font-serif font-bold text-[#18181B] leading-tight">
              {isSetupMode
                ? "Klaim Akun Superadmin Pertama"
                : "Aktivator Lisensi Sekolah"}
            </h1>
            <p className="text-sm text-[#52525B] leading-relaxed">
              {isSetupMode
                ? "Belum ada Superadmin terdaftar pada instance ini. Tetapkan email dan password Anda untuk mengklaim hak akses pemilik."
                : authStatus?.configuredViaEnv
                  ? "Masuk menggunakan kredensial Superadmin yang dikonfigurasi pada server."
                  : `Masuk sebagai Superadmin${authStatus?.ownerEmail ? ` (${authStatus.ownerEmail})` : ""}.`}
            </p>
          </div>

          {authError && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-md border border-rose-200 bg-rose-50 text-rose-800 text-xs leading-relaxed">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{authError}</span>
            </div>
          )}

          {isSetupMode ? (
            <form onSubmit={handleClaim} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-[#52525B] mb-1.5">
                  Email Superadmin
                </label>
                <input
                  type="email"
                  value={claimEmail}
                  onChange={(e) => setClaimEmail(e.target.value)}
                  placeholder="nama@domain.com"
                  className="w-full px-3.5 py-2.5 rounded-md bg-white border border-[#D4D4D8] text-sm text-[#18181B] focus:border-[#0F5132] focus:outline-none transition-colors duration-200"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-[#52525B] mb-1.5">
                  Password Superadmin (min. 8 karakter)
                </label>
                <input
                  type="password"
                  value={claimPassword}
                  onChange={(e) => setClaimPassword(e.target.value)}
                  placeholder="Buat password yang kuat"
                  minLength={8}
                  className="w-full px-3.5 py-2.5 rounded-md bg-white border border-[#D4D4D8] text-sm text-[#18181B] focus:border-[#0F5132] focus:outline-none transition-colors duration-200"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-[#52525B] mb-1.5">
                  Konfirmasi Password
                </label>
                <input
                  type="password"
                  value={claimConfirm}
                  onChange={(e) => setClaimConfirm(e.target.value)}
                  placeholder="Ulangi password"
                  minLength={8}
                  className="w-full px-3.5 py-2.5 rounded-md bg-white border border-[#D4D4D8] text-sm text-[#18181B] focus:border-[#0F5132] focus:outline-none transition-colors duration-200"
                  required
                />
              </div>
              <button
                type="submit"
                disabled={authSubmitting}
                className="w-full py-2.5 rounded-md bg-[#0F5132] hover:bg-[#0B3D26] disabled:opacity-60 text-white text-sm font-semibold transition-colors duration-200"
              >
                {authSubmitting ? "Menyimpan..." : "Aktifkan & Masuk sebagai Superadmin"}
              </button>
              <p className="text-[11px] text-[#71717A] leading-relaxed">
                Catatan: Setelah diklaim, formulir ini terkunci otomatis. Untuk produksi, tetapkan <span className="font-mono">SUPERADMIN_PIN</span> dan <span className="font-mono">SUPERADMIN_EMAIL</span> di pengaturan environment server.
              </p>
            </form>
          ) : (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-[#52525B] mb-1.5">
                  Email Superadmin {authStatus?.ownerEmail ? "*" : "(Opsional)"}
                </label>
                <input
                  type="email"
                  name="email"
                  autoComplete="username"
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder={authStatus?.ownerEmail || "Email pemilik (bila diatur)"}
                  required={Boolean(authStatus?.ownerEmail)}
                  className="w-full px-3.5 py-2.5 rounded-md bg-white border border-[#D4D4D8] text-sm text-[#18181B] focus:border-[#0F5132] focus:outline-none transition-colors duration-200"
                />
                {authStatus?.ownerEmail && (
                  <p className="mt-1 text-[11px] text-[#71717A]">
                    Wajib diisi sesuai <span className="font-mono">SUPERADMIN_EMAIL</span> ({authStatus.ownerEmail}).
                  </p>
                )}
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-[#52525B] mb-1.5">
                  Password / PIN Pengelola *
                </label>
                <div className="relative">
                  <input
                    type={showPin ? "text" : "password"}
                    name="password"
                    autoComplete="current-password"
                    value={pinInput}
                    onChange={(e) => setPinInput(e.target.value)}
                    placeholder="Masukkan Password / PIN Pengelola"
                    className="w-full pl-3.5 pr-10 py-2.5 rounded-md bg-white border border-[#D4D4D8] text-sm text-[#18181B] focus:border-[#0F5132] focus:outline-none transition-colors duration-200"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPin((v) => !v)}
                    aria-label={showPin ? "Sembunyikan password" : "Tampilkan password"}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#71717A] hover:text-[#18181B] p-1"
                  >
                    {showPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              <button
                type="submit"
                disabled={authSubmitting}
                className="w-full py-2.5 rounded-md bg-[#0F5132] hover:bg-[#0B3D26] disabled:opacity-60 text-white text-sm font-semibold transition-colors duration-200"
              >
                {authSubmitting ? "Memverifikasi..." : "Buka Panel Pengelola"}
              </button>
            </form>
          )}

          <div className="pt-2 border-t border-[#E4E4E7] flex items-center justify-between text-xs">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-[#52525B] hover:text-[#0F5132] transition-colors duration-200"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Kembali ke Beranda
            </Link>
            <span className="text-[#A1A1AA]">ajay@TEKNOKARYA</span>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#F8F7F4] text-[#18181B] px-4 py-6 sm:px-6 md:px-10 md:py-10">
      <div className="max-w-5xl mx-auto space-y-8">
        <header className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#D4D4D8] pb-6">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold tracking-wider uppercase text-[#0F5132]">
              TEKNOKARYA · Sistem Absensi Multi-Sekolah
            </p>
            <h1 className="text-2xl md:text-3xl font-serif font-bold text-[#18181B]">
              Panel Pengelola Lisensi dan Token Sekolah
            </h1>
            {activeEmail && (
              <p className="text-xs text-[#52525B]">
                Masuk sebagai Superadmin: <span className="font-semibold text-[#18181B]">{activeEmail}</span>
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-white border border-[#D4D4D8] hover:border-[#0F5132] text-xs font-semibold text-[#18181B] transition-colors duration-200"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Beranda
            </Link>
            <button
              type="button"
              onClick={() => fetchSchools()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-white border border-[#D4D4D8] hover:border-[#0F5132] text-xs font-semibold text-[#18181B] transition-colors duration-200"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} /> Muat Ulang Data
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-white border border-rose-200 hover:bg-rose-50 text-xs font-semibold text-rose-700 transition-colors duration-200"
            >
              <LogOut className="w-3.5 h-3.5" /> Keluar
            </button>
          </div>
        </header>

        {!supabaseReady && (
          <div className="flex items-start gap-3 p-4 rounded-md border border-[#B45309]/30 bg-amber-50/70 text-[#78350F] text-sm leading-relaxed">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-[#B45309]" />
            <div className="space-y-1">
              <p className="font-semibold">Database Supabase belum terhubung</p>
              <p className="text-xs">
                Anda sudah berhasil masuk sebagai Superadmin, namun penyimpanan sekolah memerlukan variabel <span className="font-mono">NEXT_PUBLIC_SUPABASE_URL</span> dan <span className="font-mono">NEXT_PUBLIC_SUPABASE_ANON_KEY</span> pada pengaturan environment proyek.
              </p>
            </div>
          </div>
        )}

        <form
          onSubmit={handleCreateSchool}
          className="bg-white border border-[#E4E4E7] rounded-lg p-5 sm:p-6 space-y-6"
        >
          <div className="flex items-center gap-2 border-b border-[#E4E4E7] pb-4">
            <Plus className="w-5 h-5 text-[#0F5132]" />
            <h2 className="text-lg font-serif font-bold text-[#18181B]">
              Terbitkan Token dan Profil Sekolah Pembeli
            </h2>
          </div>

          {message && (
            <div
              className={`p-3.5 rounded-md border text-sm font-medium ${
                message.type === "success"
                  ? "bg-emerald-50 border-emerald-200 text-[#0F5132]"
                  : "bg-rose-50 border-rose-200 text-rose-800"
              }`}
            >
              {message.text}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-[#52525B] mb-1.5">
                Kode Token Sekolah (Unik)
              </label>
              <input
                type="text"
                value={schoolCode}
                onChange={(e) => setSchoolCode(e.target.value)}
                placeholder="Contoh: SMAN1BDG atau SDNP1"
                className="w-full px-3.5 py-2.5 rounded-md bg-white border border-[#D4D4D8] text-sm text-[#18181B] uppercase focus:border-[#0F5132] focus:outline-none transition-colors duration-200"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-[#52525B] mb-1.5">
                Nama Resmi Sekolah
              </label>
              <input
                type="text"
                value={schoolName}
                onChange={(e) => setSchoolName(e.target.value)}
                placeholder="Contoh: SDN PASIRHUNI 1"
                className="w-full px-3.5 py-2.5 rounded-md bg-white border border-[#D4D4D8] text-sm text-[#18181B] focus:border-[#0F5132] focus:outline-none transition-colors duration-200"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-[#52525B] mb-1.5">
                PIN Operator Sekolah
              </label>
              <input
                type="text"
                value={adminPin}
                onChange={(e) => setAdminPin(e.target.value)}
                placeholder="Contoh: 123456"
                className="w-full px-3.5 py-2.5 rounded-md bg-white border border-[#D4D4D8] text-sm font-mono text-[#18181B] focus:border-[#0F5132] focus:outline-none transition-colors duration-200"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-[#52525B] mb-1.5">
                Batas Jam Masuk (WIB)
              </label>
              <input
                type="time"
                value={checkInLimit}
                onChange={(e) => setCheckInLimit(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-md bg-white border border-[#D4D4D8] text-sm text-[#18181B] focus:border-[#0F5132] focus:outline-none transition-colors duration-200"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-[#52525B] mb-1.5">
                Masa Aktif Lisensi
              </label>
              <select
                value={durationDays}
                onChange={(e) => setDurationDays(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-md bg-white border border-[#D4D4D8] text-sm text-[#18181B] focus:border-[#0F5132] focus:outline-none transition-colors duration-200"
              >
                {DURATIONS.map((d) => (
                  <option key={d.val} value={d.val}>
                    {d.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="border border-dashed border-[#D4D4D8] rounded-md p-4 bg-[#F8F7F4] flex flex-col sm:flex-row items-center gap-4">
            <div className="w-16 h-16 rounded-md bg-white border border-[#E4E4E7] flex items-center justify-center overflow-hidden shrink-0">
              {logoPreview ? (
                <img src={logoPreview} alt="Preview" className="w-full h-full object-contain" />
              ) : (
                <ImageIcon className="w-7 h-7 text-[#A1A1AA]" />
              )}
            </div>
            <div className="flex-1 text-center sm:text-left">
              <p className="text-sm font-semibold text-[#18181B]">
                Upload Logo Sekolah (PNG / JPG / WEBP)
              </p>
              <p className="text-xs text-[#52525B] mt-0.5">
                Logo otomatis tersimpan ke cloud (maks. 2 MB) dan muncul di tampilan sekolah pembeli.
              </p>
            </div>
            <label className="cursor-pointer inline-flex items-center gap-2 px-4 py-2 rounded-md bg-white border border-[#D4D4D8] hover:border-[#0F5132] text-xs font-semibold text-[#18181B] transition-colors duration-200">
              <Upload className="w-4 h-4 text-[#0F5132]" /> Pilih File Logo
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full sm:w-auto px-6 py-2.5 rounded-md bg-[#0F5132] hover:bg-[#0B3D26] disabled:opacity-50 text-sm font-semibold text-white transition-colors duration-200"
          >
            {submitting ? "Menyimpan dan Mengunggah Logo..." : "Terbitkan Lisensi Sekolah"}
          </button>
        </form>

        <section className="bg-white border border-[#E4E4E7] rounded-lg overflow-hidden">
          <div className="px-5 py-4 sm:px-6 border-b border-[#E4E4E7] flex items-center gap-2">
            <Building2 className="w-5 h-5 text-[#0F5132]" />
            <h2 className="text-lg font-serif font-bold text-[#18181B]">
              Daftar Sekolah dan Token Aktif ({schools.length})
            </h2>
          </div>

          {schools.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#71717A]">
              {supabaseReady
                ? "Belum ada sekolah terdaftar."
                : "Hubungkan database Supabase untuk menampilkan dan mengelola daftar sekolah."}
            </div>
          ) : (
            <div className="divide-y divide-[#E4E4E7]">
              {schools.map((s) => (
                <div
                  key={s.id}
                  className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-[#F8F7F4]/70 transition-colors duration-200"
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    {s.logo_url ? (
                      <img
                        src={s.logo_url}
                        alt={s.school_name}
                        className="w-12 h-12 rounded-md object-contain bg-white border border-[#E4E4E7] p-1 shrink-0"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-md bg-[#F8F7F4] border border-[#E4E4E7] flex items-center justify-center text-xs font-bold text-[#52525B] shrink-0">
                        {s.school_code.slice(0, 3)}
                      </div>
                    )}
                    <div className="min-w-0 space-y-2">
                      <div>
                        <p className="font-bold text-[#18181B] break-words">{s.school_name}</p>
                        <p className="text-xs text-[#52525B] leading-relaxed">
                          Token:{" "}
                          <span className="font-mono font-semibold text-[#0F5132]">
                            {s.school_code}
                          </span>{" "}
                          · Masuk: {(s.check_in_limit || "07:00").slice(0, 5)} WIB · Berlaku s/d:{" "}
                          {s.valid_until || "-"} · PIN Admin/Guru/Scan:{" "}
                          <span className="font-mono font-semibold text-[#B45309]">
                            {s.admin_pin || "123456"} / {s.teacher_pin || "234567"} /{" "}
                            {s.scanner_pin || "345678"}
                          </span>
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => toggleFeature(s, "allow_card_print")}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded border text-xs font-semibold transition-colors duration-200 ${
                            s.allow_card_print
                              ? "bg-emerald-50 border-emerald-300 text-[#0F5132]"
                              : "bg-[#F8F7F4] border-[#D4D4D8] text-[#52525B] hover:border-[#0F5132]"
                          }`}
                        >
                          {s.allow_card_print ? (
                            <>
                              <Unlock className="w-3.5 h-3.5" /> Cetak Kartu: DIIZINKAN
                            </>
                          ) : (
                            <>
                              <Lock className="w-3.5 h-3.5" /> Cetak Kartu: TERKUNCI
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleFeature(s, "allow_scanner_mode")}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded border text-xs font-semibold transition-colors duration-200 ${
                            s.allow_scanner_mode
                              ? "bg-emerald-50 border-emerald-300 text-[#0F5132]"
                              : "bg-[#F8F7F4] border-[#D4D4D8] text-[#52525B] hover:border-[#0F5132]"
                          }`}
                        >
                          {s.allow_scanner_mode ? (
                            <>
                              <Unlock className="w-3.5 h-3.5" /> Scanner & Kamera: DIIZINKAN
                            </>
                          ) : (
                            <>
                              <Lock className="w-3.5 h-3.5" /> Scanner & Kamera: TERKUNCI
                            </>
                          )}
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {[
                          {
                            k: `${s.school_code}-adm`,
                            label: "Link Admin TU",
                            path: `/admin/students?sekolah=${s.school_code}`,
                          },
                          {
                            k: `${s.school_code}-gru`,
                            label: "Link Guru",
                            path: `/dashboard?sekolah=${s.school_code}`,
                          },
                          {
                            k: `${s.school_code}-scn`,
                            label: "Link Kiosk Scan",
                            path: `/scan?sekolah=${s.school_code}`,
                          },
                          {
                            k: `${s.school_code}-ort`,
                            label: "Link Portal Ortu",
                            path: `/ortu?sekolah=${s.school_code}`,
                          },
                        ].map((item) => (
                          <button
                            key={item.k}
                            type="button"
                            onClick={() => copyLink(item.k, item.path)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-white hover:bg-[#F8F7F4] border border-[#D4D4D8] text-[#0F5132] text-xs font-medium transition-colors duration-200"
                          >
                            {copiedCode === item.k ? (
                              <>
                                <Check className="w-3.5 h-3.5" /> {item.label} Tersalin
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" /> {item.label}
                              </>
                            )}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {s.is_active ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded border text-xs font-semibold bg-emerald-50 text-[#0F5132] border-emerald-200">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Aktif
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded border text-xs font-semibold bg-rose-50 text-rose-700 border-rose-200">
                        <XCircle className="w-3.5 h-3.5" /> Nonaktif
                      </span>
                    )}

                    {confirmResetId === s.id ? (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => resetPins(s)}
                          className="px-2.5 py-1.5 rounded bg-[#B45309] hover:bg-[#92400E] text-xs font-semibold text-white transition-colors duration-200"
                        >
                          Ya, Reset
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmResetId(null)}
                          className="px-2.5 py-1.5 rounded bg-white border border-[#D4D4D8] text-xs font-medium text-[#52525B]"
                        >
                          Batal
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmResetId(s.id)}
                        className="px-3 py-1.5 rounded bg-amber-50 hover:bg-amber-100 border border-[#B45309]/30 text-xs font-semibold text-[#B45309] transition-colors duration-200"
                      >
                        Reset PIN
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => toggleStatus(s)}
                      className="px-3 py-1.5 rounded bg-white hover:bg-[#F8F7F4] border border-[#D4D4D8] text-xs font-semibold text-[#18181B] transition-colors duration-200"
                    >
                      {s.is_active ? "Cabut Akses" : "Aktifkan"}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}