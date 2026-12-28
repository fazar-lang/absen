import { isSupabaseConfigured, supabase } from "./supabase";

export interface SchoolProfile {
  school_code: string; school_name: string; logo_url: string | null;
  check_in_limit: string; check_out_start?: string; enable_checkout?: boolean;
  is_active: boolean; valid_until?: string; admin_pin?: string;
  teacher_pin?: string; scanner_pin?: string; fonnte_token?: string | null;
  allow_card_print?: boolean; allow_scanner_mode?: boolean;
}

export async function getSchoolProfile(codeParam?: string | null): Promise<SchoolProfile> {
  const code = (codeParam || "KNF").trim().toUpperCase();
  if (!isSupabaseConfigured) {
    const previewName = "SMAIT KAHURIPAN NURULFALAH";
    if (typeof document !== "undefined") document.title = `Absensi ${previewName}`;
    return {
      school_code: code,
      school_name: previewName,
      logo_url: null,
      check_in_limit: "07:00:00",
      check_out_start: "12:00:00",
      enable_checkout: true,
      is_active: true,
      allow_card_print: true,
      allow_scanner_mode: true,
    };
  }
  const { data } = await supabase.from("schools").select("*").eq("school_code", code).maybeSingle();
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
  if (typeof document !== "undefined" && data?.school_name) document.title = `Absensi ${data.school_name}`;
  if (data) return { ...data, is_active: Boolean(data.is_active && (!data.valid_until || data.valid_until >= today)) };
  return { school_code: code, school_name: "KODE SEKOLAH TIDAK TERDAFTAR", logo_url: null, check_in_limit: "07:00:00", check_out_start: "12:00:00", enable_checkout: true, is_active: false };
}
