"use client";
import { ClassShiftModal } from "@/components/ClassShiftModal";
import { SchoolPinSettingsModal } from "@/components/SchoolPinSettingsModal";
import { clearSchoolSession } from "@/components/RolePinGate";
import { StudentIdCardStudio, SingleIdCard, CardConfig } from "@/components/StudentIdCardStudio";
import { AdminPinGate } from "@/components/AdminPinGate";
import { AdminQuickNav } from "@/components/AdminQuickNav";
import { ClassPromotionModal } from "@/components/ClassPromotionModal";
import { StudentEditModal, EditableStudent } from "@/components/StudentEditModal";
import { compressStudentPhoto } from "@/lib/imageCompress";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { getSchoolProfile, SchoolProfile } from "@/lib/school";
import Link from "next/link";
import {
  isSupabaseConfigured,
  supabase,
} from "@/lib/supabase";
import {
  ArrowLeft, Settings, School, GraduationCap, FileText, LogOut,
  Barcode,
  Camera,
  CheckCircle2,
  ChevronDown,
  Download,
  FileSpreadsheet,
  Loader2,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Trash2, Pencil,
  Users,
  X,
} from "lucide-react";

interface SchoolClass {
  id: string;
  name: string;
  grade_level: number;
  check_in_limit?: string | null;
  check_out_start?: string | null;
}

interface Student {
  id: string;
  nis: string;
  full_name: string;
  class_id: string | null;
  barcode_token: string;
  parent_phone: string | null;
  photo_url?: string | null;
  is_active: boolean;
  created_at?: string;
}

interface StudentForm {
  nis: string;
  full_name: string;
  class_name: string;
  parent_phone: string;
}

const INITIAL_FORM: StudentForm = {
  nis: "",
  full_name: "",
  class_name: "",
  parent_phone: "",
};

function getGradeLevel(className: string): number {
  const u = className.trim().toUpperCase();
  const num = u.match(/(\d+)/);
  if (num) return Number(num[1]);
  const rom: Record<string, number> = { XII: 12, XI: 11, X: 10, IX: 9, VIII: 8, VII: 7, VI: 6, V: 5, IV: 4, III: 3, II: 2, I: 1 };
  const r = u.match(/\b(XII|XI|X|IX|VIII|VII|VI|V|IV|III|II|I)\b/);
  return r ? rom[r[1]] : 1;
}

function parseCsvLine(line: string, delim = ","): string[] {
  const result: string[] = [];
  let current = "";
  let insideQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];

    if (char === '"') {
      if (insideQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        insideQuotes = !insideQuotes;
      }
    } else if (char === delim && !insideQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += char;
    }
  }

  result.push(current.trim());
  return result;
}

function parseImportText(text: string): StudentForm[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const columns = line.includes("\t")
        ? line.split("\t").map((value) => value.trim())
        : line.includes(";") ? parseCsvLine(line, ";") : parseCsvLine(line, ",");

      return {
        nis: columns[0] ?? "",
        full_name: columns[1] ?? "",
        class_name: columns[2] ?? "",
        parent_phone: columns[3] ?? "",
      };
    })
    .filter((row, index) => {
      const isHeader =
        index === 0 &&
        /^(sep=|nis|no\.?\s*induk|nomor\s*induk)$/i.test(row.nis.trim());

      return (
        !isHeader &&
        row.nis.trim() !== "" &&
        row.full_name.trim() !== "" &&
        row.class_name.trim() !== ""
      );
    });
}

