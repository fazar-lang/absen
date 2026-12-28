"use client";
import React, { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import { ArrowRight, GraduationCap, Trash2, X, CheckCircle2 } from "lucide-react";

interface ClassItem { id: string; name: string; }
interface StudentItem { id: string; class_id: string | null; }

const ROMAN_MAP: [string, number][] = [
  ["XII", 12], ["XI", 11], ["IX", 9], ["VIII", 8], ["VII", 7], ["VI", 6], ["IV", 4], ["V", 5], ["III", 3], ["II", 2], ["X", 10], ["I", 1],
];
const NUM_TO_ROMAN: Record<number, string> = {
  1: "I", 2: "II", 3: "III", 4: "IV", 5: "V", 6: "VI", 7: "VII", 8: "VIII", 9: "IX", 10: "X", 11: "XI", 12: "XII",
};

export function parseAndPromoteClassName(rawName: string, maxGrade: number): { nextName: string; isGraduating: boolean; detectedGrade: number | null } {
  const name = rawName.trim();
  const numMatch = name.match(/^(\d{1,2})(.*)$/);
  if (numMatch) {
    const g = parseInt(numMatch[1], 10);
    const suffix = numMatch[2];
    if (g >= 1 && g <= 12) {
      if (g >= maxGrade) return { nextName: "LULUS / ALUMNI", isGraduating: true, detectedGrade: g };
      return { nextName: `${g + 1}${suffix}`, isGraduating: false, detectedGrade: g };
    }
  }
  for (const [rom, val] of ROMAN_MAP) {
    const rx = new RegExp(`^(${rom})(?=$|[^A-Za-z])(.*)$`, "i");
    const m = name.match(rx);
    if (m) {
      const matchedRom = m[1];
      const suffix = m[2];
      if (val >= maxGrade) return { nextName: "LULUS / ALUMNI", isGraduating: true, detectedGrade: val };
      const nextRom = NUM_TO_ROMAN[val + 1] || String(val + 1);
      const formattedRom = matchedRom === matchedRom.toLowerCase() ? nextRom.toLowerCase() : nextRom;
      return { nextName: `${formattedRom}${suffix}`, isGraduating: false, detectedGrade: val };
    }
  }
  return { nextName: name, isGraduating: false, detectedGrade: null };
}

export function ClassPromotionModal({ schoolCode, classes, students, defaultIn, defaultOut, onClose, onDone }: {
  schoolCode: string; classes: ClassItem[]; students: StudentItem[]; defaultIn?: string; defaultOut?: string; onClose: () => void; onDone: (msg: string) => void;
}) {
  const detectedMax = useMemo(() => {
    let highest = 0;
    for (const c of classes) {
      const p = parseAndPromoteClassName(c.name, 99);
      if (p.detectedGrade && p.detectedGrade > highest) highest = p.detectedGrade;
    }
    return highest >= 10 ? 12 : highest >= 7 ? 9 : 6;
  }, [classes]);

  const [maxGrade, setMaxGrade] = useState<number>(detectedMax);
  const [rows, setRows] = useState<{ id: string; oldName: string; count: number; targetName: string; graduate: boolean }[]>([]);
  const [processing, setProcessing] = useState(false);

  useEffect(() => {
    const counts = new Map<string, number>();
    for (const st of students) if (st.class_id) counts.set(st.class_id, (counts.get(st.class_id) || 0) + 1);
    setRows(classes.map((c) => {
      const parsed = parseAndPromoteClassName(c.name, maxGrade);
      return { id: c.id, oldName: c.name, count: counts.get(c.id) || 0, targetName: parsed.nextName, graduate: parsed.isGraduating };
    }));
  }, [classes, students, maxGrade]);

  const updateRow = (id: string, patch: Partial<{ targetName: string; graduate: boolean }>) => {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  const handleCleanupEmpty = async () => {
    const emptyIds = rows.filter((r) => r.count === 0).map((r) => r.id);
    if (!emptyIds.length) return;
    setProcessing(true);
    await supabase.from("classes").delete().in("id", emptyIds);
    setProcessing(false);
    onDone(`${emptyIds.length} kelas kosong berhasil dihapus.`);
    onClose();
  };

  const handleExecute = async () => {
    const activeRows = rows.filter((r) => r.count > 0);
    if (!activeRows.length) { onClose(); return; }
    setProcessing(true);
    try {
      const byOld = new Map<string, string[]>();
      for (const st of students) if (st.class_id) byOld.set(st.class_id, [...(byOld.get(st.class_id) || []), st.id]);
      const classMap = new Map<string, string>();
      for (const c of classes) classMap.set(c.name.trim().toLowerCase(), c.id);
      let promoted = 0, graduated = 0;

      for (const r of activeRows) {
        const sIds = byOld.get(r.id) || [];
        if (!sIds.length) continue;
        if (r.graduate) {
          for (let i = 0; i < sIds.length; i += 150) await supabase.from("students").update({ is_active: false }).in("id", sIds.slice(i, i + 150));
          graduated += sIds.length;
        } else {
          const clean = r.targetName.trim() || r.oldName;
          let targetId = classMap.get(clean.toLowerCase());
          if (!targetId) {
            const { data: created, error } = await supabase.from("classes").insert({ school_code: schoolCode, name: clean, grade_level: parseAndPromoteClassName(clean, 99).detectedGrade || 1, check_in_limit: defaultIn || "07:00:00", check_out_start: defaultOut || "12:00:00" }).select("id").single();
            if (error) throw new Error(error.message);
            targetId = created.id;
            classMap.set(clean.toLowerCase(), targetId!);
          }
          for (let i = 0; i < sIds.length; i += 150) await supabase.from("students").update({ class_id: targetId }).in("id", sIds.slice(i, i + 150));
          promoted += sIds.length;
        }
      }
      onDone(`Kenaikan kelas selesai: ${promoted} siswa naik kelas, ${graduated} siswa diluluskan.`);
      onClose();
    } catch (err) {
      alert("Gagal memproses kenaikan kelas: " + (err instanceof Error ? err.message : "Error"));
    } finally { setProcessing(false); }
  };
  const emptyCount = rows.filter((r) => r.count === 0).length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700"><GraduationCap className="h-5 w-5" /></div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900">Manajemen & Kenaikan Kelas Otomatis</h3>
              <p className="text-xs text-slate-500">Format nama kelas mengikuti persis input awal template Excel guru</p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"><X className="h-5 w-5" /></button>
        </div>
        <div className="space-y-4 overflow-y-auto p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-100 bg-blue-50/70 p-3.5">
            <div>
              <p className="text-xs font-extrabold text-blue-950">Jenjang & Batas Tingkat Kelulusan</p>
              <p className="text-[11px] text-blue-800">Kelas tingkat akhir otomatis diarsipkan sebagai Lulus / Alumni</p>
            </div>
            <select value={maxGrade} onChange={(e) => setMaxGrade(Number(e.target.value))} className="rounded-lg border border-blue-200 bg-white px-3 py-2 text-xs font-bold text-slate-800">
              <option value={6}>SD / MI (Lulus Kelas 6 / VI)</option>
              <option value={9}>SMP / MTs (Lulus Kelas 9 / IX)</option>
              <option value={12}>SMA / SMK / MA (Lulus Kelas 12 / XII)</option>
            </select>
          </div>
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 font-extrabold text-slate-600">
                <tr><th className="px-3.5 py-2.5">Kelas Saat Ini</th><th className="px-3.5 py-2.5 text-center">Siswa</th><th className="px-2 py-2.5"></th><th className="px-3.5 py-2.5">Target Kelas Baru</th><th className="px-3.5 py-2.5 text-center">Lulus?</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.length === 0 ? <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-400">Belum ada data kelas terdaftar.</td></tr> : rows.map((r) => (
                  <tr key={r.id} className={r.count === 0 ? "bg-slate-50/60 opacity-60" : ""}>
                    <td className="px-3.5 py-2.5 font-bold text-slate-800">{r.oldName}</td>
                    <td className="px-3.5 py-2.5 text-center font-semibold text-slate-600">{r.count}</td>
                    <td className="px-2 py-2.5 text-slate-400"><ArrowRight className="h-4 w-4" /></td>
                    <td className="px-3.5 py-2">{r.graduate ? <span className="inline-block rounded-lg bg-amber-100 px-2.5 py-1.5 font-bold text-amber-800">LULUS / ALUMNI</span> : <input type="text" value={r.targetName} onChange={(e) => updateRow(r.id, { targetName: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-bold text-slate-800 focus:border-emerald-500 focus:outline-none" />}</td>
                    <td className="px-3.5 py-2.5 text-center"><input type="checkbox" checked={r.graduate} onChange={(e) => updateRow(r.id, { graduate: e.target.checked, targetName: e.target.checked ? "LULUS / ALUMNI" : parseAndPromoteClassName(r.oldName, 99).nextName })} className="h-4 w-4 rounded border-slate-300 text-emerald-600" /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-[11px] text-amber-900"><strong>Catatan Aman:</strong> Kartu barcode siswa lama tetap aktif tanpa perlu cetak ulang. Untuk siswa baru tingkat awal (Kelas 1 / VII / X), unggah file Excel siswa baru setelah proses naik kelas selesai.</p>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50 px-5 py-3.5">
          {emptyCount > 0 ? <button type="button" disabled={processing} onClick={handleCleanupEmpty} className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-white px-3 py-2 text-xs font-bold text-rose-700 hover:bg-rose-50 disabled:opacity-50"><Trash2 className="h-3.5 w-3.5" /> Hapus {emptyCount} Kelas Kosong</button> : <span />}
          <div className="flex items-center gap-2">
            <button type="button" onClick={onClose} className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100">Batal</button>
            <button type="button" disabled={processing} onClick={handleExecute} className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50"><CheckCircle2 className="h-4 w-4" /> {processing ? "Memproses..." : "Proses Naik Kelas Sekarang"}</button>
          </div>
        </div>
      </div>
    </div>
  );
}
