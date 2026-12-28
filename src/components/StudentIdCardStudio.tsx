"use client";
import React, { useEffect, useRef, useState } from "react";
import JsBarcode from "jsbarcode";
import QRCode from "qrcode";
import { Printer, Upload, RotateCcw, User, Lock, Unlock, MessageCircle } from "lucide-react";
const DEV_WA = process.env.NEXT_PUBLIC_DEVELOPER_WA || "6287810945837";

export interface CardStudent { id: string; nis: string; full_name: string; class_name: string; barcode_token: string; photo_url?: string | null; }
export interface CardConfig { orientation: "landscape" | "portrait"; theme: string; bgImage: string | null; bgScale: number; bgX: number; bgY: number; textY: number; lightText: boolean; bgOpacity?: number; textX?: number; barcodeY?: number; fullTemplate?: boolean; showLogo?: boolean; showPhoto?: boolean; showClass?: boolean; photoShape?: "square" | "rounded" | "circle"; photoSize?: number; photoX?: number; photoY?: number; codeType?: 'both' | 'qr' | 'barcode'; codeScale?: number; }
export function LocalBarcode({ value, height = 30, mode = "qr", scale = 100 }: { value: string; height?: number; mode?: "both" | "qr" | "barcode"; scale?: number }) {
  const ref = useRef<SVGSVGElement | null>(null);
  const [qrUrl, setQrUrl] = useState("");
  const f = (scale || 100) / 100;
  const barH = Math.round(height * f);
  useEffect(() => {
    if (!value) return;
    if (ref.current && mode !== "qr") {
      try { JsBarcode(ref.current, value, { format: "CODE128", width: mode === "barcode" ? 1.8 : 1.4, height: barH, displayValue: false, margin: 8, background: "#ffffff", lineColor: "#000000" }); } catch {}
    }
    if (mode !== "barcode") {
      QRCode.toDataURL(value, { width: 320, margin: 2, errorCorrectionLevel: "M" }).then(setQrUrl).catch(() => {});
    }
  }, [value, barH, mode]);
  const qrSize = Math.round((mode === "qr" ? 74 : height + 18) * f);
  return (
    <div className="flex items-center justify-center gap-2 rounded bg-white">
      {mode !== "barcode" && qrUrl && <img src={qrUrl} alt="QR" style={{ width: qrSize, height: qrSize }} className="shrink-0 object-contain" />}
      {mode !== "qr" && <svg ref={ref} className={`block rounded bg-white ${mode === "both" ? "max-w-[70%]" : "max-w-full"}`} />}
    </div>
  );
}

