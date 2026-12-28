"use client";
import React, { useState } from "react";
import { Clock, X, Trash2, Pencil, GraduationCap } from "lucide-react";
import { supabase } from "@/lib/supabase";

export interface ShiftClassItem { id: string; name: string; grade_level: number; check_in_limit?: string | null; check_out_start?: string | null; }
interface Props { classes: ShiftClassItem[]; students?: { id: string; class_id: string | null }[]; defaultIn: string; defaultOut: string; onClose: () => void; onSaved: () => void; }

export function ClassShiftModal({ classes, students = [], defaultIn, defaultOut, onClose, onSaved }: Props) {
  const [rows, setRows] = useState(() => classes.map((c) => ({ id: c.id, name: c.name, inTime: c.check_in_limit ? c.check_in_limit.slice(0, 5) : "", outTime: c.check_out_start ? c.check_out_start.slice(0, 5) : "" })));
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState("");

  const countByClass = (cid: string) => students.filter((s) => s.class_id === cid).length;
  const upd = (id: string, inTime: string, outTime: string) => setRows((p) => p.map((r) => r.id === id ? { ...r, inTime, outTime } : r));

  const save = async () => {
    setSaving(true);
    await Promise.all(rows.map((r) => supabase.from("classes").update({ check_in_limit: r.inTime ? r.inTime + ":00" : null, check_out_start: r.outTime ? r.outTime + ":00" : null }).eq("id", r.id)));
    setSaving(false);
    onSaved();
    onClose();
  };

  const handleRenameOrMerge = async (row: { id: string; name: string }) => {
    const nextRaw = window.prompt(`Ubah nama kelas "${row.name}" (jika diisi nama kelas yang sudah ada, siswa akan digabung otomatis):`, row.name);
    const nextName = (nextRaw || "").trim();
    if (!nextName || nextName === row.name) return;
    setBusyId(row.id);
    const target = rows.find((x) => x.id !== row.id && x.name.toLowerCase() === nextName.toLowerCase());
    if (target) {
      if (!window.confirm(`Kelas "${target.name}" sudah ada. Gabungkan semua siswa dari "${row.name}" ke "${target.name}" lalu hapus "${row.name}"?`)) { setBusyId(""); return; }
      await supabase.from("students").update({ class_id: target.id }).eq("class_id", row.id);
      await supabase.from("classes").delete().eq("id", row.id);
    } else {
      await supabase.from("classes").update({ name: nextName }).eq("id", row.id);
    }
    setBusyId("");
    onSaved();
  };

  const handleGraduate = async (row: { id: string; name: string }, total: number) => {
    if (!window.confirm(`Luluskan / nonaktifkan ${total} siswa di kelas "${row.name}"? Riwayat absensi lama tetap tersimpan dan kelas akan kosong agar siap dihapus.`)) return;
    setBusyId(row.id);
    await supabase.from("students").update({ is_active: false, class_id: null }).eq("class_id", row.id);
    setBusyId("");
    onSaved();
  };

  const handleDelete = async (row: { id: string; name: string }, total: number) => {
    if (total > 0) {
      alert(`Kelas "${row.name}" masih memiliki ${total} siswa aktif. Pindahkan siswa terlebih dahulu (lewat Kenaikan Kelas, Ubah Siswa, atau Luluskan) sebelum menghapus kelas.`);
      return;
    }
    if (!window.confirm(`Hapus permanen kelas kosong "${row.name}"?`)) return;
    setBusyId(row.id);
    await supabase.from("classes").delete().eq("id", row.id);
    setBusyId("");
    onSaved();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
      <div className="w-full max-w-3xl bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
        <div className="flex items-center justify-between px-5 py-4 border-b">
          <div className="flex items-center gap-2">
            <Clock className="text-indigo-600" size={20} />
            <div>
              <h3 className="font-extrabold text-slate-900 text-sm">Kelola Kelas & Jadwal Shift</h3>
              <p className="text-[11px] text-slate-500">Default Sekolah: {defaultIn.slice(0, 5)} - {defaultOut.slice(0, 5)} • Kelas kosong (0 siswa) dapat dihapus aman</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1 text-slate-400 hover:text-slate-700"><X size={18} /></button>
        </div>

        <div className="p-4 overflow-y-auto divide-y divide-slate-100">
          {rows.map((r) => {
            const total = countByClass(r.id);
            const isBusy = busyId === r.id;
            return (
              <div key={r.id} className="py-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-[150px]">
                  <span className="font-bold text-sm text-slate-800">{r.name}</span>
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${total === 0 ? "bg-slate-100 text-slate-500" : "bg-blue-50 text-blue-700"}`}>{total} siswa</span>
                </div>

                <div className="flex items-center gap-1 text-[11px]">
                  <button type="button" onClick={() => upd(r.id, "", "")} className="px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 font-semibold">Default</button>
                  <button type="button" onClick={() => upd(r.id, "07:00", "12:00")} className="px-2 py-1 rounded bg-emerald-50 text-emerald-700 hover:bg-emerald-100 font-semibold">Pagi</button>
                  <button type="button" onClick={() => upd(r.id, "13:00", "17:00")} className="px-2 py-1 rounded bg-amber-50 text-amber-700 hover:bg-amber-100 font-semibold">Siang</button>
                </div>

                <div className="flex items-center gap-1.5 text-xs">
                  <span>Masuk:</span>
                  <input type="time" value={r.inTime} onChange={(e) => upd(r.id, e.target.value, r.outTime)} className="rounded border px-2 py-1 font-mono" />
                  <span>Pulang:</span>
                  <input type="time" value={r.outTime} onChange={(e) => upd(r.id, r.inTime, e.target.value)} className="rounded border px-2 py-1 font-mono" />
                </div>

                <div className="flex items-center gap-1">
                  <button type="button" disabled={isBusy} onClick={() => handleRenameOrMerge(r)} title="Ubah nama / gabung kelas" className="rounded-lg border border-blue-200 bg-blue-50 p-1.5 text-blue-700 hover:bg-blue-100"><Pencil size={14} /></button>
                  {total > 0 && <button type="button" disabled={isBusy} onClick={() => handleGraduate(r, total)} title="Luluskan / nonaktifkan siswa kelas ini" className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2 py-1 text-[11px] font-bold text-amber-800 hover:bg-amber-100"><GraduationCap size={13} /> Luluskan</button>}
                  <button type="button" disabled={isBusy} onClick={() => handleDelete(r, total)} title={total > 0 ? "Kosongkan siswa terlebih dahulu" : "Hapus kelas kosong"} className={`rounded-lg border p-1.5 ${total === 0 ? "border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100" : "border-slate-200 bg-slate-100 text-slate-400 cursor-not-allowed"}`}><Trash2 size={14} /></button>
                </div>
              </div>
            );
          })}
        </div>

        <div className="px-5 py-3 border-t bg-slate-50 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl border text-xs font-bold text-slate-600">Tutup</button>
          <button type="button" disabled={saving} onClick={save} className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold">{saving ? "Menyimpan..." : "Simpan Jadwal Shift"}</button>
        </div>
      </div>
    </div>
  );
}
