"use client";
import { clearSchoolSession } from "@/components/RolePinGate";
import { AdminPinGate } from "@/components/AdminPinGate";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { getSchoolProfile, SchoolProfile } from "@/lib/school";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { ArrowLeft, Megaphone, Send, Users } from "lucide-react";

type SchoolClass = { id: string; name: string };
type Student = {
  id: string;
  nis: string;
  full_name: string;
  class_id: string | null;
  parent_phone: string | null;
  is_active: boolean;
};
type Log = { name: string; phone: string; status: "Terkirim" | "Gagal"; message: string };

function BroadcastContent() {
  const searchParams = useSearchParams();
  const schoolParam = searchParams.get("sekolah");
  const schoolCode = (schoolParam || "KNF").trim().toUpperCase();
  const query = schoolParam ? `?sekolah=${schoolCode}` : "";
  const [profile, setProfile] = useState<SchoolProfile | null>(null);
  const schoolName = profile?.school_name || "Memuat Sekolah...";
  useEffect(() => { getSchoolProfile(schoolParam).then(setProfile); }, [schoolParam]);

  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [classId, setClassId] = useState("ALL");
  const [delay, setDelay] = useState(5);
  const [message, setMessage] = useState("Assalamu'alaikum, Bapak/Ibu orang tua dari {nama_siswa} (NISN: {nis}), kelas {kelas}. ");
  const [logs, setLogs] = useState<Log[]>([]);
  const [sending, setSending] = useState(false);
  const [progress, setProgress] = useState(0);
  const [waToken, setWaToken] = useState("");
  const [savingToken, setSavingToken] = useState(false);
  const [tokenSaved, setTokenSaved] = useState(false);
  useEffect(() => { if (profile?.fonnte_token) setWaToken(profile.fonnte_token); }, [profile]);
  const saveWaToken = async () => {
    setSavingToken(true);
    await supabase.from("schools").update({ fonnte_token: waToken.trim() || null }).eq("school_code", schoolCode);
    setSavingToken(false); setTokenSaved(true); setTimeout(() => setTokenSaved(false), 3000);
  };

  useEffect(() => {
    async function load() {
      const [c, s] = await Promise.all([
        supabase.from("classes").select("id,name").eq("school_code", schoolCode).order("name"),
        supabase.from("students").select("id,nis,full_name,class_id,parent_phone,is_active").eq("is_active", true).eq("school_code", schoolCode).order("full_name"),
      ]);
      if (!c.error) setClasses(c.data ?? []);
      if (!s.error) setStudents(s.data ?? []);
    }
    load();
  }, [schoolCode]);

  const targets = useMemo(() => students.filter(s => classId === "ALL" || s.class_id === classId), [students, classId]);
  const valid = useMemo(() => targets.filter(s => {
    const p = (s.parent_phone ?? "").replace(/\D/g, "");
    return p.length >= 9 && p.length <= 15;
  }), [targets]);

  const className = (id: string | null) => classes.find(c => c.id === id)?.name ?? "-";
  const personalize = (s: Student) => message
    .replaceAll("{nama_siswa}", s.full_name)
    .replaceAll("{nis}", s.nis)
    .replaceAll("{kelas}", className(s.class_id));

  const preview = targets[0] ? personalize(targets[0]) : message;

  const insertTag = (tag: string) => setMessage(v => `${v}${tag}`);

  const sendBroadcast = async () => {
    if (!valid.length || !message.trim() || sending) return;
    if (!window.confirm(`Kirim pesan kepada ${valid.length} nomor WhatsApp?`)) return;
    setSending(true);
    setProgress(0);
    setLogs([]);
    const results: Log[] = [];
    for (let i = 0; i < valid.length; i++) {
      const student = valid[i];
      const phone = (student.parent_phone ?? "").replace(/\D/g, "");
      try {
        const response = await fetch("/api/broadcast/send", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ phone, message: personalize(student), school_code: schoolCode }),
        });
        const data = await response.json().catch(() => ({}));
        results.push({
          name: student.full_name,
          phone,
          status: response.ok && data.success !== false ? "Terkirim" : "Gagal",
          message: data.message ?? (response.ok ? "Pesan terkirim" : "Pengiriman gagal"),
        });
      } catch {
        results.push({ name: student.full_name, phone, status: "Gagal", message: "Koneksi gagal" });
      }
      setLogs([...results]);
      setProgress(i + 1);
      if (i < valid.length - 1) await new Promise(resolve => setTimeout(resolve, Math.max(1, delay) * 1000));
    }
    setSending(false);
  };

  return (
    <AdminPinGate schoolCode={schoolCode} schoolName={schoolName} isActive={profile?.is_active} expectedPin={profile?.admin_pin}>
    <main className="min-h-screen bg-slate-50 p-4 text-slate-800 md:p-8">
      <div className="mx-auto max-w-5xl space-y-6">
        <header className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Megaphone className="text-emerald-600" size={30} />
            <div><h1 className="text-xl font-bold">Broadcast WhatsApp</h1><p className="text-sm text-slate-500">{schoolName}</p></div>
          </div>
          <Link href={`/dashboard${query}`} className="flex items-center gap-2 rounded-lg border bg-white px-3 py-2 text-sm"><ArrowLeft size={16} /> Data Siswa</Link><button type="button" onClick={() => { clearSchoolSession(schoolCode); window.location.reload(); }} className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-bold text-rose-700 hover:bg-rose-100">Keluar</button>
        </header>

        <section className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div><h2 className="text-sm font-bold text-slate-900">Pengaturan WhatsApp Gateway Sekolah (Fonnte)</h2><p className="text-xs text-slate-500">Tempel Token Device dari akun <a href="https://fonnte.com" target="_blank" rel="noreferrer" className="text-emerald-600 underline font-semibold">fonnte.com</a> milik sekolah agar pesan terkirim dari nomor WA sekolah.</p></div>
            {tokenSaved && <span className="text-xs font-bold text-emerald-600">Token WA Tersimpan!</span>}
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <input type="password" value={waToken} onChange={e => setWaToken(e.target.value)} placeholder="Masukkan Token Fonnte Sekolah..." className="flex-1 rounded-lg border px-3 py-2 text-sm font-mono" />
            <button type="button" onClick={saveWaToken} disabled={savingToken} className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800">{savingToken ? "Menyimpan..." : "Simpan Token WA"}</button>
          </div>
        </section>

        <section className="space-y-4 rounded-2xl border bg-white p-5 shadow-sm">
          <div className="grid gap-4 md:grid-cols-2">
            <label className="text-sm font-semibold">Penerima
              <select value={classId} onChange={e => setClassId(e.target.value)} className="mt-2 w-full rounded-lg border p-3">
                <option value="ALL">Semua Siswa Aktif</option>
                {classes.map(c => <option key={c.id} value={c.id}>Kelas {c.name}</option>)}
              </select>
            </label>
            <label className="text-sm font-semibold">Jeda Pengiriman (detik)
              <input type="number" min={1} value={delay} onChange={e => setDelay(Math.max(1, Number(e.target.value)))} className="mt-2 w-full rounded-lg border p-3" />
            </label>
          </div>
          <div className="flex flex-wrap gap-4 text-sm">
            <span className="flex items-center gap-2"><Users size={17} /> {targets.length} siswa</span>
            <span className="font-semibold text-emerald-700">{valid.length} nomor WA valid</span>
          </div>
          <label className="block text-sm font-semibold">Pesan Broadcast
            <textarea rows={6} value={message} onChange={e => setMessage(e.target.value)} className="mt-2 w-full rounded-lg border p-3 font-normal" />
          </label>
          <div className="flex flex-wrap gap-2">
            {["{nama_siswa}", "{nis}", "{kelas}"].map(tag => <button key={tag} type="button" onClick={() => insertTag(tag)} className="rounded-lg bg-slate-100 px-3 py-2 text-xs font-semibold hover:bg-slate-200">{tag}</button>)}
          </div>
          <div className="rounded-xl border border-emerald-100 bg-emerald-50 p-4">
            <p className="mb-2 text-xs font-bold uppercase text-emerald-800">Live Preview</p>
            <p className="whitespace-pre-wrap text-sm">{preview || "Pesan belum diisi."}</p>
          </div>
          <button onClick={sendBroadcast} disabled={sending || !valid.length || !message.trim()} className="flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 p-3 font-bold text-white hover:bg-emerald-700 disabled:opacity-50">
            <Send size={18} /> {sending ? `Mengirim ${progress} / ${valid.length}` : "Kirim Broadcast"}
          </button>
          {(sending || progress > 0) && <div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full bg-emerald-500 transition-all" style={{ width: `${valid.length ? progress / valid.length * 100 : 0}%` }} /></div>}
        </section>

        <section className="rounded-2xl border bg-white p-5 shadow-sm">
          <h2 className="mb-4 font-bold">Log Pengiriman ({progress} / {valid.length})</h2>
          {logs.length === 0 ? <p className="text-sm text-slate-400">Belum ada pengiriman.</p> : <div className="max-h-96 space-y-2 overflow-y-auto">
            {logs.map((log, i) => <div key={`${log.phone}-${i}`} className="flex flex-wrap justify-between gap-2 rounded-lg border p-3 text-sm">
              <div><p className="font-semibold">{log.name}</p><p className="text-xs text-slate-500">{log.phone} · {log.message}</p></div>
              <span className={log.status === "Terkirim" ? "font-bold text-emerald-600" : "font-bold text-red-600"}>{log.status}</span>
            </div>)}
          </div>}
        </section>
      </div>
    <p className="mt-6 text-center text-xs text-slate-400">ajay@TEKNOKARYA</p>
    </main>
    </AdminPinGate>
  );
}
export default function BroadcastPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center">Memuat Broadcast...</div>}>
      <BroadcastContent />
    </Suspense>
  );
}