export function SingleIdCard({ student, schoolName, logoUrl, cfg }: { student: CardStudent; schoolName: string; logoUrl?: string | null; cfg: CardConfig }) {
  const isPort = cfg.orientation === "portrait", showCls = cfg.showClass === true, bars: Record<string, string> = { emerald: "#059669", navy: "#1e3a8a", maroon: "#881337", slate: "#0f172a" };
  const sz = Math.round((isPort ? 54 : 44) * ((cfg.photoSize ?? 100) / 100)), shp = cfg.photoShape === "circle" ? "rounded-full" : cfg.photoShape === "square" ? "rounded-none" : "rounded-lg";
  const photoBox = cfg.showPhoto !== false ? <div style={{ width: sz, height: sz, transform: `translate(${cfg.photoX ?? 0}px, ${cfg.photoY ?? 0}px)` }} className={`shrink-0 overflow-hidden border-2 border-white bg-slate-200 shadow-md flex items-center justify-center ${shp}`}>{student.photo_url ? <img src={student.photo_url} alt="" className="h-full w-full object-cover" /> : <User size={Math.round(sz * 0.5)} className="text-slate-400" />}</div> : null;
  const codeVal = (cfg.codeType || "qr") === "qr" ? (student.nis || student.barcode_token) : student.barcode_token;
  const codeLabel = (cfg.codeType || "qr") === "qr" ? `NISN: ${student.nis}` : student.barcode_token;
  const qrBox = (
    <div style={{ transform: `translateY(${cfg.barcodeY ?? 0}px)` }} className="relative z-10 mx-auto w-fit rounded-xl border border-slate-200/90 bg-white px-2.5 py-1.5 text-center text-slate-900 shadow-2xs">
      <LocalBarcode value={codeVal} height={isPort ? 26 : 22} mode={cfg.codeType || "qr"} scale={cfg.codeScale ?? 92} />
      <div className="mt-0.5 font-mono text-[8px] font-bold tracking-tight">{codeLabel}</div>
    </div>
  );
  return (
    <article style={{ width: isPort ? "54mm" : "85.6mm", height: isPort ? "85.6mm" : "54mm" }} className="id-card-item relative flex flex-col justify-between overflow-hidden rounded-xl border border-slate-300 bg-white shadow-sm select-none">
      {cfg.bgImage && <img src={cfg.bgImage} alt="" style={{ opacity: (cfg.bgOpacity ?? (cfg.fullTemplate ? 100 : 10)) / 100, transform: `translate(${cfg.bgX}px, ${cfg.bgY}px) scale(${cfg.bgScale / 100})` }} className="pointer-events-none absolute inset-0 h-full w-full object-cover" />}
      {!cfg.bgImage && logoUrl && <div className="pointer-events-none absolute inset-x-0 bottom-0 top-9 flex items-center justify-center p-2" style={{ opacity: (cfg.bgOpacity ?? 10) / 100, transform: `translate(${cfg.bgX || 0}px, ${cfg.bgY || 0}px) scale(${(cfg.bgScale || 100) / 100})` }}><img src={logoUrl} alt="" className="max-h-[82%] max-w-[82%] object-contain" /></div>}
      <div style={{ backgroundColor: cfg.fullTemplate ? "transparent" : (bars[cfg.theme] || bars.emerald) }} className={`relative z-10 flex items-center gap-2 px-3 py-2 text-white ${cfg.fullTemplate ? "opacity-0" : ""}`}>{cfg.showLogo !== false && logoUrl && <img src={logoUrl} alt="" className="h-6 w-6 rounded bg-white p-0.5 object-contain" />}<div className="min-w-0"><div className="truncate text-[10px] font-extrabold uppercase tracking-wide">{schoolName}</div><div className="text-[7px] tracking-wider opacity-90">KARTU PELAJAR & ABSENSI NISN</div></div></div>
      {isPort ? (
        <>
          <div style={{ transform: `translate(${cfg.textX ?? 0}px, ${cfg.textY ?? 0}px)` }} className={`relative z-10 flex flex-1 flex-col items-center justify-center gap-2 px-3 text-center ${cfg.bgImage && cfg.lightText ? "text-white drop-shadow" : "text-slate-900"}`}>
            {photoBox}
            <div className="min-w-0 w-full">
              <div className="line-clamp-2 text-[12px] font-extrabold leading-tight">{student.full_name}</div>
              {showCls && <div className="mt-1 text-[9px] font-bold opacity-85">Kelas: {student.class_name}</div>}
            </div>
          </div>
          <div className="pb-2.5">{qrBox}</div>
        </>
      ) : (
        <div className="relative z-10 flex flex-1 items-center justify-between gap-2.5 px-3 py-2">
          <div style={{ transform: `translate(${cfg.textX ?? 0}px, ${cfg.textY ?? 0}px)` }} className={`flex min-w-0 flex-1 items-center gap-2.5 text-left ${cfg.bgImage && cfg.lightText ? "text-white drop-shadow" : "text-slate-900"}`}>
            {photoBox}
            <div className="min-w-0 flex-1">
              <div className="line-clamp-2 text-[11.5px] font-extrabold leading-tight">{student.full_name}</div>
              {showCls && <div className="mt-1 text-[8.5px] font-bold opacity-85">Kelas: {student.class_name}</div>}
            </div>
          </div>
          <div className="shrink-0">{qrBox}</div>
        </div>
      )}
    </article>
  );
}

