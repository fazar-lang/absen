"use client";
import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Lock, ArrowLeft } from "lucide-react";

export function AdminPinGate({ schoolCode, schoolName, expectedPin, isActive, children }: { schoolCode: string; schoolName: string; expectedPin?: string;
  isActive?: boolean; children: React.ReactNode }) {
  const [unlocked, setUnlocked] = useState(false);
  const [pin, setPin] = useState("");
  const [err, setErr] = useState(false);
  const adminKey = `tk_admin_${schoolCode}`;
  const legacyKey = `tk_pin_${schoolCode}`;
  const validPin = (expectedPin || "123456").trim();

  useEffect(() => {
    if (typeof window !== "undefined" && (sessionStorage.getItem(adminKey) === validPin || sessionStorage.getItem(legacyKey) === validPin)) {
      sessionStorage.setItem(adminKey, validPin);
      setUnlocked(true);
    }
  }, [adminKey, legacyKey, validPin]);

  const handleVerify = (e: React.FormEvent) => {
    e.preventDefault();
    if (pin.trim() === validPin) {
      sessionStorage.setItem(adminKey, validPin);
      sessionStorage.setItem(legacyKey, validPin);
      setUnlocked(true);
      setErr(false);
    } else setErr(true);
  };
  if (unlocked) return <>{children}</>;

  return (
    <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
      <form onSubmit={handleVerify} className="w-full max-w-sm bg-white border border-slate-200 rounded-2xl p-6 shadow-lg space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0"><Lock size={22} /></div>
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">Akses Operator Sekolah</p>
            <h2 className="text-base font-extrabold text-slate-900">{schoolName}</h2>
          </div>
        </div>
        <p className="text-xs text-slate-500">Masukkan PIN Operator TU / Kepala Sekolah untuk membuka halaman ini.</p>
        <input type="password" inputMode="numeric" value={pin} onChange={(e) => setPin(e.target.value)} placeholder="PIN Sekolah" className="w-full rounded-xl border border-slate-300 px-4 py-3 text-center font-mono text-lg tracking-widest focus:border-emerald-500 focus:outline-none" required />
        {err && <p className="text-xs font-semibold text-rose-600 text-center">PIN Operator salah. Silakan coba lagi.</p>}
        <button type="submit" className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm">Buka Halaman Operator</button>
        <Link href={`/dashboard?sekolah=${encodeURIComponent(schoolCode)}`} className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 py-2.5 text-xs font-bold text-slate-600 transition hover:bg-slate-100">
          <ArrowLeft size={14} /> Kembali ke Dashboard Guru
        </Link>
        <p className="text-center text-[11px] text-slate-400 pt-1">ajay@TEKNOKARYA</p>
      </form>
    </div>
  );
}
