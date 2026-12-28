"use client";
import { CameraBarcodeScanner } from "@/components/CameraBarcodeScanner";
import { ManualStudentSearch } from "@/components/ManualStudentSearch";
import { RolePinGate, clearSchoolSession } from "@/components/RolePinGate";
import { AdminQuickNav } from "@/components/AdminQuickNav";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { getSchoolProfile, SchoolProfile } from "@/lib/school";
import {
  ScanBarcode,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Clock,
  User,
  IdCard,
  GraduationCap,
  School,
  Loader2,
  Lock,
  Unlock,
  MessageCircle,
} from "lucide-react";
const DEV_WA = process.env.NEXT_PUBLIC_DEVELOPER_WA || "6287810945837";

type StatusType = "SUCCESS" | "WARNING" | "ERROR";

interface Student {
  name: string;
  nis: string;
  class_name: string;
  photo_url?: string | null;
}

interface AttendanceResponse {
  success: boolean;
  status_type: StatusType;
  action?: string;
  student?: Student;
  time?: string;
  status_label?: string;
  message: string;
}

interface ScanResult {
  status_type: StatusType;
  action?: string;
  student?: Student;
  time: string;
  status_label: string;
  message: string;
}

function ScanContent() {
  const searchParams = useSearchParams();
  const schoolParam = searchParams.get("sekolah");
  const schoolCode = (schoolParam || "KNF").trim().toUpperCase();
  const [profile, setProfile] = useState<SchoolProfile | null>(null);
  const schoolName = profile?.school_name || "Memuat Sekolah...";
  useEffect(() => { getSchoolProfile(schoolParam).then(setProfile); }, [schoolParam]);
  useEffect(() => {
    let alive = true;
    const syncCache = async () => {
      try {
        const res = await fetch("/api/attendance/preload?sekolah=" + encodeURIComponent(schoolCode));
        const d = await res.json();
        if (!alive || !Array.isArray(d.students)) return;
        const m = new Map<string, any>();
        for (const st of d.students) {
          if (st.nis) m.set(st.nis.toUpperCase(), st);
          if (st.token) m.set(st.token.toUpperCase(), st);
        }
        cacheRef.current = { school: d.school, map: m, logs: d.logs || {}, loaded: true };
      } catch {}
      while (queueRef.current.length > 0 && navigator.onLine) {
        const item = queueRef.current[0];
        try {
          const r = await fetch("/api/attendance/scan", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ barcode_token: item.token, school_code: schoolCode, scan_mode: item.mode, early_reason: item.reason || "" }) });
          if (r.ok || r.status < 500) queueRef.current.shift(); else break;
        } catch { break; }
      }
    };
    syncCache();
    const iv = setInterval(syncCache, 120000);
    window.addEventListener("online", syncCache);
    return () => { alive = false; clearInterval(iv); window.removeEventListener("online", syncCache); };
  }, [schoolCode]);

  const inputRef = useRef<HTMLInputElement>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const processingRef = useRef(false);
  const cacheRef = useRef<{ school: any; map: Map<string, any>; logs: Record<string, { in?: string; out?: string }>; loaded: boolean }>({ school: null, map: new Map(), logs: {}, loaded: false });
  const queueRef = useRef<{ token: string; mode: string; reason?: string }[]>([]);

  const [barcode, setBarcode] = useState("");
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [scanMode, setScanMode] = useState<"auto" | "in_only" | "early_out">("auto");
  const [earlyReason, setEarlyReason] = useState("Rapat Dewan Guru");
  const [askEarlyModal, setAskEarlyModal] = useState(false);
  const [inputMethod, setInputMethod] = useState<"usb" | "camera" | "manual">("manual");
  const [devScanOpen, setDevScanOpen] = useState(false);
  const [askScanPin, setAskScanPin] = useState(false);
  const [scanPinVal, setScanPinVal] = useState("");
  const scannerAllowed = Boolean(profile?.allow_scanner_mode || devScanOpen);
  useEffect(() => { if (profile?.allow_scanner_mode) setInputMethod("usb"); }, [profile?.allow_scanner_mode]);
  const [currentTime, setCurrentTime] = useState("--:--:--");
  const [currentDate, setCurrentDate] = useState("");
  const [scanResult, setScanResult] = useState<ScanResult | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  // Jam digital WIB real-time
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

      setCurrentDate(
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

  // Audio Context
  const getAudioContext = useCallback(() => {
    if (typeof window === "undefined") return null;

    if (!audioContextRef.current) {
      const AudioContextClass =
        window.AudioContext ||
        (window as typeof window & {
          webkitAudioContext?: typeof AudioContext;
        }).webkitAudioContext;

      if (!AudioContextClass) return null;

      audioContextRef.current = new AudioContextClass();
    }

    return audioContextRef.current;
  }, []);

  // Membuat nada beep menggunakan Web Audio API
  const playTone = useCallback(
    (
      frequency: number,
      duration: number,
      delay: number = 0,
      volume: number = 0.15
    ) => {
      const audioContext = getAudioContext();

      if (!audioContext) return;

      const play = () => {
        const oscillator = audioContext.createOscillator();
        const gainNode = audioContext.createGain();

        oscillator.type = "sine";
        oscillator.frequency.setValueAtTime(
          frequency,
          audioContext.currentTime + delay
        );

        gainNode.gain.setValueAtTime(
          0,
          audioContext.currentTime + delay
        );

        gainNode.gain.linearRampToValueAtTime(
          volume,
          audioContext.currentTime + delay + 0.015
        );

        gainNode.gain.setValueAtTime(
          volume,
          audioContext.currentTime + delay + duration - 0.025
        );

        gainNode.gain.linearRampToValueAtTime(
          0,
          audioContext.currentTime + delay + duration
        );

        oscillator.connect(gainNode);
        gainNode.connect(audioContext.destination);

        oscillator.start(audioContext.currentTime + delay);
        oscillator.stop(
          audioContext.currentTime + delay + duration
        );
      };

      if (audioContext.state === "suspended") {
        audioContext.resume().then(play).catch(console.error);
      } else {
        play();
      }
    },
    [getAudioContext]
  );

  const playBeep = useCallback(
    (status: StatusType) => {
      switch (status) {
        case "SUCCESS":
          playTone(880, 0.2);
          break;

        case "WARNING":
          playTone(440, 0.15, 0);
          playTone(440, 0.15, 0.25);
          break;

        case "ERROR":
          playTone(220, 0.4);
          break;
      }
    },
    [playTone]
  );

  // Fokus otomatis ke input scanner
  const focusScanner = useCallback(() => {
    if (processingRef.current) return;

    requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
  }, []);

  useEffect(() => {
    const handleGlobalClick = () => {
      focusScanner();
    };

    const handleWindowFocus = () => {
      focusScanner();
    };

    document.addEventListener("click", handleGlobalClick);
    window.addEventListener("focus", handleWindowFocus);

    focusScanner();

    return () => {
      document.removeEventListener("click", handleGlobalClick);
      window.removeEventListener("focus", handleWindowFocus);
    };
  }, [focusScanner]);

  // Kembali ke standby setelah 3.5 detik
  useEffect(() => {
    if (!scanResult) return;

    const timeout = setTimeout(() => {
      setScanResult(null);
      setBarcode("");
      processingRef.current = false;
      setIsProcessing(false);

      requestAnimationFrame(() => {
        inputRef.current?.focus();
      });
    }, 900);

    return () => clearTimeout(timeout);
  }, [scanResult]);

  const formatSpokenName = (raw: string) => {
  const dict: Record<string, string> = { a: "Ahmad", m: "Muhammad", muh: "Muhammad", moh: "Muhammad", md: "Muhammad", abd: "Abdul", rd: "Raden", st: "Siti", tb: "Tubagus", ny: "Nyimas", kh: "Kiai Haji", h: "Haji", hj: "Hajah" };
  return raw.replace(/['’"()]/g, " ").trim().split(/\s+/).map((w, i) => {
    const c = w.replace(/\.$/, "").toLowerCase();
    if ((i === 0 || w.endsWith(".")) && dict[c]) return dict[c];
    return c.charAt(0).toUpperCase() + c.slice(1);
  }).join(" ");
};
  const speakScanResult = useCallback((res: ScanResult) => {
    if (!voiceEnabled || typeof window === "undefined" || !("speechSynthesis" in window)) return;
    if (!res.student?.name || res.status_type === "ERROR") return;
    try {
      window.speechSynthesis.cancel();
      const fullText = `${res.action || ""} ${res.status_label || ""} ${res.message || ""}`;
      const statusText =
        /completed|lengkap|selesai/i.test(fullText) ? "absen hari ini sudah lengkap" :
        /sudah absen|sudah masuk/i.test(fullText) ? "sudah absen" :
        /belum waktunya pulang|belum pulang/i.test(fullText) ? "belum waktunya pulang" :
        /belum absen masuk|belum masuk/i.test(fullText) ? "belum absen masuk" :
        /pulang awal/i.test(fullText) ? "pulang awal" :
        /pulang/i.test(fullText) ? "pulang" :
        /terlambat/i.test(fullText) ? "terlambat" : "masuk";
      const utter = new SpeechSynthesisUtterance(`${formatSpokenName(res.student.name)}, ${statusText}`);
      utter.lang = "id-ID";
      utter.rate = 1.28;
      utter.pitch = 1.05;
      window.speechSynthesis.speak(utter);
    } catch {}
  }, [voiceEnabled]);

  const processToken = useCallback(async (raw: string) => {
    const barcodeToken = raw.replace(/[\r\n\t]+/g, "").trim();
    if (!barcodeToken || processingRef.current) return;
    processingRef.current = true;
    setBarcode("");

    const now = new Date();
    const wibTime = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).format(now);
    const toSec = (t: string) => { const [h, m, sec] = t.split(":").map(Number); return h * 3600 + m * 60 + (sec || 0); };

    const c = cacheRef.current;
    const st = c.loaded ? c.map.get(barcodeToken.toUpperCase()) : null;
    if (st && c.school && c.school.is_active !== false) {
      const info = { name: st.name, nis: st.nis, class_name: st.class_name, photo_url: st.photo_url };
      const log = c.logs[st.id];
      let instantRes: ScanResult;
      let shouldSync = false;

      if (!log?.in && scanMode === "early_out") {
        instantRes = { status_type: "WARNING", action: "COOLDOWN", student: info, time: wibTime, status_label: "Belum Masuk", message: "Siswa Belum Absen Masuk Hari Ini" };
      } else if (!log?.in) {
        const late = toSec(wibTime) > toSec(st.check_in_limit || "07:00:00");
        c.logs[st.id] = { in: wibTime };
        shouldSync = true;
        instantRes = { status_type: late ? "WARNING" : "SUCCESS", action: "CHECK_IN", student: info, time: wibTime, status_label: late ? "Terlambat" : "Hadir", message: late ? "Absen Masuk (Terlambat)" : "Absen Masuk Berhasil" };
      } else if (!log.out) {
        const outStart = st.check_out_start || c.school.check_out_start || "12:00:00";
        if (c.school.enable_checkout === false) instantRes = { status_type: "WARNING", action: "COOLDOWN", student: info, time: wibTime, status_label: "Sudah Masuk", message: "Sudah Absen Masuk (Mode Masuk Saja)" };
        else if (scanMode === "in_only") instantRes = { status_type: "WARNING", action: "COOLDOWN", student: info, time: wibTime, status_label: "Sudah Absen", message: `Siswa Sudah Absen Masuk (Pukul ${log.in.slice(0, 5)} WIB)` };
        else if (scanMode !== "early_out" && toSec(wibTime) < toSec(outStart)) instantRes = { status_type: "WARNING", action: "COOLDOWN", student: info, time: wibTime, status_label: "Belum Pulang", message: `Belum Waktunya Pulang (Jadwal ${st.class_name}: Mulai ${outStart.slice(0, 5)} WIB)` };
        else {
          c.logs[st.id] = { ...log, out: wibTime };
          shouldSync = true;
          instantRes = { status_type: "SUCCESS", action: "CHECK_OUT", student: info, time: wibTime, status_label: scanMode === "early_out" ? "Pulang Awal" : "Pulang", message: scanMode === "early_out" ? `Pulang Awal Resmi (${earlyReason})` : "Absen Pulang Berhasil" };
        }
      } else {
        instantRes = { status_type: "WARNING", action: "COMPLETED", student: info, time: wibTime, status_label: "Selesai", message: "Absensi Hari Ini Sudah Lengkap" };
      }

      setScanResult(instantRes);
      playBeep(instantRes.status_type);
      speakScanResult(instantRes);

      if (shouldSync) {
        fetch("/api/attendance/scan", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ barcode_token: barcodeToken, school_code: schoolCode, scan_mode: scanMode, early_reason: scanMode === "early_out" ? earlyReason : "" }) })
          .catch(() => { queueRef.current.push({ token: barcodeToken, mode: scanMode, reason: scanMode === "early_out" ? earlyReason : "" }); });
      }
      return;
    }

    setIsProcessing(true);
    playTone(1100, 0.08, 0, 0.12);
    try {
      const response = await fetch("/api/attendance/scan", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ barcode_token: barcodeToken, school_code: schoolCode, scan_mode: scanMode, early_reason: scanMode === "early_out" ? earlyReason : "" }) });
      const data: AttendanceResponse = await response.json();
      const result: ScanResult = { status_type: data.status_type || "ERROR", action: data.action, student: data.student, time: data.time || wibTime, status_label: data.status_label || "Error", message: data.message || "Terjadi kesalahan" };
      setScanResult(result);
      playBeep(result.status_type);
      speakScanResult(result);
    } catch {
      setScanResult({ status_type: "ERROR", time: currentTime, status_label: "Error", message: "Tidak dapat terhubung ke server" });
      playBeep("ERROR");
    }
  }, [schoolCode, scanMode, earlyReason, currentTime, playTone, playBeep, speakScanResult]);
  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => { e.preventDefault(); if (!scannerAllowed) { setBarcode(""); alert("Mode Pemindai Barcode terkunci. Hubungi Developer TEKNOKARYA atau gunakan Cari Manual."); return; } processToken(barcode); };

  // Warna berdasarkan status
  const getStatusStyles = (status: StatusType) => {
    switch (status) {
      case "SUCCESS":
        return {
          container:
            "border-green-400 bg-green-50 text-green-950",
          header: "bg-green-600",
          icon: "text-green-600",
          badge: "bg-green-100 text-green-800",
          label: "BERHASIL",
        };

      case "WARNING":
        return {
          container:
            "border-yellow-400 bg-yellow-50 text-yellow-950",
          header: "bg-yellow-500",
          icon: "text-yellow-600",
          badge: "bg-yellow-100 text-yellow-900",
          label: "PERHATIAN",
        };

      case "ERROR":
        return {
          container: "border-red-400 bg-red-50 text-red-950",
          header: "bg-red-600",
          icon: "text-red-600",
          badge: "bg-red-100 text-red-800",
          label: "GAGAL",
        };
    }
  };

  const getStatusIcon = (status: StatusType) => {
    switch (status) {
      case "SUCCESS":
        return <CheckCircle2 className="h-20 w-20" />;

      case "WARNING":
        return <AlertTriangle className="h-20 w-20" />;

      case "ERROR":
        return <XCircle className="h-20 w-20" />;
    }
  };

  useEffect(() => {
    if (inputMethod !== "usb" || !scannerAllowed || !barcode.trim() || processingRef.current || scanResult) return;
    const t = setTimeout(() => { processToken(barcode); }, 130);
    return () => clearTimeout(t);
  }, [barcode, inputMethod, scannerAllowed, scanResult, processToken]);

  const statusStyles = scanResult
    ? getStatusStyles(scanResult.status_type)
    : null;

  return (
    <RolePinGate role="scanner" schoolCode={schoolCode} schoolName={schoolName} isActive={profile?.is_active} adminPin={profile?.admin_pin} scannerPin={profile?.scanner_pin}>
    <main
      className="flex min-h-screen flex-col overflow-hidden bg-slate-950 text-white"
      onClick={focusScanner}
    >
      <div onClick={(e) => e.stopPropagation()}><AdminQuickNav schoolCode={schoolCode} adminPin={profile?.admin_pin} teacherPin={profile?.teacher_pin} current="scan" /></div>
      {/* HEADER */}
      <header className="flex flex-col items-center justify-between gap-4 border-b border-slate-700 bg-slate-900 px-6 py-5 md:flex-row md:px-12">
        <div className="flex items-center gap-4">
          {profile?.logo_url ? <img src={profile.logo_url} alt={schoolName} className="h-14 w-14 rounded-2xl bg-white object-contain p-1" /> : <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-600"><School className="h-8 w-8 text-white" /></div>}

          <div>
            <h1 className="text-xl font-extrabold tracking-wide md:text-2xl">
              {schoolName}
            </h1>

            
          </div>
        </div>

        <div className="flex flex-col items-center md:items-end">
          <div className="flex items-center gap-2">
            <Clock className="h-5 w-5 text-blue-400" />

            <span className="font-mono text-3xl font-bold tracking-wider text-white md:text-4xl">
              {currentTime}
            </span>

            <span className="rounded-md bg-blue-600 px-2 py-1 text-xs font-bold">
              WIB
            </span>
          </div>

          <p className="mt-1 text-sm capitalize text-slate-400">
            {currentDate}
          </p>
          <div onClick={(e) => e.stopPropagation()} className="mt-2 flex flex-wrap items-center gap-1.5">{(["auto", "in_only", "early_out"] as const).map((m) => (<button key={m} type="button" onClick={() => { if (m === "early_out") { setAskEarlyModal(true); } else { setScanMode(m); focusScanner(); } }} className={`rounded-lg px-2.5 py-1 text-[11px] font-bold border transition ${scanMode === m ? (m === "early_out" ? "bg-amber-500 border-amber-400 text-slate-950 shadow" : m === "in_only" ? "bg-sky-600 border-sky-400 text-white" : "bg-emerald-600 border-emerald-500 text-white") : (m === "early_out" ? "bg-amber-950/50 border-amber-700/70 text-amber-300 hover:bg-amber-900/60" : "bg-slate-800 border-slate-700 text-slate-300")}`}>{m === "auto" ? "Otomatis" : m === "in_only" ? "Khusus Masuk" : "Pulang Awal"}</button>))}<button onClick={(e) => { e.stopPropagation(); clearSchoolSession(schoolCode); window.location.reload(); }} className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1 text-[11px] font-bold text-slate-300 hover:bg-rose-900/50 hover:text-rose-200">Kunci / Keluar</button></div>
        </div>
      </header>

      {scanMode === "early_out" && (
        <div onClick={(e) => e.stopPropagation()} className="flex flex-wrap items-center justify-center gap-3 border-b border-amber-500/40 bg-amber-500/20 px-4 py-2.5 text-xs font-bold text-amber-200">
          <span>MODE PULANG AWAL RESMI AKTIF • Alasan: <strong className="text-white">{earlyReason}</strong></span>
          <button type="button" onClick={() => { setScanMode("auto"); focusScanner(); }} className="rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] font-bold text-emerald-300 hover:bg-slate-800">Kembali ke Otomatis</button>
        </div>
      )}
      {askEarlyModal && (
        <div onClick={(e) => e.stopPropagation()} className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-md rounded-2xl border border-amber-500/50 bg-slate-900 p-6 text-white shadow-2xl space-y-4">
            <h3 className="text-lg font-extrabold text-amber-400">Konfirmasi Buka Kunci Pulang Awal</h3>
            <p className="text-xs text-slate-300 leading-relaxed">Fitur ini membuka kunci jam pulang lebih awal secara resmi dan akan tercatat pada laporan kehadiran Admin & Guru.</p>
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-300">Pilih Alasan Resmi Sekolah:</label>
              <div className="grid grid-cols-1 gap-1.5">
                {["Rapat Dewan Guru", "Kegiatan Khusus Sekolah", "Izin Pulang Mendadak"].map((r) => (
                  <button key={r} type="button" onClick={() => setEarlyReason(r)} className={`rounded-xl border px-3 py-2 text-left text-xs font-bold ${earlyReason === r ? "border-amber-400 bg-amber-500/20 text-amber-200" : "border-slate-700 bg-slate-800 text-slate-300"}`}>{r}</button>
                ))}
              </div>
              <input type="text" value={earlyReason} onChange={(e) => setEarlyReason(e.target.value)} placeholder="Atau tulis alasan resmi lainnya..." className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-amber-400 focus:outline-none" />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setAskEarlyModal(false)} className="rounded-xl bg-slate-800 px-4 py-2 text-xs font-bold text-slate-300 hover:bg-slate-700">Batal</button>
              <button type="button" onClick={() => { setScanMode("early_out"); setAskEarlyModal(false); focusScanner(); }} className="rounded-xl bg-amber-500 px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-amber-400">Ya, Aktifkan Pulang Awal</button>
            </div>
          </div>
        </div>
      )}
      {/* MAIN CONTENT */}
      <section className="flex flex-1 flex-col items-center justify-center px-4 py-8 md:px-10">
<div onClick={(e) => e.stopPropagation()} className="mb-4 flex w-full max-w-md gap-1.5 rounded-xl bg-slate-900 p-1 border border-slate-800">{(["usb", "camera", "manual"] as const).map((m) => (<button key={m} type="button" onClick={() => setInputMethod(m)} className={`flex-1 rounded-lg py-2 text-xs font-bold ${inputMethod === m ? "bg-blue-600 text-white" : "text-slate-400 hover:text-white"}`}>{m === "usb" ? "Alat Scanner" : m === "camera" ? "Kamera" : "Cari NISN/Nama"}</button>))}</div>
        {(inputMethod === "usb" || inputMethod === "camera") && !scannerAllowed && (
          <div onClick={(e) => e.stopPropagation()} className="mb-8 w-full max-w-md rounded-2xl border border-amber-500/40 bg-slate-900 p-6 text-center shadow-xl space-y-4">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-400">
              <Lock className="h-7 w-7" />
            </div>
            <div>
              <h3 className="text-lg font-extrabold text-white">Pemindai Barcode & Kamera Terkunci</h3>
              <p className="mt-1.5 text-xs text-slate-300 leading-relaxed">
                Perangkat scanner hanya dapat diaktifkan oleh Developer <strong>TEKNOKARYA</strong>. Silakan gunakan tab <strong>Cari NISN/Nama</strong> untuk absensi manual, atau ajukan aktivasi perangkat.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-2 justify-center">
              <button type="button" onClick={() => setInputMethod("manual")} className="rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-blue-500">Gunakan Cari NISN/Nama</button>
              <button type="button" onClick={() => { const msg = ["Assalamu'alaikum / Halo Developer *TEKNOKARYA*,", `Kami dari *${schoolName}* (Kode: ${schoolCode}) ingin berkonsultasi mengenai pengadaan & aktivasi *Perangkat Pemindai Barcode Gerbang + Kartu Siswa Digital*.`, "", "Mohon info pilihan paket dan jadwal aktivasinya. Terima kasih."].join("\n"); window.open("https://wa.me/" + DEV_WA + "?text=" + encodeURIComponent(msg), "_blank", "noopener,noreferrer"); }} className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-500"><MessageCircle className="h-4 w-4" /> Hubungi Developer</button>
            </div>
            <div className="pt-2 border-t border-slate-800">
              {!askScanPin ? (
                <button type="button" onClick={() => setAskScanPin(true)} className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-400 hover:text-amber-300">
                  <Unlock className="h-3.5 w-3.5" /> Pengaturan Advance (Kode Developer)
                </button>
              ) : (
                <form onSubmit={(e) => { e.preventDefault(); if (scanPinVal === "TEKNOKARYA2026") { setDevScanOpen(true); setAskScanPin(false); setScanPinVal(""); } else alert("Kode Akses Developer salah!"); }} className="flex gap-1.5 mt-2">
                  <input type="password" value={scanPinVal} onChange={(e) => setScanPinVal(e.target.value)} placeholder="Kode Developer..." className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs font-mono text-white" required />
                  <button type="submit" className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-bold text-white">Buka</button>
                  <button type="button" onClick={() => setAskScanPin(false)} className="rounded-lg bg-slate-800 px-2.5 py-1.5 text-xs text-slate-300">Batal</button>
                </form>
              )}
            </div>
          </div>
        )}
        {inputMethod === "usb" && scannerAllowed && (
        <form
          onSubmit={handleSubmit}
          onClick={(event) => event.stopPropagation()}
          className="mb-8 w-full max-w-md"
        >
          <label
            htmlFor="barcode"
            className="mb-2 block text-center text-sm font-semibold text-slate-400"
          >
            PEMINDAI KARTU SISWA
          </label>

          <div className="relative">
            <input
              ref={inputRef}
              id="barcode"
              name="barcode_token"
              type="text"
              autoFocus
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              value={barcode}
              onChange={(event) => setBarcode(event.target.value)}
              onKeyDown={(e) => { if (e.key === "Tab" && barcode.trim()) { e.preventDefault(); if (scannerAllowed) processToken(barcode); } }}
              disabled={isProcessing || !!scanResult}
              placeholder="Arahkan kartu ke alat scanner..."
              className="h-14 w-full rounded-xl border-2 border-slate-600 bg-slate-800 px-5 pr-14 text-center font-mono text-lg text-white outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-500/20 disabled:opacity-50"
            />

            <ScanBarcode className="absolute right-5 top-1/2 h-6 w-6 -translate-y-1/2 text-blue-400" />
          </div>

          <button
            type="submit"
            disabled={isProcessing || !!scanResult || !barcode.trim()}
            className="mt-3 hidden"
          >
            Scan
          </button>
        </form>
        )}
        {inputMethod === "camera" && scannerAllowed && <div className="mb-8 w-full flex justify-center"><CameraBarcodeScanner onScan={processToken} disabled={isProcessing || !!scanResult} /></div>}
        {inputMethod === "manual" && <div className="mb-8 w-full flex justify-center"><ManualStudentSearch schoolCode={schoolCode} onSelectToken={processToken} disabled={isProcessing || !!scanResult} /></div>}

        {isProcessing && !scanResult && (
          <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/75 p-4">
            <div className="flex flex-col items-center rounded-3xl border border-slate-700 bg-slate-900 px-8 py-6 text-center shadow-2xl">
              <Loader2 className="mb-3 h-12 w-12 animate-spin text-blue-400" />
              <p className="text-base font-bold text-white">Memproses Absensi...</p>
            </div>
          </div>
        )}
        {scanResult && (
          <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/80 p-4">
            <div className={`w-full max-w-lg overflow-hidden rounded-3xl border-2 shadow-2xl ${statusStyles?.container}`}>
              <div className={`flex flex-col items-center justify-center px-5 py-5 text-center text-white ${statusStyles?.header}`}>
                <div className="mb-2">{getStatusIcon(scanResult.status_type)}</div>
                <p className="text-xs font-bold uppercase tracking-[0.25em] opacity-90">{statusStyles?.label}</p>
                <h2 className="mt-1 text-2xl font-extrabold md:text-3xl">{scanResult.message}</h2>
              </div>
              <div className="px-5 py-6 md:px-8">
                {scanResult.student ? (
                  <>
                    <div className="mb-5 text-center">
                      <div className="mx-auto mb-3 flex h-20 w-20 items-center justify-center overflow-hidden rounded-full border-4 border-white bg-white shadow-lg">
                        {scanResult.student.photo_url ? <img src={scanResult.student.photo_url} alt="" className="h-full w-full object-cover" /> : <User className={`h-10 w-10 ${statusStyles?.icon}`} />}
                      </div>
                      <h3 className="break-words text-2xl font-extrabold md:text-3xl">{scanResult.student.name}</h3>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="flex items-center gap-3 rounded-2xl border border-black/10 bg-white/60 p-3.5">
                        <IdCard className={`h-6 w-6 shrink-0 ${statusStyles?.icon}`} />
                        <div><p className="text-[10px] font-bold uppercase opacity-60">NISN</p><p className="text-base font-extrabold">{scanResult.student.nis}</p></div>
                      </div>
                      <div className="flex items-center gap-3 rounded-2xl border border-black/10 bg-white/60 p-3.5">
                        <GraduationCap className={`h-6 w-6 shrink-0 ${statusStyles?.icon}`} />
                        <div><p className="text-[10px] font-bold uppercase opacity-60">KELAS</p><p className="text-base font-extrabold">{scanResult.student.class_name}</p></div>
                      </div>
                    </div>
                  </>
                ) : (<div className="py-4 text-center"><p className="text-base font-bold">Data siswa tidak ditemukan</p></div>)}
                <div className="mt-4 flex items-center justify-between rounded-2xl border border-black/10 bg-white/60 px-4 py-3">
                  <div className="flex items-center gap-2">
                    <Clock className={`h-5 w-5 ${statusStyles?.icon}`} />
                    <span className="font-mono text-lg font-extrabold">{scanResult.time} WIB</span>
                  </div>
                  <span className={`rounded-full px-3.5 py-1 text-xs font-extrabold uppercase tracking-wider ${statusStyles?.badge}`}>{scanResult.status_label}</span>
                </div>
              </div>
            </div>
          </div>
        )}
      </section>
      <footer className="border-t border-slate-800/80 bg-slate-900 px-4 py-2.5 text-center">
        <p className="text-[11px] font-medium text-slate-500">© {new Date().getFullYear()} {schoolName} • TEKNOKARYA</p>
      </footer>
    </main>
    </RolePinGate>
  );
}
export default function ScanPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-slate-950 text-white flex items-center justify-center">Memuat Kiosk...</div>}>
      <ScanContent />
    </Suspense>
  );
}