export function StudentIdCardStudio(p: { students: CardStudent[]; schoolName: string; logoUrl?: string | null; classes: { id: string; name: string }[]; selectedClass: string; onClassChange: (c: string) => void; cfg: CardConfig; setCfg: (c: CardConfig) => void; schoolCode?: string; onPrintClass: () => void; allowCardPrint?: boolean; onDevUnlock?: () => void; onDevLock?: () => void }) {
  const [devOpen, setDevOpen] = useState(false);
  const [showAdv, setShowAdv] = useState(false);
  const [askPin, setAskPin] = useState(false);
  const [pinVal, setPinVal] = useState("");
  const [pkg, setPkg] = useState("PVC + Lanyard Custom");
  const [addScan, setAddScan] = useState(false);
  const unlocked = p.allowCardPrint === true || devOpen;
  const orderWa = () => { const cls = p.selectedClass === "ALL" ? "Semua Kelas" : (p.classes.find((c) => c.id === p.selectedClass)?.name || p.selectedClass); const msg = ["Assalamu'alaikum / Halo Admin *TEKNOKARYA*,", `Perkenalkan, kami dari *${p.schoolName}* (Kode: ${p.schoolCode || "-"}) ingin memesan cetak kartu siswa resmi:`, "", `• *Target Cetak:* ${cls}`, `• *Jumlah Kartu:* ${p.students.length} siswa`, `• *Pilihan Paket:* ${pkg}`, `• *Tambah Scanner Gerbang:* ${addScan ? "Ya, sekalian pesan paket Scanner" : "Belum perlu"}`, "", "Mohon info rincian biaya, pengiriman data siswa/foto, dan estimasi pengerjaannya. Terima kasih."].join("\n"); window.open("https://wa.me/" + DEV_WA + "?text=" + encodeURIComponent(msg), "_blank", "noopener,noreferrer"); };
  const sample = p.students.find((s) => s.photo_url) || p.students[0] || { id: "1", nis: "2026001", full_name: "Ahmad Fauzi", class_name: "10A", barcode_token: "KNF-2026001" };
  const upd = (patch: Partial<CardConfig>) => { const next = { ...p.cfg, ...patch }; p.setCfg(next); localStorage.setItem("card_cfg_" + p.schoolName, JSON.stringify(next)); };
  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => { const f = e.target.files?.[0]; if (!f) return; const r = new FileReader(); r.onload = () => { if (typeof r.result === "string") upd({ bgImage: r.result, bgOpacity: p.cfg.fullTemplate ? 100 : 20, bgScale: p.cfg.fullTemplate ? 100 : 55 }); }; r.readAsDataURL(f); };
  const setMode = (full: boolean) => upd({ fullTemplate: full, bgOpacity: p.cfg.bgImage ? (full ? 100 : 20) : p.cfg.bgOpacity, bgScale: full ? 100 : p.cfg.bgScale, bgX: 0, bgY: 0, lightText: full ? p.cfg.lightText : false });

  return (
    <div className="mb-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div><h2 onDoubleClick={() => { if (devOpen) { setDevOpen(false); setShowAdv(false); setAskPin(false); p.onDevLock?.(); } else if (!p.allowCardPrint) { setAskPin((v) => !v); setPinVal(""); } }} className="select-none text-base font-bold text-slate-900">{unlocked ? "Studio Desain & Cetak Kartu Siswa" : "Studio Desain Kartu Siswa"}</h2><p className="text-xs text-slate-500">Pilih mode kartu standar atau template desain percetakan sekolah</p></div>
        <div className="flex flex-wrap items-center gap-2"><select value={p.selectedClass} onChange={(e) => p.onClassChange(e.target.value)} className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700"><option value="ALL">Semua Kelas ({p.students.length})</option>{p.classes.map((c) => <option key={c.id} value={c.id}>Kelas {c.name}</option>)}</select>{unlocked && <button type="button" onClick={() => setShowAdv((v) => !v)} className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-slate-100 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-200"><Unlock size={14} className="text-blue-600" /> Pengaturan Advance</button>}{unlocked && <button type="button" onClick={p.onPrintClass} className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700"><Printer size={15} /> Cetak / PDF ({p.students.length} Kartu)</button>}</div>
      </div>
      <div className="mt-4 grid gap-5 lg:grid-cols-2"><div className="space-y-2.5 text-xs">
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 space-y-2">
          <div className="font-bold text-emerald-900">Pesan Cetak Kartu PVC Resmi TEKNOKARYA</div>
          <p className="text-[11px] text-emerald-800">Bahan PVC tebal standar ATM, barcode tajam 100% terbaca scanner gerbang.</p>
          <select value={pkg} onChange={(e) => setPkg(e.target.value)} className="w-full rounded-lg border border-emerald-300 bg-white px-2.5 py-1.5 font-semibold text-slate-700">
            <option value="Kartu PVC Saja">Paket 1: Kartu PVC Saja</option>
            <option value="PVC + Lanyard Custom + Holder">Paket 2: Kartu PVC + Lanyard Custom + Holder</option>
            <option value="Kartu Susulan / Pengganti Hilang">Paket 3: Kartu Susulan / Pengganti Kartu Hilang</option>
          </select>
          <label className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-900"><input type="checkbox" checked={addScan} onChange={(e) => setAddScan(e.target.checked)} /> Sekalian pesan Alat Scanner Barcode Gerbang</label>
          <button type="button" onClick={orderWa} className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-600 py-2 font-bold text-white hover:bg-emerald-700"><MessageCircle size={14} /> Pesan via WhatsApp ({p.students.length} Kartu)</button>
        </div>
        {askPin && !unlocked && <form onSubmit={(e) => { e.preventDefault(); if (pinVal === "TEKNOKARYA2026") { setDevOpen(true); setAskPin(false); setShowAdv(true); p.onDevUnlock?.(); } else alert("Kode Super Admin salah!"); }} className="rounded-xl border border-amber-300 bg-amber-50 p-3 space-y-2"><div className="font-bold text-amber-900">Masukkan Kode Akses Super Admin</div><div className="flex gap-1.5"><input type="password" value={pinVal} onChange={(e) => setPinVal(e.target.value)} placeholder="Kode Super Admin..." className="flex-1 rounded-lg border bg-white px-2.5 py-1.5 font-mono" required /><button type="submit" className="rounded-lg bg-amber-600 px-3 py-1.5 font-bold text-white">Buka</button><button type="button" onClick={() => setAskPin(false)} className="rounded-lg bg-white px-2.5 py-1.5 font-bold text-slate-600">Batal</button></div></form>}
        {unlocked && showAdv && (<>
        <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1"><button type="button" onClick={() => setMode(false)} className={`rounded-lg py-1.5 font-bold ${!p.cfg.fullTemplate ? "bg-white text-emerald-700 shadow-sm" : "text-slate-600"}`}>1. Kartu Standar + Watermark</button><button type="button" onClick={() => setMode(true)} className={`rounded-lg py-1.5 font-bold ${p.cfg.fullTemplate ? "bg-white text-blue-700 shadow-sm" : "text-slate-600"}`}>2. Template Kartu Utuh</button></div>
        <div className="flex flex-wrap items-center gap-2"><span className="font-bold text-slate-600">Jenis Kode:</span>{[["qr","QR Besar"],["both","Gabungan"],["barcode","Garis"]].map(([v,l])=><button key={v} type="button" onClick={()=>upd({codeType:v as any})} className={`rounded px-2 py-1 font-bold ${(p.cfg.codeType||"both")===v?"bg-blue-600 text-white":"bg-slate-100"}`}>{l}</button>)}<span className="font-bold text-slate-600">Orientasi:</span><button type="button" onClick={() => upd({ orientation: "landscape" })} className={`rounded-lg px-3 py-1 font-bold ${p.cfg.orientation === "landscape" ? "bg-emerald-600 text-white" : "bg-slate-100"}`}>Landscape</button><button type="button" onClick={() => upd({ orientation: "portrait" })} className={`rounded-lg px-3 py-1 font-bold ${p.cfg.orientation === "portrait" ? "bg-emerald-600 text-white" : "bg-slate-100"}`}>Portrait</button></div><div className="space-y-1.5 rounded-xl border border-emerald-200 bg-emerald-50/60 p-2.5"><div className="font-bold text-emerald-900">Jenis Kode Kartu:</div><div className="flex flex-wrap gap-1.5">{([["qr", "QR Besar (Kamera HP/Laptop)"], ["both", "Gabungan (QR + Garis)"], ["barcode", "Garis Saja (Alat Laser)"]] as const).map(([val, lbl]) => <button key={val} type="button" onClick={() => upd({ codeType: val })} className={`rounded-lg px-2.5 py-1 text-[11px] font-bold ${(p.cfg.codeType || "qr") === val ? "bg-emerald-600 text-white" : "bg-white border border-slate-200 text-slate-700"}`}>{lbl}</button>)}</div><div className="pt-1"><span>Ukuran Kode ({p.cfg.codeScale ?? 100}%):</span><input type="range" min={80} max={140} value={p.cfg.codeScale ?? 100} onChange={(e) => upd({ codeScale: Number(e.target.value) })} className="w-full accent-emerald-600" /></div></div>
        {!p.cfg.fullTemplate && <div className="flex flex-wrap items-center gap-2"><span className="font-bold text-slate-600">Warna Header:</span>{["emerald", "navy", "maroon", "slate"].map((c) => <button key={c} type="button" onClick={() => upd({ theme: c })} className={`rounded-lg px-2.5 py-1 font-bold capitalize ${p.cfg.theme === c ? "ring-2 ring-emerald-500 bg-slate-100" : "bg-slate-50"}`}>{c}</button>)}</div>}
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5">
          <label className="flex cursor-pointer items-center gap-1.5 font-bold text-slate-700"><input type="checkbox" checked={!!p.cfg.showClass} onChange={(e) => upd({ showClass: e.target.checked })} /> Tampilkan Kelas</label><label className="flex cursor-pointer items-center gap-1.5 font-bold text-slate-700"><input type="checkbox" checked={!!p.cfg.showPhoto} onChange={(e) => upd({ showPhoto: e.target.checked })} /> Tampilkan Foto Siswa</label>
          {p.cfg.showPhoto && <div className="flex flex-wrap items-center gap-1.5">{(["rounded", "square", "circle"] as const).map((sh) => <button key={sh} type="button" onClick={() => upd({ photoShape: sh })} className={`rounded px-2 py-0.5 text-[11px] font-bold capitalize ${(p.cfg.photoShape || "rounded") === sh ? "bg-blue-600 text-white" : "bg-white border"}`}>{sh}</button>)}</div>}
          {p.cfg.showPhoto && <div className="grid w-full grid-cols-3 gap-2 pt-1"><div><span>Ukuran ({p.cfg.photoSize ?? 100}%):</span><input type="range" min={60} max={150} value={p.cfg.photoSize ?? 100} onChange={(e) => upd({ photoSize: Number(e.target.value) })} className="w-full accent-blue-600" /></div><div><span>Foto X ({p.cfg.photoX ?? 0}px):</span><input type="range" min={-80} max={80} value={p.cfg.photoX ?? 0} onChange={(e) => upd({ photoX: Number(e.target.value) })} className="w-full accent-blue-600" /></div><div><span>Foto Y ({p.cfg.photoY ?? 0}px):</span><input type="range" min={-50} max={50} value={p.cfg.photoY ?? 0} onChange={(e) => upd({ photoY: Number(e.target.value) })} className="w-full accent-blue-600" /></div></div>}
        </div>
        <div className="flex flex-wrap items-center gap-2"><label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-dashed border-emerald-400 bg-emerald-50 px-3 py-1.5 font-bold text-emerald-700"><Upload size={14} /> {p.cfg.fullTemplate ? "Unggah Desain Kartu Utuh" : "Unggah Watermark Tengah"}<input type="file" accept="image/*" onChange={handleFile} className="hidden" /></label>{p.cfg.bgImage && <button type="button" onClick={() => upd({ bgImage: null, bgScale: 100, bgX: 0, bgY: 0, bgOpacity: 100, textX: 0, textY: 0, barcodeY: 0, lightText: false })} className="inline-flex items-center gap-1 rounded-lg bg-red-50 px-2.5 py-1.5 font-bold text-red-600"><RotateCcw size={13} /> Reset</button>}</div>
        {(p.cfg.bgImage || p.cfg.fullTemplate) && <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-2.5"><div><span className="font-semibold">Zoom ({p.cfg.bgScale}%):</span><input type="range" min={15} max={160} value={p.cfg.bgScale} onChange={(e) => upd({ bgScale: Number(e.target.value) })} className="w-full accent-emerald-600" /></div><div><span className="font-semibold">Opasitas ({p.cfg.bgOpacity ?? (p.cfg.fullTemplate ? 100 : 20)}%):</span><input type="range" min={10} max={100} value={p.cfg.bgOpacity ?? (p.cfg.fullTemplate ? 100 : 20)} onChange={(e) => upd({ bgOpacity: Number(e.target.value) })} className="w-full accent-emerald-600" /></div><div><span className="font-semibold">Geser Latar X ({p.cfg.bgX}%):</span><input type="range" min={-80} max={80} value={p.cfg.bgX} onChange={(e) => upd({ bgX: Number(e.target.value) })} className="w-full accent-emerald-600" /></div><div><span className="font-semibold">Geser Latar Y ({p.cfg.bgY}%):</span><input type="range" min={-80} max={80} value={p.cfg.bgY} onChange={(e) => upd({ bgY: Number(e.target.value) })} className="w-full accent-emerald-600" /></div><div><span className="font-semibold">Teks X ({p.cfg.textX ?? 0}px):</span><input type="range" min={-60} max={60} value={p.cfg.textX ?? 0} onChange={(e) => upd({ textX: Number(e.target.value) })} className="w-full accent-emerald-600" /></div><div><span className="font-semibold">Teks Y ({p.cfg.textY}px):</span><input type="range" min={-40} max={60} value={p.cfg.textY} onChange={(e) => upd({ textY: Number(e.target.value) })} className="w-full accent-emerald-600" /></div><div><span className="font-semibold">Barcode Y ({p.cfg.barcodeY ?? 0}px):</span><input type="range" min={-30} max={20} value={p.cfg.barcodeY ?? 0} onChange={(e) => upd({ barcodeY: Number(e.target.value) })} className="w-full accent-emerald-600" /></div><label className="flex items-center gap-2 font-semibold pt-4"><input type="checkbox" checked={p.cfg.lightText} onChange={(e) => upd({ lightText: e.target.checked })} /> Teks Putih</label></div>}
        </>)}
      </div>
      <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-slate-100/70 p-4"><span className="mb-2 text-[11px] font-bold uppercase text-slate-500">Live Preview Kartu</span><SingleIdCard student={sample} schoolName={p.schoolName} logoUrl={p.logoUrl} cfg={p.cfg} /></div>
    </div></div>
  );
}
