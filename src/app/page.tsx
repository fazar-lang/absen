"use client";
import React, { useEffect, useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { getSchoolProfile, SchoolProfile } from "@/lib/school";
import { QrCode, LayoutDashboard, Users, MessageSquare, UserCheck, School, AlertTriangle, FileText } from "lucide-react";

function HomeContent() {
  const searchParams = useSearchParams();
  const schoolParam = searchParams.get("sekolah");
  const [profile, setProfile] = useState<SchoolProfile | null>(null);

  useEffect(() => {
    getSchoolProfile(schoolParam).then(setProfile);
  }, [schoolParam]);

  const query = schoolParam ? `?sekolah=${schoolParam.toUpperCase()}` : "";
  const schoolName = profile?.school_name || "SMAIT KAHURIPAN NURULFALAH";
  const isSuspended = profile && !profile.is_active;

  const menus = [
    { title: "Layar Pemindai (Gerbang)", desc: "Scan kartu barcode masuk & pulang realtime", href: `/scan${query}`, icon: QrCode, color: "bg-emerald-600" },
    { title: "Dashboard Kepsek & Guru", desc: "Monitoring kehadiran live & filter kelas", href: `/dashboard${query}`, icon: LayoutDashboard, color: "bg-blue-600" },
    { title: "Data Siswa & Cetak Kartu", desc: "Kelola data siswa, impor Excel, cetak barcode", href: `/admin/students${query}`, icon: Users, color: "bg-indigo-600" },
    { title: "Broadcast Pengumuman WA", desc: "Kirim pesan personal ke nomor WhatsApp wali murid", href: `/admin/broadcast${query}`, icon: MessageSquare, color: "bg-teal-600" },
  ];

  if (isSuspended) {
    return (
      <main className="min-h-screen bg-[#F8F7F4] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white rounded-lg border border-[#E4E4E7] p-8 text-center space-y-4">
          <AlertTriangle className="w-10 h-10 text-[#B45309] mx-auto" />
          <h1 className="text-xl font-serif font-bold text-[#18181B]">Lisensi Sekolah Tidak Aktif</h1>
          <p className="text-sm text-[#52525B] leading-relaxed">
            Akses sistem absensi untuk <strong>{schoolName}</strong> sedang dinonaktifkan. Silakkan hubungi administrator TEKNOKARYA.
          </p>
          <div className="pt-2">
            <Link
              href="/superadmin"
              className="inline-flex items-center justify-center gap-2 rounded-md bg-[#0F5132] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0B3D26] transition-colors duration-200"
            >
              Masuk Panel Superadmin
            </Link>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#F8F7F4] text-[#18181B] p-6 md:p-12">
      <div className="max-w-4xl mx-auto space-y-10">
        <div className="text-center space-y-3 border-b border-[#E4E4E7] pb-8">
          {profile?.logo_url ? (
            <img
              src={profile.logo_url}
              alt={schoolName}
              className="w-20 h-20 object-contain mx-auto rounded-lg bg-white p-2 border border-[#E4E4E7]"
            />
          ) : (
            <div className="w-16 h-16 bg-[#0F5132] text-white rounded-lg flex items-center justify-center mx-auto">
              <School className="w-8 h-8" />
            </div>
          )}
          <h1 className="text-2xl md:text-3xl font-serif font-bold text-[#18181B] tracking-tight">{schoolName}</h1>
          <p className="text-sm md:text-base text-[#52525B]">Portal Internal Kepala Sekolah, Guru & Operator TU</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {menus.map((m) => {
            const Icon = m.icon;
            return (
              <Link
                key={m.title}
                href={m.href}
                className="group bg-white p-6 rounded-lg border border-[#E4E4E7] hover:border-[#0F5132] transition-colors duration-200 flex items-start gap-4"
              >
                <div className="bg-[#0F5132] text-white p-3 rounded-md shrink-0 transition-colors duration-200 group-hover:bg-[#0B3D26]">
                  <Icon className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-bold text-[#18181B] group-hover:text-[#0F5132] transition-colors duration-200">{m.title}</h2>
                  <p className="text-xs text-[#52525B] mt-1 leading-relaxed">{m.desc}</p>
                </div>
              </Link>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3">
          <a
            href="/SOP-dan-Panduan-TEKNOKARYA.pdf"
            download="SOP-dan-Panduan-Absensi-TEKNOKARYA.pdf"
            className="inline-flex items-center gap-2 rounded-md border border-[#D4D4D8] bg-white px-5 py-2.5 text-xs font-semibold text-[#0F5132] transition-colors duration-200 hover:border-[#0F5132]"
          >
            <FileText className="h-4 w-4" /> Unduh Buku Panduan & SOP Penggunaan (PDF)
          </a>
        </div>

        <footer className="flex flex-col sm:flex-row items-center justify-center gap-3 text-xs text-[#71717A] pt-4 border-t border-[#E4E4E7]">
          <span>ajay@TEKNOKARYA</span>
          <span className="hidden sm:inline">·</span>
          <Link href="/superadmin" className="text-[#0F5132] font-semibold hover:underline">
            Panel Superadmin
          </Link>
        </footer>
      </div>
    </main>
  );
}

export default function HomePage() {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center text-slate-500">Memuat identitas sekolah...</div>}>
      <HomeContent />
    </Suspense>
  );
}
