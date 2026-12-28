"use client";
import React, { useState } from "react";
import { KeyRound, X, CheckCircle2 } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { SchoolProfile } from "@/lib/school";

interface Props { profile: SchoolProfile; onClose: () => void; onSaved: (p: SchoolProfile) => void; }

export function SchoolPinSettingsModal({ profile, onClose, onSaved }: Props) {
  const [oldAdmin, setOldAdmin] = useState("");
  const [adminPin, setAdminPin] = useState(profile.admin_pin || "123456");
  const [teacherPin, setTeacherPin] = useState(profile.teacher_pin || "234567");
  const [scannerPin, setScannerPin] = useState(profile.scanner_pin || "345678");
  const [checkInLimit, setCheckInLimit] = useState((profile.check_in_limit || "07:00:00").slice(0, 5));
  const [checkOutStart, setCheckOutStart] = useState((profile.check_out_start || "12:00:00").slice(0, 5));
  const [enableCheckout, setEnableCheckout] = useState(profile.enable_checkout !== false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cur = (profile.admin_pin || "123456").trim();
    if (oldAdmin.trim() !== cur) { setMsg("PIN Admin saat ini salah."); return; }
    if (adminPin.trim().length < 4 || teacherPin.trim().length < 4 || scannerPin.trim().length < 4) { setMsg("Semua PIN minimal 4 digit."); return; }
    setSaving(true);
    const upd = { admin_pin: adminPin.trim(), teacher_pin: teacherPin.trim(), scanner_pin: scannerPin.trim(), check_in_limit: checkInLimit + ":00", check_out_start: checkOutStart + ":00", enable_checkout: enableCheckout };
    const { error } = await supabase.from("schools").update(upd).eq("school_code", profile.school_code);
    setSaving(false);
    if (error) { setMsg("Gagal menyimpan PIN: " + error.message); return; }
    sessionStorage.setItem(`tk_admin_${profile.school_code}`, upd.admin_pin);
    sessionStorage.setItem(`tk_pin_${profile.school_code}`, upd.admin_pin);
    onSaved({ ...profile, ...upd });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
      <form onSubmit={handleSave} className="w-full max-w-md bg-white rounded-2xl p-6 shadow-xl space-y-4">
        <div className="flex items-center justify-between border-b pb-3">
          <div className="flex items-center gap-2"><KeyRound className="text-emerald-600" size={20} /><h3 className="font-bold text-slate-900">Atur PIN Akses Sekolah</h3></div>
          <button type="button" onClick={onClose} className="p-1 text-slate-400 hover:text-slate-600"><X size={18} /></button>
        </div>

        <div><label className="text-xs font-bold text-slate-700">Konfirmasi PIN Admin Lama *</label><input type="password" inputMode="numeric" value={oldAdmin} onChange={(e) => setOldAdmin(e.target.value)} className="mt-1 w-full rounded-xl border px-3 py-2 text-sm font-mono" required /></div>
        <div className="grid grid-cols-3 gap-2">
          <div><label className="text-[11px] font-bold text-slate-700">PIN Admin TU</label><input type="text" inputMode="numeric" value={adminPin} onChange={(e) => setAdminPin(e.target.value)} className="mt-1 w-full rounded-xl border px-2.5 py-2 text-sm font-mono" required /></div>
          <div><label className="text-[11px] font-bold text-slate-700">PIN Guru</label><input type="text" inputMode="numeric" value={teacherPin} onChange={(e) => setTeacherPin(e.target.value)} className="mt-1 w-full rounded-xl border px-2.5 py-2 text-sm font-mono" required /></div>
          <div><label className="text-[11px] font-bold text-slate-700">PIN Scanner</label><input type="text" inputMode="numeric" value={scannerPin} onChange={(e) => setScannerPin(e.target.value)} className="mt-1 w-full rounded-xl border px-2.5 py-2 text-sm font-mono" required /></div>
        </div>
        <div className="border-t pt-3 space-y-2.5"><div className="grid grid-cols-2 gap-2"><div><label className="text-[11px] font-bold text-slate-700">Batas Jam Masuk</label><input type="time" value={checkInLimit} onChange={(e) => setCheckInLimit(e.target.value)} className="mt-1 w-full rounded-xl border px-2.5 py-1.5 text-xs font-mono" required /></div><div><label className="text-[11px] font-bold text-slate-700">Jam Mulai Pulang</label><input type="time" value={checkOutStart} disabled={!enableCheckout} onChange={(e) => setCheckOutStart(e.target.value)} className="mt-1 w-full rounded-xl border px-2.5 py-1.5 text-xs font-mono disabled:opacity-50" /></div></div><label className="flex items-center gap-2 text-xs font-bold text-slate-700"><input type="checkbox" checked={enableCheckout} onChange={(e) => setEnableCheckout(e.target.checked)} /> Aktifkan Absen Pulang (Checkout)</label></div>
        {msg && <p className="text-xs font-semibold text-rose-600">{msg}</p>}
        <button type="submit" disabled={saving} className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm">{saving ? "Menyimpan..." : "Simpan Perubahan PIN"}</button>
      </form>
    </div>
  );
}
