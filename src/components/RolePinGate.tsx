"use client";
import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Lock, ArrowLeft } from "lucide-react";

export type StaffRole = "admin" | "teacher" | "scanner";

export function clearSchoolSession(schoolCode: string) {
  if (typeof window === "undefined") return;
  ["admin", "teacher", "scanner"].forEach((r) => sessionStorage.removeItem(`tk_${r}_${schoolCode}`));
  sessionStorage.removeItem(`tk_role_${schoolCode}`);
  sessionStorage.removeItem(`tk_pin_${schoolCode}`);
}

interface Props {
  role: StaffRole;
  schoolCode: string;
  schoolName: string;
  adminPin?: string;
  teacherPin?: string;
  scannerPin?: string;
  isActive?: boolean;
  onUnlock?: (unlockedAs: StaffRole) => void;
  children: React.ReactNode;
}

export function RolePinGate({ role, schoolCode, schoolName, adminPin, teacherPin, scannerPin, isActive, onUnlock, children }: Props) {
  const [unlocked, setUnlocked] = useState(false);
  const [pin, setPin] = useState("");
  const [err, setErr] = useState(false);

  const aPin = (adminPin || "123456").trim();
  const tPin = (teacherPin || "234567").trim();
  const sPin = (scannerPin || "345678").trim();

  const checkStored = () => {
    if (typeof window === "undefined") return null;
    if (sessionStorage.getItem(`tk_admin_${schoolCode}`) === aPin || sessionStorage.getItem(`tk_pin_${schoolCode}`) === aPin) return "admin" as StaffRole;
    if (role === "teacher" && sessionStorage.getItem(`tk_teacher_${schoolCode}`) === tPin) return "teacher" as StaffRole;
    if (role === "scanner" && (sessionStorage.getItem(`tk_scanner_${schoolCode}`) === sPin || sessionStorage.getItem(`tk_teacher_${schoolCode}`) === tPin)) return "scanner" as StaffRole;
    return null;
  };

  useEffect(() => {
    const found = checkStored();
    if (found) { setUnlocked(true); onUnlock?.(found); }
  }, [schoolCode, aPin, tPin, sPin]);

  const handleVerify = (e: React.FormEvent) => {
    e.preventDefault();
    const v = pin.trim();
    if (v === aPin) { sessionStorage.setItem(`tk_admin_${schoolCode}`, aPin); sessionStorage.setItem(`tk_role_${schoolCode}`, "admin"); setUnlocked(true); setErr(false); onUnlock?.("admin"); return; }
    if (role === "teacher" && v === tPin) { sessionStorage.setItem(`tk_teacher_${schoolCode}`, tPin); sessionStorage.setItem(`tk_role_${schoolCode}`, "teacher"); setUnlocked(true); setErr(false); onUnlock?.("teacher"); return; }
    if (role === "scanner" && (v === sPin || v === tPin)) { if (v === tPin) { sessionStorage.setItem(`tk_teacher_${schoolCode}`, tPin); sessionStorage.setItem(`tk_role_${schoolCode}`, "teacher"); } else { sessionStorage.setItem(`tk_scanner_${schoolCode}`, sPin); sessionStorage.setItem(`tk_role_${schoolCode}`, "scanner"); } setUnlocked(true); setErr(false); onUnlock?.("scanner"); return; }
    setErr(true);
  };

  if (isActive === false) return (
    <div className="min-h-screen bg-[#F8F7F4] flex items-center justify-center p-4">
      <div className="max-w-sm w-full bg-white border border-[#E4E4E7] rounded-lg p-6 text-center space-y-3">
        <h2 className="text-lg font-serif font-bold text-rose-700">Akses Sekolah Dinonaktifkan</h2>
        <p className="text-xs text-[#52525B] leading-relaxed">{schoolName} tidak aktif atau masa berlaku lisensi telah berakhir. Hubungi administrator TEKNOKARYA.</p>
        <div className="pt-2 flex flex-col gap-2">
          <Link href="/superadmin" className="w-full py-2.5 rounded-md bg-[#0F5132] hover:bg-[#0B3D26] text-white font-semibold text-xs transition-colors duration-200">Masuk Panel Superadmin</Link>
          <Link href="/" className="w-full py-2 rounded-md border border-[#D4D4D8] text-[#52525B] hover:border-[#0F5132] text-xs font-medium transition-colors duration-200">Kembali ke Beranda</Link>
        </div>
      </div>
    </div>
  );
  if (unlocked) return <>{children}</>;
  const meta = role === "admin" ? { title: "Akses Operator TU", desc: "Masukkan PIN Admin Sekolah." } : role === "teacher" ? { title: "Akses Guru & Kepsek", desc: "Masukkan PIN Guru atau PIN Admin." } : { title: "Akses Petugas Gerbang", desc: "Masukkan PIN Scanner atau PIN Admin." };

  return (
    <div className="min-h-screen bg-[#F8F7F4] flex items-center justify-center p-4">
      <form onSubmit={handleVerify} className="w-full max-w-sm bg-white border border-[#E4E4E7] rounded-lg p-6 space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-md bg-emerald-50 border border-emerald-200 text-[#0F5132] flex items-center justify-center shrink-0"><Lock size={20} /></div>
          <div className="min-w-0"><p className="text-xs font-bold uppercase tracking-wide text-[#0F5132]">{meta.title}</p><h2 className="text-base font-serif font-bold text-[#18181B] truncate">{schoolName}</h2></div>
        </div>
        <p className="text-xs text-[#52525B]">{meta.desc}</p>
        <input type="password" inputMode="numeric" value={pin} onChange={(e) => setPin(e.target.value)} placeholder="Masukkan PIN" className="w-full rounded-md border border-[#D4D4D8] px-4 py-2.5 text-center font-mono text-lg tracking-widest text-[#18181B] focus:border-[#0F5132] focus:outline-none transition-colors duration-200" required />
        {err && <p className="text-xs font-semibold text-rose-600 text-center">PIN salah atau tidak memiliki hak akses.</p>}
        <button type="submit" className="w-full py-2.5 rounded-md bg-[#0F5132] hover:bg-[#0B3D26] text-white font-semibold text-sm transition-colors duration-200">Buka Halaman</button>
        <div className="pt-2 border-t border-[#E4E4E7] flex items-center justify-between text-xs">
          <Link href="/" className="inline-flex items-center gap-1 text-[#52525B] hover:text-[#0F5132] transition-colors duration-200"><ArrowLeft size={13} /> Beranda</Link>
          <Link href="/superadmin" className="font-semibold text-[#0F5132] hover:underline">Panel Superadmin</Link>
        </div>
      </form>
    </div>
  );
}
