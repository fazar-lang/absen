"use client";
import React, { useEffect, useState } from "react";
import { Search, UserCheck } from "lucide-react";
import { supabase } from "@/lib/supabase";

interface Item {
  id: string;
  nis: string;
  full_name: string;
  barcode_token: string;
  classes: { name: string } | { name: string }[] | null;
}

interface Props {
  schoolCode: string;
  onSelectToken: (token: string) => void;
  disabled?: boolean;
}

export function ManualStudentSearch({ schoolCode, onSelectToken, disabled }: Props) {
  const [q, setQ] = useState("");
  const [list, setList] = useState<Item[]>([]);

  useEffect(() => {
    const t = q.trim();
    if (t.length < 2) { setList([]); return; }
    const id = setTimeout(async () => {
      const { data } = await supabase
        .from("students")
        .select("id, nis, full_name, barcode_token, classes(name)")
        .eq("school_code", schoolCode)
        .eq("is_active", true)
        .or(`nis.ilike.%${t}%,full_name.ilike.%${t}%`)
        .limit(6);
      setList((data as unknown as Item[]) || []);
    }, 200);
    return () => clearTimeout(id);
  }, [q, schoolCode]);

  return (
    <div onClick={(e) => e.stopPropagation()} className="w-full max-w-md rounded-2xl border border-slate-700 bg-slate-900 p-4 space-y-3">
      <div className="relative">
        <Search className="absolute left-3.5 top-3.5 h-4 w-4 text-slate-400" />
        <input
          type="text"
          autoFocus
          value={q}
          onChange={(e) => setQ(e.target.value)}
          disabled={disabled}
          placeholder="Ketik NISN atau nama siswa (min 2 huruf)..."
          className="w-full rounded-xl border border-slate-600 bg-slate-800 pl-10 pr-4 py-2.5 text-sm text-white outline-none focus:border-blue-500"
        />
      </div>
      {list.length > 0 && (
        <div className="divide-y divide-slate-800 rounded-xl border border-slate-800 bg-slate-950/70">
          {list.map((st) => {
            const cls = Array.isArray(st.classes) ? st.classes[0]?.name : st.classes?.name;
            return (
              <button
                key={st.id}
                type="button"
                disabled={disabled}
                onClick={() => { onSelectToken(st.barcode_token || st.nis); setQ(""); setList([]); }}
                className="w-full flex items-center justify-between px-3.5 py-2.5 text-left hover:bg-slate-800"
              >
                <div className="min-w-0 pr-2">
                  <p className="text-sm font-bold text-white truncate">{st.full_name}</p>
                  <p className="text-xs text-slate-400">NISN: {st.nis} • {cls || "-"}</p>
                </div>
                <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-bold text-white shrink-0">
                  <UserCheck size={14} /> Absen
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
