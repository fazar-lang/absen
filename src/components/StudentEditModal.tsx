"use client";
import React, { useState } from "react";
import { supabase } from "@/lib/supabase";
import { Pencil, X, Save, Loader2 } from "lucide-react";

export interface EditableStudent {
  id: string;
  nis: string;
  full_name: string;
  class_id: string | null;
  parent_phone: string | null;
  is_active: boolean;
}

function detectGrade(n: string): number { const u = n.trim().toUpperCase(); const m = u.match(/(\d+)/); if (m) return Number(m[1]); const r: Record<string, number> = { XII: 12, XI: 11, X: 10, IX: 9, VIII: 8, VII: 7, VI: 6, V: 5, IV: 4, III: 3, II: 2, I: 1 }; const rm = u.match(/\b(XII|XI|X|IX|VIII|VII|VI|V|IV|III|II|I)\b/); return rm ? r[rm[1]] : 1; }

export function StudentEditModal({
  schoolCode,
  student,
  classes,
  defaultIn,
  defaultOut,
  onClose,
  onSaved,
}: {
  schoolCode: string;
  student: EditableStudent;
  classes: { id: string; name: string }[];
  defaultIn?: string;
  defaultOut?: string;
  onClose: () => void;
  onSaved: (msg: string) => void;
}) {
  const initialClassName = student.class_id ? (classes.find((c) => c.id === student.class_id)?.name || "") : "";
  const [nis, setNis] = useState(student.nis);
  const [fullName, setFullName] = useState(student.full_name);
  const [className, setClassName] = useState(initialClassName);
  const [parentPhone, setParentPhone] = useState(student.parent_phone || "");
  const [isActive, setIsActive] = useState(student.is_active !== false);
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanNis = nis.trim();
    const cleanName = fullName.trim();
    const cleanClass = className.trim();
    if (!cleanNis || !cleanName || !cleanClass) return;

    setSaving(true);
    try {
      let targetClassId = classes.find((c) => c.name.trim().toLowerCase() === cleanClass.toLowerCase())?.id || null;
      if (!targetClassId) {
        const { data: created, error: clsErr } = await supabase
          .from("classes")
          .insert({ school_code: schoolCode, name: cleanClass, grade_level: detectGrade(cleanClass), check_in_limit: defaultIn || "07:00:00", check_out_start: defaultOut || "12:00:00" })
          .select("id")
          .single();
        if (clsErr) throw new Error(clsErr.message);
        targetClassId = created.id;
      }

      const { error } = await supabase
        .from("students")
        .update({
          nis: cleanNis,
          full_name: cleanName,
          class_id: targetClassId,
          barcode_token: `${schoolCode}-${cleanNis}`,
          parent_phone: parentPhone.trim() || null,
          is_active: isActive,
        })
        .eq("id", student.id);

      if (error) throw new Error(error.message);
      onSaved(`Data siswa ${cleanName} berhasil diperbarui.`);
      onClose();
    } catch (err) {
      alert("Gagal menyimpan perubahan: " + (err instanceof Error ? err.message : "Error"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
      <form onSubmit={handleSave} className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-100 text-blue-700"><Pencil className="h-4 w-4" /></div>
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">Edit Data & Status Siswa</h3>
              <p className="text-[11px] text-slate-500">Ubah kelas (tinggal kelas), nomor WA ortu, atau status aktif</p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"><X className="h-5 w-5" /></button>
        </div>

        <div className="space-y-3.5 p-5 text-xs">
          <div>
            <label className="mb-1 block font-bold text-slate-700">NISN Siswa</label>
            <input type="text" value={nis} onChange={(e) => setNis(e.target.value)} required className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 font-mono font-bold text-slate-800 focus:border-blue-500 focus:outline-none" />
          </div>
          <div>
            <label className="mb-1 block font-bold text-slate-700">Nama Lengkap Siswa</label>
            <input type="text" value={fullName} onChange={(e) => setFullName(e.target.value)} required className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 font-semibold text-slate-800 focus:border-blue-500 focus:outline-none" />
          </div>
          <div>
            <label className="mb-1 block font-bold text-slate-700">Kelas (Pilih atau Ketik Kelas Tujuan)</label>
            <div className="flex gap-2">
              <select
                value={classes.some((c) => c.name === className) ? className : "__custom__"}
                onChange={(e) => { if (e.target.value !== "__custom__") setClassName(e.target.value); }}
                className="w-1/2 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 font-bold text-slate-700 focus:border-blue-500 focus:outline-none"
              >
                {classes.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
                <option value="__custom__">+ Kelas Baru / Manual</option>
              </select>
              <input type="text" value={className} onChange={(e) => setClassName(e.target.value)} placeholder="Contoh: XI RPL putra" required className="w-1/2 rounded-xl border border-slate-300 px-3 py-2.5 font-bold text-slate-800 focus:border-blue-500 focus:outline-none" />
            </div>
          </div>
          <div>
            <label className="mb-1 block font-bold text-slate-700">No. WhatsApp Orang Tua</label>
            <input type="text" value={parentPhone} onChange={(e) => setParentPhone(e.target.value)} placeholder="08123456789" className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 font-mono text-slate-800 focus:border-blue-500 focus:outline-none" />
          </div>
          <div>
            <label className="mb-1 block font-bold text-slate-700">Status Keaktifan Siswa</label>
            <select value={isActive ? "active" : "inactive"} onChange={(e) => setIsActive(e.target.value === "active")} className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-bold text-slate-800 focus:border-blue-500 focus:outline-none">
              <option value="active">Aktif (Tampil di Absensi Harian)</option>
              <option value="inactive">Nonaktif / Lulus / Pindah Sekolah (Arsip)</option>
            </select>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-100 bg-slate-50 px-5 py-3.5">
          <button type="button" onClick={onClose} className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100">Batal</button>
          <button type="submit" disabled={saving} className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-blue-700 disabled:opacity-50">
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Simpan Perubahan
          </button>
        </div>
      </form>
    </div>
  );
}