function AdminStudentsContent() {
  const searchParams = useSearchParams();
  const schoolParam = searchParams.get("sekolah");
  const schoolCode = (schoolParam || "KNF").trim().toUpperCase();
  const query = schoolParam ? `?sekolah=${schoolCode}` : "";
  const [profile, setProfile] = useState<SchoolProfile | null>(null);
  const [showPinModal, setShowPinModal] = useState(false);
  const [showShiftModal, setShowShiftModal] = useState(false);
  const [showPromoModal, setShowPromoModal] = useState(false);
  const [editingStudent, setEditingStudent] = useState<EditableStudent | null>(null);
  const schoolName = profile?.school_name || "Memuat Sekolah...";
  useEffect(() => { getSchoolProfile(schoolParam).then(setProfile); }, [schoolParam]);

  const [students, setStudents] = useState<Student[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [form, setForm] = useState<StudentForm>(INITIAL_FORM);
  const [bulkText, setBulkText] = useState("");
  const [search, setSearch] = useState("");
  const [selectedClass, setSelectedClass] = useState("ALL");
  const [printOneId, setPrintOneId] = useState<string | null>(null);
  const [devCardUnlocked, setDevCardUnlocked] = useState(false);
  const canPrintCard = profile?.allow_card_print === true || devCardUnlocked;
  const [cardCfg, setCardCfg] = useState<CardConfig>({ orientation: "landscape", theme: "emerald", bgImage: null, bgScale: 100, bgX: 0, bgY: 0, textY: 0, lightText: false });
  useEffect(() => { try { const saved = localStorage.getItem("card_cfg_" + schoolName); if (saved) setCardCfg(JSON.parse(saved)); } catch {} }, [schoolName]);

  const [loading, setLoading] = useState(true);
  const [savingSingle, setSavingSingle] = useState(false);
  const [savingBulk, setSavingBulk] = useState(false);
  const [importMode, setImportMode] = useState<"merge" | "sync">("merge");
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [uploadingPhotoId, setUploadingPhotoId] = useState<string | null>(null);
  const [bulkPhotoProgress, setBulkPhotoProgress] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<"single" | "bulk">("single");
  const [showSingleForm, setShowSingleForm] = useState(true);
  const [notification, setNotification] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const showNotification = useCallback(
    (type: "success" | "error", message: string) => {
      setNotification({ type, message });
      window.setTimeout(() => setNotification(null), 4500);
    },
    []
  );

  const fetchData = useCallback(async () => {
    if (!isSupabaseConfigured) {
      setClasses([]);
      setStudents([]);
      setLoading(false);
      return;
    }
    setLoading(true);

    try {
      const [classResult, studentResult] = await Promise.all([
        supabase
          .from("classes")
          .select("id, name, grade_level, check_in_limit, check_out_start")
          .eq("school_code", schoolCode)
          .order("grade_level", { ascending: true })
          .order("name", { ascending: true }),

        supabase
          .from("students")
          .select(
            "*"
          )
          .eq("school_code", schoolCode)
          .order("full_name", { ascending: true }),
      ]);

      if (classResult.error) throw classResult.error;
      if (studentResult.error) throw studentResult.error;

      setClasses((classResult.data ?? []) as SchoolClass[]);
      setStudents((studentResult.data ?? []) as Student[]);
    } catch (error) {
      console.error("Gagal mengambil data siswa:", error);
      showNotification("error", "Gagal mengambil data siswa dari database.");
    } finally {
      setLoading(false);
    }
  }, [showNotification, schoolCode]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const classMap = useMemo(() => {
    return new Map(classes.map((item) => [item.id, item.name]));
  }, [classes, schoolCode]);

  const ensureClassExists = useCallback(
    async (className: string): Promise<string> => {
      const normalizedName = className.trim().toUpperCase();

      if (!normalizedName) {
        throw new Error("Nama kelas tidak boleh kosong.");
      }

      const existingClass = classes.find(
        (item) => item.name.trim().toUpperCase() === normalizedName
      );

      if (existingClass) {
        return existingClass.id;
      }

      const { data: foundClass, error: findError } = await supabase
        .from("classes")
        .select("id, name, grade_level, check_in_limit, check_out_start")
        .eq("school_code", schoolCode)
        .ilike("name", normalizedName)
        .maybeSingle();

      if (findError) throw findError;

      if (foundClass) {
        return foundClass.id;
      }

      const gradeLevel = getGradeLevel(normalizedName);

      if (!gradeLevel) {
        throw new Error(
          `Format kelas "${normalizedName}" tidak valid. Contoh: 10A, 11B, atau 12A.`
        );
      }

      const { data: insertedClass, error: insertError } = await supabase
        .from("classes")
        .insert({
          name: normalizedName,
          grade_level: gradeLevel,
          school_code: schoolCode,
        })
        .select("id")
        .single();

      if (insertError) {
        // Antisipasi apabila kelas yang sama dibuat oleh proses lain.
        const { data: retryClass, error: retryError } = await supabase
          .from("classes")
          .select("id")
          .eq("school_code", schoolCode)
          .ilike("name", normalizedName)
          .maybeSingle();

        if (retryError || !retryClass) throw insertError;
        return retryClass.id;
      }

      return insertedClass.id;
    },
    [classes, schoolCode]
  );

  const handleSingleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const nis = form.nis.trim();
    const fullName = form.full_name.trim();
    const className = form.class_name.trim().toUpperCase();
    const parentPhone = form.parent_phone.trim();

    if (!nis || !fullName || !className) {
      showNotification(
        "error",
        "NISN, nama lengkap, dan nama kelas wajib diisi."
      );
      return;
    }

    setSavingSingle(true);

    try {
      const classId = await ensureClassExists(className);

      const { error } = await supabase.from("students").insert({
        nis,
        full_name: fullName,
        class_id: classId,
        barcode_token: `${schoolCode}-${nis}`,
        school_code: schoolCode,
        parent_phone: parentPhone || null,
        is_active: true,
      });

      if (error) {
        if (error.code === "23505") {
          throw new Error(
            "NISN atau token barcode sudah terdaftar. Periksa kembali data siswa."
          );
        }
        throw error;
      }

      setForm(INITIAL_FORM);
      await fetchData();

      showNotification(
        "success",
        `Siswa ${fullName} berhasil ditambahkan.`
      );
    } catch (error) {
      console.error("Gagal menambahkan siswa:", error);
      showNotification(
        "error",
        error instanceof Error
          ? error.message
          : "Terjadi kesalahan saat menyimpan siswa."
      );
    } finally {
      setSavingSingle(false);
    }
  };

  const handleBulkSubmit = async () => {
    const parsedRows = parseImportText(bulkText);
    if (parsedRows.length === 0) {
      showNotification("error", "Tidak ada data valid. Pastikan format berisi NISN, Nama, Kelas, dan No HP.");
      return;
    }
    const cleanNisn = (raw: string) => raw.replace(/^['’\s]+|\s+$/g, "");
    const stripZero = (v: string) => v.replace(/^0+/, "") || v;

    const invalidRows = parsedRows.filter((row) => !cleanNisn(row.nis) || !row.full_name.trim() || !row.class_name.trim());
    if (invalidRows.length > 0) {
      showNotification("error", "Terdapat baris dengan data wajib (NISN, Nama, atau Kelas) yang kosong.");
      return;
    }

    setSavingBulk(true);
    try {
      const { data: existingAll } = await supabase
        .from("students")
        .select("id, nis, barcode_token, is_active")
        .eq("school_code", schoolCode);

      const byExact = new Map<string, { id: string; nis: string; barcode_token: string }>();
      const byNoZero = new Map<string, { id: string; nis: string; barcode_token: string }>();
      for (const ex of existingAll || []) {
        const en = cleanNisn(String(ex.nis || ""));
        if (en) {
          byExact.set(en.toLowerCase(), ex);
          byNoZero.set(stripZero(en).toLowerCase(), ex);
        }
      }

      const classIds = new Map<string, string>();
      const uniqueClassNames = Array.from(new Set(parsedRows.map((row) => row.class_name.trim().toUpperCase())));
      for (const className of uniqueClassNames) {
        const classId = await ensureClassExists(className);
        classIds.set(className, classId);
      }

      const studentMap = new Map<string, { nis: string; full_name: string; class_name: string; parent_phone: string; existing?: { id: string; nis: string; barcode_token: string } }>();
      for (const row of parsedRows) {
        const rawNis = cleanNisn(row.nis);
        const matched = byExact.get(rawNis.toLowerCase()) || byNoZero.get(stripZero(rawNis).toLowerCase());
        const finalNis = matched ? matched.nis : rawNis;
        studentMap.set(finalNis.toLowerCase(), {
          nis: finalNis,
          full_name: row.full_name.trim(),
          class_name: row.class_name.trim().toUpperCase(),
          parent_phone: row.parent_phone.trim(),
          existing: matched,
        });
      }

      let addedCount = 0;
      let updatedCount = 0;
      const keptIds = new Set<string>();
      const toInsert: Record<string, unknown>[] = [];
      const toUpdate: { id: string; data: Record<string, unknown> }[] = [];

      for (const row of studentMap.values()) {
        const classId = classIds.get(row.class_name);
        if (!classId) throw new Error(`Kelas ${row.class_name} tidak ditemukan.`);
        if (row.existing) {
          updatedCount++;
          keptIds.add(row.existing.id);
          toUpdate.push({
            id: row.existing.id,
            data: { full_name: row.full_name, class_id: classId, parent_phone: row.parent_phone || null, is_active: true },
          });
        } else {
          addedCount++;
          toInsert.push({
            nis: row.nis,
            full_name: row.full_name,
            class_id: classId,
            barcode_token: `${schoolCode}-${row.nis}`,
            school_code: schoolCode,
            parent_phone: row.parent_phone || null,
            is_active: true,
          });
        }
      }

      if (toInsert.length > 0) {
        const { error: insErr } = await supabase.from("students").upsert(toInsert, { onConflict: "barcode_token" });
        if (insErr) throw insErr;
      }

      for (let i = 0; i < toUpdate.length; i += 25) {
        await Promise.all(toUpdate.slice(i, i + 25).map((u) => supabase.from("students").update(u.data).eq("id", u.id)));
      }

      let archivedCount = 0;
      if (importMode === "sync" && existingAll) {
        const toDeactivate = existingAll.filter((ex) => ex.is_active && !keptIds.has(ex.id)).map((ex) => ex.id);
        archivedCount = toDeactivate.length;
        for (let i = 0; i < toDeactivate.length; i += 100) {
          await supabase.from("students").update({ is_active: false }).in("id", toDeactivate.slice(i, i + 100));
        }
      }

      setBulkText("");
      await fetchData();
      const summary = [
        addedCount > 0 ? `${addedCount} siswa baru ditambahkan` : "",
        updatedCount > 0 ? `${updatedCount} data diperbarui` : "",
        archivedCount > 0 ? `${archivedCount} siswa lama dinonaktifkan` : "",
      ].filter(Boolean).join(", ");
      showNotification("success", `Impor selesai: ${summary || "data sudah sesuai"}.`);
    } catch (error) {
      console.error("Gagal impor siswa:", error);
      showNotification("error", (error as { message?: string })?.message || "Terjadi kesalahan saat mengimpor data siswa.");
    } finally {
      setSavingBulk(false);
    }
  };

  const uploadOnePhoto = async (st: Student, file: File) => {
    const blob = await compressStudentPhoto(file);
    const path = `${schoolCode}/${st.id}-${Date.now()}.jpg`;
    const { error: upErr } = await supabase.storage.from("student-photos").upload(path, blob, { contentType: "image/jpeg", upsert: true });
    if (upErr) throw upErr;
    const { data: pub } = supabase.storage.from("student-photos").getPublicUrl(path);
    const { error: dbErr } = await supabase.from("students").update({ photo_url: pub.publicUrl }).eq("id", st.id);
    if (dbErr) throw dbErr;
    setStudents((prev) => prev.map((x) => (x.id === st.id ? { ...x, photo_url: pub.publicUrl } : x)));
  };

  const handleSinglePhotoPick = async (st: Student, e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]; e.target.value = ""; if (!f) return;
    setUploadingPhotoId(st.id);
    try { await uploadOnePhoto(st, f); showNotification("success", `Foto ${st.full_name} berhasil diperbarui.`); }
    catch { showNotification("error", "Gagal mengunggah foto siswa."); }
    finally { setUploadingPhotoId(null); }
  };

  const downloadPhotoTemplate = () => {
    const rows = ["NISN,NAMA_SISWA,KELAS,NAMA_FILE_FOTO_WAJIB,STATUS_FOTO", ...students.map((st) => `${st.nis},"${st.full_name}",${st.class_id ? classMap.get(st.class_id) ?? "-" : "-"},${st.nis}.jpg,${st.photo_url ? "Sudah Ada" : "Belum Ada"}`)];
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([rows.join("\n")], { type: "text/csv;charset=utf-8;" })); a.download = `Template_Nama_Foto_${schoolCode}.csv`; a.click();
  };
  const handleBulkPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []); e.target.value = ""; if (!files.length) return;
    const byNis = new Map(students.map((st) => [st.nis.trim().toLowerCase(), st]));
    let ok = 0, skip = 0;
    for (let i = 0; i < files.length; i++) {
      const nis = files[i].name.replace(/\.[^.]+$/, "").trim().toLowerCase();
      const st = byNis.get(nis);
      if (!st) { skip++; continue; }
      setBulkPhotoProgress(`Mengunggah ${i + 1}/${files.length}...`);
      try { await uploadOnePhoto(st, files[i]); ok++; } catch (err) { skip++; showNotification("error", (err as { message?: string })?.message || "Gagal upload foto."); }
    }
    setBulkPhotoProgress(null);
    showNotification(ok ? "success" : "error", `Upload foto massal selesai: ${ok} berhasil, ${skip} dilewati (NISN tidak cocok).`);
  };

  const handleDelete = async (student: Student) => {
    const confirmed = window.confirm(
      `Apakah Anda yakin ingin menghapus data siswa ${student.full_name} (${student.nis})?`
    );

    if (!confirmed) return;

    setDeletingId(student.id);

    try {
      const { error } = await supabase
        .from("students")
        .delete()
        .eq("id", student.id);

      if (error) throw error;

      setStudents((previous) =>
        previous.filter((item) => item.id !== student.id)
      );

      showNotification(
        "success",
        `Data siswa ${student.full_name} berhasil dihapus.`
      );
    } catch (error) {
      console.error("Gagal menghapus siswa:", error);
      showNotification("error", "Gagal menghapus data siswa.");
    } finally {
      setDeletingId(null);
    }
  };

  const filteredStudents = useMemo(() => {
    const keyword = search.trim().toLowerCase();

    return students.filter((student) => {
      const studentClass = student.class_id
        ? classMap.get(student.class_id) ?? ""
        : "";

      const matchesClass =
        selectedClass === "ALL" || student.class_id === selectedClass;

      const matchesSearch =
        !keyword ||
        student.full_name.toLowerCase().includes(keyword) ||
        student.nis.toLowerCase().includes(keyword) ||
        student.barcode_token.toLowerCase().includes(keyword) ||
        studentClass.toLowerCase().includes(keyword);

      return matchesClass && matchesSearch;
    });
  }, [students, search, selectedClass, classMap]);

  const importPreview = useMemo(
    () => parseImportText(bulkText),
    [bulkText]
  );

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => { setBulkText(String(ev.target?.result || "")); };
    reader.readAsText(file);
    e.target.value = "";
  };

  const downloadTemplate = () => {
    const csv = "sep=,\nNIS,Nama Lengkap,Nama Kelas,No HP Orang Tua\n2026001,Ahmad Fauzi,10A,081234567890\n2026002,Siti Aminah,7A,081234567891\n2026003,Budi Santoso,1A,081234567892\n";
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `Template_Impor_Siswa_${schoolCode}.csv`;
    a.click();
  };

  const handlePrint = () => {
    if (!canPrintCard) { showNotification("error", "Cetak kartu terkunci. Hubungi Super Admin TEKNOKARYA atau pesan cetak PVC."); return; }
    if (filteredStudents.length === 0) {
      showNotification("error", "Tidak ada kartu siswa yang dapat dicetak.");
      return;
    }

    setPrintOneId(null); setTimeout(() => window.print(), 80);
  };

  return (
    <AdminPinGate schoolCode={schoolCode} schoolName={schoolName} isActive={profile?.is_active} expectedPin={profile?.admin_pin}>
    <AdminQuickNav schoolCode={schoolCode} adminPin={profile?.admin_pin} current="students" />
    <main className="min-h-screen bg-slate-50 text-slate-800">
      <style jsx global>{`
        @page {
          size: A4 portrait;
          margin: 10mm;
        }

        @media print {
          html,
          body {
            background: #ffffff !important;
            margin: 0 !important;
            padding: 0 !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }

          body * {
            visibility: hidden !important;
          }

          #print-card-area,
          #print-card-area * {
            visibility: visible !important;
          }

          #print-card-area {
            position: absolute !important;
            left: 0 !important;
            top: 0 !important;
            width: 100% !important;
            display: grid !important;
            
            gap: 8mm !important;
            padding: 0 !important;
            margin: 0 !important;
          }

          .student-print-card {
            width: 100% !important;
            min-height: 53mm !important;
            box-sizing: border-box !important;
            border: 1px solid #334155 !important;
            border-radius: 3mm !important;
            padding: 5mm !important;
            break-inside: avoid !important;
            page-break-inside: avoid !important;
            background: #ffffff !important;
            color: #0f172a !important;
          }

          

          .no-print {
            display: none !important;
          }
        }
      `}</style>

      <div className="no-print">
        <header className="border-b border-slate-200 bg-white shadow-sm">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6 lg:px-8">
            <div className="flex items-center gap-3">
              {profile?.logo_url ? <img src={profile.logo_url} alt="Logo" className="h-12 w-12 rounded-xl object-contain border border-slate-200 bg-white p-1" /> : <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700"><Users size={25} /></div>}

              <div>
                <h1 className="text-lg font-bold tracking-tight text-slate-900 sm:text-xl">
                  Manajemen Data Siswa
                </h1>
                <p className="text-xs font-medium text-slate-500 sm:text-sm">
                  {schoolName}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Link href={`/dashboard${query}`} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 transition hover:bg-slate-50">
                <ArrowLeft size={15} /> Dashboard
              </Link>
              <Link href={`/scan${query}`} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-xs font-bold text-white shadow-xs transition hover:bg-emerald-700">
                <Barcode size={15} /> Halaman Scan
              </Link>
              <div className="mx-0.5 hidden h-5 w-px bg-slate-200 sm:block" />
              <button type="button" onClick={() => setShowPinModal(true)} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-slate-700 transition hover:bg-slate-100">
                <Settings size={15} className="text-amber-600" /> PIN & Jam
              </button>
              <button type="button" onClick={() => setShowShiftModal(true)} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-slate-700 transition hover:bg-slate-100">
                <School size={15} className="text-indigo-600" /> Kelola Kelas
              </button>
              <button type="button" onClick={() => setShowPromoModal(true)} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-slate-700 transition hover:bg-slate-100">
                <GraduationCap size={15} className="text-emerald-600" /> Naik Kelas
              </button>
              <a href="/SOP-dan-Panduan-TEKNOKARYA.pdf" download="SOP-dan-Panduan-Absensi-TEKNOKARYA.pdf" className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-slate-700 transition hover:bg-slate-100">
                <FileText size={15} className="text-blue-600" /> Panduan SOP
              </a>
              <div className="mx-0.5 hidden h-5 w-px bg-slate-200 sm:block" />
              <button type="button" onClick={() => { clearSchoolSession(schoolCode); window.location.reload(); }} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 text-xs font-bold text-rose-700 transition hover:bg-rose-100">
                <LogOut size={15} /> Keluar
              </button>
            </div>
          </div>
        </header>

        <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
          {notification && (
            <div
              className={`flex items-start gap-3 rounded-xl border p-4 ${
                notification.type === "success"
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : "border-red-200 bg-red-50 text-red-800"
              }`}
            >
              {notification.type === "success" ? (
                <CheckCircle2 className="mt-0.5 shrink-0" size={19} />
              ) : (
                <X className="mt-0.5 shrink-0" size={19} />
              )}

              <p className="flex-1 text-sm font-medium">
                {notification.message}
              </p>

              <button
                onClick={() => setNotification(null)}
                className="rounded-md p-1 transition hover:bg-black/5"
                aria-label="Tutup notifikasi"
              >
                <X size={16} />
              </button>
            </div>
          )}

          <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-slate-500">
                    Total Siswa
                  </p>
                  <p className="mt-2 text-3xl font-bold text-slate-900">
                    {students.length}
                  </p>
                </div>
                <div className="rounded-xl bg-blue-50 p-3 text-blue-600">
                  <Users size={24} />
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-slate-500">
                    Jumlah Kelas
                  </p>
                  <p className="mt-2 text-3xl font-bold text-slate-900">
                    {classes.length}
                  </p>
                </div>
                <div className="rounded-xl bg-violet-50 p-3 text-violet-600">
                  <FileSpreadsheet size={24} />
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-slate-500">
                    Hasil Filter
                  </p>
                  <p className="mt-2 text-3xl font-bold text-slate-900">
                    {filteredStudents.length}
                  </p>
                </div>
                <div className="rounded-xl bg-emerald-50 p-3 text-emerald-600">
                  <Search size={24} />
                </div>
              </div>
            </div>
          </section>

          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-200 px-5 py-4 sm:px-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-bold text-slate-900">
                    Input Data Siswa
                  </h2>
                  <p className="mt-1 text-sm text-slate-500">
                    Tambahkan siswa satuan atau impor data dari Excel.
                  </p>
                </div>

                <button
                  onClick={() => setShowSingleForm((value) => !value)}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
                >
                  {showSingleForm ? "Tutup Form" : "Buka Form"}
                  <ChevronDown
                    size={16}
                    className={`transition-transform ${
                      showSingleForm ? "rotate-180" : ""
                    }`}
                  />
                </button>
              </div>
            </div>

            {showSingleForm && (
              <div className="p-5 sm:p-6">
                <div className="mb-5 flex flex-wrap gap-2">
                  <button
                    onClick={() => setActiveTab("single")}
                    className={`inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition ${
                      activeTab === "single"
                        ? "bg-emerald-600 text-white shadow-sm"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    <Plus size={16} />
                    Tambah Siswa Satuan
                  </button>

                  <button
                    onClick={() => setActiveTab("bulk")}
                    className={`inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition ${
                      activeTab === "bulk"
                        ? "bg-emerald-600 text-white shadow-sm"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    <FileSpreadsheet size={16} />
                    Impor Massal Excel
                  </button>
                </div>

                {activeTab === "single" ? (
                  <form onSubmit={handleSingleSubmit}>
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                      <div>
                        <label
                          htmlFor="nis"
                          className="mb-2 block text-sm font-semibold text-slate-700"
                        >
                          NISN <span className="text-red-500">*</span>
                        </label>
                        <input
                          id="nis"
                          type="text"
                          value={form.nis}
                          onChange={(event) =>
                            setForm((previous) => ({
                              ...previous,
                              nis: event.target.value,
                            }))
                          }
                          placeholder="Contoh: 2026001"
                          required
                          className="w-full rounded-lg border border-slate-300 px-4 py-3 text-sm outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="full_name"
                          className="mb-2 block text-sm font-semibold text-slate-700"
                        >
                          Nama Lengkap <span className="text-red-500">*</span>
                        </label>
                        <input
                          id="full_name"
                          type="text"
                          value={form.full_name}
                          onChange={(event) =>
                            setForm((previous) => ({
                              ...previous,
                              full_name: event.target.value,
                            }))
                          }
                          placeholder="Masukkan nama lengkap siswa"
                          required
                          className="w-full rounded-lg border border-slate-300 px-4 py-3 text-sm outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="class_name"
                          className="mb-2 block text-sm font-semibold text-slate-700"
                        >
                          Nama Kelas <span className="text-red-500">*</span>
                        </label>
                        <input
                          id="class_name"
                          type="text"
                          value={form.class_name}
                          onChange={(event) =>
                            setForm((previous) => ({
                              ...previous,
                              class_name: event.target.value.toUpperCase(),
                            }))
                          }
                          placeholder="Contoh: 10A"
                          required
                          className="w-full rounded-lg border border-slate-300 px-4 py-3 text-sm uppercase outline-none transition placeholder:normal-case placeholder:text-slate-400 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
                        />
                        <p className="mt-1.5 text-xs text-slate-400">
                          Kelas akan dibuat otomatis jika belum terdaftar.
                        </p>
                      </div>

                      <div>
                        <label
                          htmlFor="parent_phone"
                          className="mb-2 block text-sm font-semibold text-slate-700"
                        >
                          No. HP Orang Tua
                        </label>
                        <input
                          id="parent_phone"
                          type="tel"
                          value={form.parent_phone}
                          onChange={(event) =>
                            setForm((previous) => ({
                              ...previous,
                              parent_phone: event.target.value,
                            }))
                          }
                          placeholder="Contoh: 081234567890"
                          className="w-full rounded-lg border border-slate-300 px-4 py-3 text-sm outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
                        />
                      </div>
                    </div>

                    <div className="mt-5 rounded-lg border border-blue-100 bg-blue-50 p-3">
                      <div className="flex items-start gap-2 text-blue-800">
                        <Barcode size={18} className="mt-0.5 shrink-0" />
                        <p className="text-xs leading-relaxed">
                          Token barcode akan dibuat otomatis dengan format{" "}
                          <strong>{schoolCode}-[NISN]</strong>. Contoh: NISN 2026001
                          menjadi {schoolCode}-2026001.
                        </p>
                      </div>
                    </div>

                    <div className="mt-5 flex justify-end">
                      <button
                        type="submit"
                        disabled={savingSingle}
                        className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {savingSingle ? (
                          <Loader2 className="animate-spin" size={18} />
                        ) : (
                          <Plus size={18} />
                        )}
                        {savingSingle ? "Menyimpan..." : "Simpan Data Siswa"}
                      </button>
                    </div>
                  </form>
                ) : (
                  <div>
                    <div className="mb-4 rounded-xl border border-blue-100 bg-blue-50 p-4">
                      <div className="flex items-start gap-3">
                        <FileSpreadsheet
                          className="mt-0.5 shrink-0 text-blue-600"
                          size={22}
                        />
                        <div>
                          <h3 className="text-sm font-bold text-blue-900">
                            Format Data Excel
                          </h3>
                          <div className="mt-2 flex flex-wrap gap-2"><button type="button" onClick={downloadTemplate} className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-blue-700"><Download size={14} /> Download Template Excel</button><label className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"><FileSpreadsheet size={14} /> Upload File Excel (.csv)<input type="file" accept=".csv,.txt" onChange={handleFileUpload} className="hidden" /></label></div>
                          <p className="mt-1 text-xs leading-relaxed text-blue-800">
                            Salin empat kolom dari Excel, lalu tempelkan ke
                            kotak di bawah. Urutan kolom: NISN, Nama Lengkap,
                            Nama Kelas, No HP Orang Tua. Pemisah dapat berupa
                            Tab atau Koma.
                          </p>
                          <div className="mt-2 overflow-x-auto rounded-lg bg-white p-3 font-mono text-xs text-slate-700">
                            <p>2026001 [Tab] Ahmad Fauzi [Tab] 10A [Tab] 08123456789</p>
                            <p>2026002 [Tab] Siti Aminah [Tab] 10A [Tab] 08123456780</p>
                            <p>2026003 [Tab] Budi Santoso [Tab] 10B [Tab] 08123456781</p>
                          </div>
                        </div>
                      </div>
                    </div>

                    <label
                      htmlFor="bulk_import"
                      className="mb-2 block text-sm font-semibold text-slate-700"
                    >
                      Tempel Data Siswa dari Excel
                    </label>

                    <textarea
                      id="bulk_import"
                      value={bulkText}
                      onChange={(event) => setBulkText(event.target.value)}
                      rows={10}
                      placeholder={`2026001\tAhmad Fauzi\t10A\t08123456789\n2026002\tSiti Aminah\t10A\t08123456780\n2026003\tBudi Santoso\t10B\t08123456781`}
                      className="w-full resize-y rounded-xl border border-slate-300 px-4 py-3 font-mono text-sm leading-relaxed outline-none transition placeholder:text-slate-300 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
                    />

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                      <div className="text-sm text-slate-500">
                        <span className="font-bold text-emerald-700">
                          {importPreview.length}
                        </span>{" "}
                        baris data siap diproses
                      </div>

                      <button
                        onClick={handleBulkSubmit}
                        disabled={savingBulk || importPreview.length === 0}
                        className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {savingBulk ? (
                          <Loader2 className="animate-spin" size={18} />
                        ) : (
                          <Download size={18} />
                        )}
                        {savingBulk
                          ? "Menyimpan Semua Data..."
                          : "Simpan Semua Siswa"}
                      </button>
                    </div>

                    <p className="mt-3 text-xs leading-relaxed text-slate-400">
                      <div className="mb-3 flex flex-wrap gap-1.5">
                        <button type="button" onClick={() => setImportMode("merge")} className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition ${importMode === "merge" ? "border-emerald-600 bg-emerald-600 text-white" : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"}`}>1. Tambah & Perbarui (Aman)</button>
                        <button type="button" onClick={() => setImportMode("sync")} className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition ${importMode === "sync" ? "border-amber-600 bg-amber-600 text-white" : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"}`}>2. Sinkronisasi Penuh dengan CSV Ini</button>
                      </div>
                      {importMode === "sync" ? <span className="font-semibold text-amber-700">Mode Sinkronisasi Penuh: siswa baru ditambahkan, data lama diperbarui, dan siswa aktif yang tidak ada di CSV ini akan otomatis dinonaktifkan (riwayat absensi tetap aman).</span> : "Jika NISN sudah terdaftar (termasuk jika angka 0 di depan terpotong Excel), data siswa akan diperbarui otomatis tanpa duplikat."}
                      berdasarkan NISN tersebut. Token barcode menggunakan
                      format {schoolCode}-[NISN].
                    </p>
                  </div>
                )}
              </div>
            )}
          </section>

          <StudentIdCardStudio students={filteredStudents.map((st) => ({ id: st.id, nis: st.nis, full_name: st.full_name, class_name: st.class_id ? classMap.get(st.class_id) ?? "-" : "-", barcode_token: st.barcode_token, photo_url: st.photo_url }))} schoolName={schoolName} logoUrl={profile?.logo_url} classes={classes} selectedClass={selectedClass} onClassChange={setSelectedClass} cfg={cardCfg} setCfg={setCardCfg} schoolCode={schoolCode} onPrintClass={handlePrint} allowCardPrint={canPrintCard} onDevUnlock={() => setDevCardUnlocked(true)} onDevLock={() => setDevCardUnlocked(false)} />

          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-200 p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="font-bold text-slate-900">
                    Daftar Data Siswa
                  </h2>
                  <p className="mt-1 text-sm text-slate-500">
                    Kelola data siswa dan cetak kartu barcode.
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={fetchData}
                    disabled={loading}
                    className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
                  >
                    <RefreshCw
                      size={16}
                      className={loading ? "animate-spin" : ""}
                    />
                    Refresh
                  </button>

                  <button type="button" onClick={downloadPhotoTemplate} disabled={students.length === 0} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"><Download size={15} /> Template Foto</button>
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm font-bold text-emerald-700 transition hover:bg-emerald-100"><Camera size={16} />{bulkPhotoProgress || "Upload Foto (By NISN)"}<input type="file" accept="image/*" multiple onChange={handleBulkPhotoUpload} disabled={!!bulkPhotoProgress} className="hidden" /></label>
                  {canPrintCard && (
                    <button
                      onClick={handlePrint}
                      disabled={loading || filteredStudents.length === 0}
                      className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Printer size={17} />
                      Cetak Kartu Barcode
                    </button>
                  )}
                </div>
              </div>

              <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-[1fr_230px]">
                <div className="relative">
                  <Search
                    size={18}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                  />
                  <input
                    type="text"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Cari nama siswa, NISN, atau barcode..."
                    className="w-full rounded-lg border border-slate-300 py-3 pl-10 pr-4 text-sm outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
                  />
                </div>

                <div className="relative">
                  <select
                    value={selectedClass}
                    onChange={(event) => setSelectedClass(event.target.value)}
                    className="w-full appearance-none rounded-lg border border-slate-300 bg-white px-4 py-3 pr-10 text-sm outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
                  >
                    <option value="ALL">Semua Kelas</option>
                    {classes.map((schoolClass) => (
                      <option key={schoolClass.id} value={schoolClass.id}>
                        Kelas {schoolClass.name}
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    size={16}
                    className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
                  />
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                <p>
                  Menampilkan{" "}
                  <strong className="text-slate-700">
                    {filteredStudents.length}
                  </strong>{" "}
                  dari{" "}
                  <strong className="text-slate-700">
                    {students.length}
                  </strong>{" "}
                  siswa.
                </p>

                {(search || selectedClass !== "ALL") && (
                  <button
                    onClick={() => {
                      setSearch("");
                      setSelectedClass("ALL");
                    }}
                    className="font-semibold text-emerald-700 hover:underline"
                  >
                    Reset Filter
                  </button>
                )}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[1050px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-5 py-4 font-bold">No.</th>
                    <th className="px-5 py-4 font-bold">NISN</th>
                    <th className="px-5 py-4 font-bold">Nama Siswa</th>
                    <th className="px-5 py-4 font-bold">Kelas</th>
                    <th className="px-5 py-4 font-bold">Token Barcode</th>
                    <th className="px-5 py-4 font-bold">No. HP Orang Tua</th>
                    <th className="px-5 py-4 text-center font-bold">Aksi</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">
                  {loading ? (
                    <tr>
                      <td colSpan={7} className="px-5 py-16 text-center">
                        <Loader2
                          className="mx-auto animate-spin text-emerald-600"
                          size={28}
                        />
                        <p className="mt-3 text-sm text-slate-500">
                          Memuat data siswa...
                        </p>
                      </td>
                    </tr>
                  ) : filteredStudents.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-5 py-16 text-center">
                        <Users
                          className="mx-auto text-slate-300"
                          size={36}
                        />
                        <p className="mt-3 font-semibold text-slate-600">
                          Data siswa tidak ditemukan
                        </p>
                        <p className="mt-1 text-xs text-slate-400">
                          Silakan ubah pencarian atau tambahkan data siswa.
                        </p>
                      </td>
                    </tr>
                  ) : (
                    filteredStudents.map((student, index) => (
                      <tr
                        key={student.id}
                        className="transition hover:bg-slate-50"
                      >
                        <td className="px-5 py-4 text-slate-400">
                          {index + 1}
                        </td>

                        <td className="px-5 py-4 font-semibold text-slate-700">
                          {student.nis}
                        </td>

                        <td className="px-5 py-4">
                          <div className="flex items-center gap-3">
                            <label title="Klik untuk unggah/ganti foto" className="relative flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-slate-200 bg-slate-100 hover:ring-2 hover:ring-emerald-400">
                              {uploadingPhotoId === student.id ? <Loader2 size={14} className="animate-spin text-emerald-600" /> : student.photo_url ? <img src={student.photo_url} alt="" className="h-full w-full object-cover" /> : <Camera size={14} className="text-slate-400" />}
                              <input type="file" accept="image/*" onChange={(e) => handleSinglePhotoPick(student, e)} className="hidden" />
                            </label>
                            <p className="font-semibold text-slate-800">{student.full_name}</p>
                          </div>
                        </td>

                        <td className="px-5 py-4">
                          <span className="inline-flex rounded-md bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-700">
                            {student.class_id
                              ? classMap.get(student.class_id) ?? "-"
                              : "-"}
                          </span>
                        </td>

                        <td className="px-5 py-4">
                          <div className="space-y-1">
                            <span className="inline-flex items-center gap-1.5 rounded-md bg-emerald-50 px-2.5 py-1 font-mono text-xs font-bold text-emerald-700">
                              <Barcode size={14} />
                              QR: {student.nis}
                            </span>
                            <div className="font-mono text-[11px] text-slate-500">ID: {student.barcode_token}</div>
                          </div>
                        </td>

                        <td className="px-5 py-4 text-slate-600">
                          {student.parent_phone || "-"}
                        </td>

                        <td className="px-5 py-4 text-center"><div className="inline-flex items-center gap-1.5"><button type="button" onClick={() => setEditingStudent(student)} title="Edit data / kelas / status siswa" className="inline-flex items-center justify-center rounded-lg border border-blue-200 bg-blue-50 p-2 text-blue-700 hover:bg-blue-100"><Pencil size={17} /></button>{canPrintCard && <button type="button" onClick={() => { setPrintOneId(student.id); setTimeout(() => window.print(), 80); }} title="Cetak kartu siswa ini" className="inline-flex items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50 p-2 text-emerald-700 hover:bg-emerald-100"><Printer size={17} /></button>}
                          <button
                            onClick={() => handleDelete(student)}
                            disabled={deletingId === student.id}
                            title="Hapus siswa"
                            className="inline-flex items-center justify-center rounded-lg border border-red-100 bg-red-50 p-2 text-red-600 transition hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            {deletingId === student.id ? (
                              <Loader2
                                className="animate-spin"
                                size={17}
                              />
                            ) : (
                              <Trash2 size={17} />
                            )}
                          </button></div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="border-t border-slate-100 bg-slate-50 px-5 py-3">
              <p className="text-xs text-slate-500">
                Data siswa yang ditampilkan mengikuti filter kelas dan
                pencarian. Tombol cetak akan mencetak kartu untuk seluruh
                siswa yang sedang ditampilkan.
              </p>
            </div>
          </section>
        </div>
      </div>

      <section id="print-card-area" className="hidden" style={{ gridTemplateColumns: cardCfg.orientation === "portrait" ? "repeat(3, minmax(0, 1fr))" : "repeat(2, minmax(0, 1fr))" }}>
        {(printOneId ? filteredStudents.filter((x) => x.id === printOneId) : filteredStudents).map((st) => (
          <SingleIdCard key={st.id} student={{ id: st.id, nis: st.nis, full_name: st.full_name, class_name: st.class_id ? classMap.get(st.class_id) ?? "-" : "-", barcode_token: st.barcode_token, photo_url: st.photo_url }} schoolName={schoolName} logoUrl={profile?.logo_url} cfg={cardCfg} />
        ))}
      </section>
      <footer className="mt-8 pb-4 text-center text-xs text-slate-400">© {new Date().getFullYear()} {schoolName} | Sistem Manajemen Data Siswa & Kartu • ajay@TEKNOKARYA</footer>
    </main>
      {showShiftModal && profile && <ClassShiftModal key={classes.map((c) => c.id + c.name).join(",") + students.length} classes={classes} students={students} defaultIn={profile.check_in_limit || "07:00:00"} defaultOut={profile.check_out_start || "12:00:00"} onClose={() => setShowShiftModal(false)} onSaved={fetchData} />}
      {showPromoModal && profile && <ClassPromotionModal schoolCode={schoolCode} classes={classes} students={students.map((st) => ({ id: st.id, class_id: st.class_id }))} defaultIn={profile.check_in_limit || "07:00:00"} defaultOut={profile.check_out_start || "12:00:00"} onClose={() => setShowPromoModal(false)} onDone={(msg) => { showNotification("success", msg); fetchData(); }} />}
      {editingStudent && profile && <StudentEditModal schoolCode={schoolCode} student={editingStudent} classes={classes} defaultIn={profile.check_in_limit || "07:00:00"} defaultOut={profile.check_out_start || "12:00:00"} onClose={() => setEditingStudent(null)} onSaved={(msg) => { showNotification("success", msg); fetchData(); }} />}
      {showPinModal && profile && <SchoolPinSettingsModal profile={profile} onClose={() => setShowPinModal(false)} onSaved={(p) => setProfile(p)} />}
    </AdminPinGate>
  );
}
export default function AdminStudentsPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center">Memuat...</div>}>
      <AdminStudentsContent />
    </Suspense>
  );
}
