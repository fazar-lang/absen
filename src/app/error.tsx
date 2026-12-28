"use client";
import React from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";

export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-white rounded-2xl border border-slate-200 p-8 text-center shadow-lg space-y-4">
        <AlertTriangle className="w-12 h-12 text-amber-500 mx-auto" />
        <h1 className="text-xl font-extrabold text-slate-900">Gangguan Koneksi Sementara</h1>
        <p className="text-sm text-slate-600">Sistem mengalami gangguan jaringan saat memuat data. Silakan tekan tombol di bawah untuk memulihkan halaman.</p>
        <button onClick={() => reset()} className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-emerald-700"><RefreshCw size={16} /> Muat Ulang Halaman</button>
      </div>
    </main>
  );
}
