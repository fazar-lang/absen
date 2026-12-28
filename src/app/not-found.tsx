import React from "react";
import Link from "next/link";
import { ShieldAlert, ArrowLeft } from "lucide-react";

export default function NotFound() {
  return (
    <main className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-white rounded-2xl border border-slate-200 p-8 text-center shadow-lg space-y-4">
        <ShieldAlert className="w-12 h-12 text-slate-400 mx-auto" />
        <h1 className="text-xl font-extrabold text-slate-900">Halaman Tidak Ditemukan (404)</h1>
        <p className="text-sm text-slate-600">Tautan yang Anda buka tidak tersedia atau parameter sekolah tidak sesuai. Pastikan Anda menggunakan tautan resmi dari Admin sekolah.</p>
        <Link href="/" className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-bold text-white hover:bg-slate-800"><ArrowLeft size={16} /> Kembali ke Beranda</Link>
      </div>
    </main>
  );
}
