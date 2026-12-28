"use client";
import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ShieldCheck, Users, MessageSquare, LayoutDashboard, QrCode, UserCheck, LogOut } from "lucide-react";
import { clearSchoolSession } from "./RolePinGate";

export function isSchoolAdminSession(schoolCode: string, adminPin?: string): boolean {
  if (typeof window === "undefined" || !schoolCode) return false;
  const expected = (adminPin || "123456").trim();
  return sessionStorage.getItem(`tk_admin_${schoolCode}`) === expected;
}

export function AdminQuickNav({ schoolCode, adminPin, teacherPin, current }: { schoolCode: string; adminPin?: string; teacherPin?: string; current: "students" | "broadcast" | "dashboard" | "scan" | "ortu" }) {
  const [roleMode, setRoleMode] = useState<"none" | "admin" | "teacher">("none");

  useEffect(() => {
    if (typeof window === "undefined" || !schoolCode) return;
    const savedRole = sessionStorage.getItem(`tk_role_${schoolCode}`);
    if (savedRole === "admin" || isSchoolAdminSession(schoolCode, adminPin)) { setRoleMode("admin"); return; }
    if (current === "scan" && (savedRole === "teacher" || Boolean(sessionStorage.getItem(`tk_teacher_${schoolCode}`)))) { setRoleMode("teacher"); return; }
    setRoleMode("none");
  }, [schoolCode, adminPin, teacherPin, current]);

  if (roleMode === "none") return null;
  const q = `?sekolah=${encodeURIComponent(schoolCode)}`;

  if (roleMode === "teacher") {
    return (
      <div className="sticky top-0 z-50 border-b border-blue-900 bg-blue-950 px-3 py-2 text-white shadow-md print:hidden">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2">
          <Link href={`/dashboard${q}`} className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1 text-xs font-extrabold text-white shadow-sm transition hover:bg-blue-500">
            <ArrowLeft className="h-3.5 w-3.5" /> Kembali ke Dashboard Guru
          </Link>
          <span className="text-[11px] font-bold uppercase tracking-wider text-blue-200">Mode Guru Piket</span>
        </div>
      </div>
    );
  }

  const items = [
    { key: "students", label: "Admin TU", href: `/admin/students${q}`, icon: Users },
    { key: "broadcast", label: "Broadcast WA", href: `/admin/broadcast${q}`, icon: MessageSquare },
    { key: "dashboard", label: "Dashboard Guru", href: `/dashboard${q}`, icon: LayoutDashboard },
    { key: "scan", label: "Layar Scan", href: `/scan${q}`, icon: QrCode },
    { key: "ortu", label: "Portal Ortu", href: `/ortu${q}`, icon: UserCheck },
  ];

  return (
    <div className="sticky top-0 z-50 border-b border-slate-800 bg-slate-900 px-3 py-2 text-white shadow-md print:hidden">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {current !== "students" && (
            <Link href={`/admin/students${q}`} className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1 text-xs font-extrabold text-slate-950 shadow-sm transition hover:bg-amber-400">
              <ArrowLeft className="h-3.5 w-3.5" /> Kembali ke Admin
            </Link>
          )}
          <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-emerald-400">
            <ShieldCheck className="h-3.5 w-3.5" /> Akses Penuh Admin
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {items.map((it) => {
            const Icon = it.icon;
            const active = current === it.key;
            return (
              <Link
                key={it.key}
                href={it.href}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                  active ? "bg-emerald-600 text-white" : "bg-slate-800 text-slate-200 hover:bg-slate-700"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {it.label}
              </Link>
            );
          })}
          <button
            type="button"
            onClick={() => { clearSchoolSession(schoolCode); window.location.reload(); }}
            className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-bold text-white hover:bg-rose-700"
          >
            <LogOut className="h-3.5 w-3.5" /> Kunci
          </button>
        </div>
      </div>
    </div>
  );
}
