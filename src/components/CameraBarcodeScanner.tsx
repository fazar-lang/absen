"use client";
import React, { useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import { RefreshCw, AlertCircle, RotateCcw, ImagePlus, Flashlight, Camera } from "lucide-react";

interface Props { onScan: (token: string) => void; disabled?: boolean; }

type StatusKind = "loading" | "active" | "error";

export function CameraBarcodeScanner({ onScan, disabled }: Props) {
  const [facing, setFacing] = useState<"environment" | "user">("environment");
  const [cams, setCams] = useState<{ id: string; label: string }[]>([]);
  const [camId, setCamId] = useState(() => (typeof window !== "undefined" ? localStorage.getItem("preferred_cam_id") || "" : ""));
  const [retry, setRetry] = useState(0);
  const [torchOn, setTorchOn] = useState(false);
  const [hasTorch, setHasTorch] = useState(false);
  const [status, setStatus] = useState<StatusKind>("loading");
  const [err, setErr] = useState("");
  const [fileErr, setFileErr] = useState("");
  const [lastCode, setLastCode] = useState("");
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const captureRef = useRef<HTMLInputElement | null>(null);
  const lastRef = useRef<{ code: string; at: number }>({ code: "", at: 0 });
  const disabledRef = useRef(disabled);
  const onScanRef = useRef(onScan);
  useEffect(() => {
    disabledRef.current = disabled;
    onScanRef.current = onScan;
  }, [disabled, onScan]);

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const emit = (raw: string) => {
      const clean = raw.trim();
      if (!clean || !active || disabledRef.current) return;
      const now = Date.now();
      if (lastRef.current.code === clean && now - lastRef.current.at < 2000) return;
      lastRef.current = { code: clean, at: now };
      setLastCode(clean);
      onScanRef.current(clean);
    };

    const getUserMediaCompat = (constraints: MediaStreamConstraints): Promise<MediaStream> => {
      if (navigator.mediaDevices?.getUserMedia) {
        return navigator.mediaDevices.getUserMedia(constraints);
      }
      const legacyNav = navigator as Navigator & {
        webkitGetUserMedia?: (c: MediaStreamConstraints, ok: (s: MediaStream) => void, fail: (e: unknown) => void) => void;
        mozGetUserMedia?: (c: MediaStreamConstraints, ok: (s: MediaStream) => void, fail: (e: unknown) => void) => void;
      };
      const legacy = legacyNav.webkitGetUserMedia || legacyNav.mozGetUserMedia;
      if (legacy) {
        return new Promise((resolve, reject) => legacy.call(navigator, constraints, resolve, reject));
      }
      return Promise.reject(new DOMException("Camera API unavailable", "NotSupportedError"));
    };

    const run = async () => {
      if (typeof window === "undefined") return;
      if (!active) return;
      setStatus("loading");
      setErr("");
      setTorchOn(false);
      setHasTorch(false);

      if (!window.isSecureContext && window.location.hostname !== "localhost" && window.location.hostname !== "127.0.0.1") {
        if (active) {
          setStatus("error");
          setErr("Kamera memerlukan koneksi aman (HTTPS). Gunakan tombol Foto Kamera atau buka halaman melalui HTTPS.");
        }
        return;
      }

      // Multi-tier fallback chain so all device cameras work (Android, iOS, laptop webcam, USB camera, tablet)
      const attempts: MediaStreamConstraints[] = [];
      if (camId) {
        attempts.push(
          { audio: false, video: { deviceId: { exact: camId }, width: { ideal: 1280 }, height: { ideal: 720 } } },
          { audio: false, video: { deviceId: { exact: camId } } },
          { audio: false, video: { deviceId: { ideal: camId } } }
        );
      }
      attempts.push(
        { audio: false, video: { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 720 } } },
        { audio: false, video: { facingMode: facing } },
        { audio: false, video: true }
      );

      let stream: MediaStream | null = null;
      let lastError: unknown = null;

      for (const constraints of attempts) {
        if (!active) return;
        try {
          stream = await getUserMediaCompat(constraints);
          if (stream) break;
        } catch (e) {
          lastError = e;
          const errName = (e as DOMException)?.name || "";
          // Stop retrying immediately if permission itself is denied
          if (errName === "NotAllowedError" || errName === "PermissionDeniedError" || errName === "SecurityError") {
            break;
          }
        }
      }

      if (!stream) {
        if (!active) return;
        const n = (lastError as DOMException)?.name || "";
        const inApp = /WhatsApp|FBAN|FBAV|Instagram/i.test(navigator.userAgent || "");
        setStatus("error");
        if (camId && n !== "NotAllowedError" && n !== "PermissionDeniedError") {
          localStorage.removeItem("preferred_cam_id");
          setCamId("");
          return;
        }
        if (inApp) {
          setErr("Browser dalam aplikasi (WhatsApp/MedSos) membatasi kamera live. Ketuk titik tiga lalu pilih Buka di Chrome/Browser, atau gunakan tombol Foto Kamera.");
        } else if (n === "NotAllowedError" || n === "PermissionDeniedError" || n === "SecurityError") {
          setErr("Akses kamera belum diizinkan oleh browser atau iframe preview. Klik ikon gembok/kamera di bilah alamat untuk memilih Izinkan (atau buka di tab baru), lalu tekan Izinkan / Coba Lagi.");
        } else if (n === "NotFoundError" || n === "DevicesNotFoundError") {
          setErr("Perangkat kamera tidak terdeteksi. Pastikan webcam/kamera terpasang, atau gunakan tombol Uji Foto.");
        } else if (n === "NotReadableError" || n === "TrackStartError") {
          setErr("Kamera sedang dipakai aplikasi lain. Tutup aplikasi kamera lain lalu klik Coba Lagi.");
        } else {
          setErr("Kamera belum dapat diakses. Klik Coba Lagi atau gunakan tombol Foto Kamera / Uji Foto.");
        }
        return;
      }

      if (!active) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      streamRef.current = stream;
      const videoEl = videoRef.current;
      if (!videoEl) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      videoEl.srcObject = stream;
      videoEl.setAttribute("playsinline", "true");
      await videoEl.play().catch(() => {});
      if (active) setStatus("active");

      const track = stream.getVideoTracks()[0];
      try {
        const caps = track?.getCapabilities?.() as MediaTrackCapabilities & { torch?: boolean; focusMode?: string[] };
        if (active && caps?.torch) setHasTorch(true);
        if (caps?.focusMode?.includes("continuous")) {
          await track.applyConstraints({ advanced: [{ focusMode: "continuous" } as MediaTrackConstraintSet] });
        }
        if (navigator.mediaDevices?.enumerateDevices) {
          const list = await navigator.mediaDevices.enumerateDevices();
          const vids = list.filter((d) => d.kind === "videoinput");
          if (active && vids.length) {
            setCams(vids.map((c, i) => ({ id: c.deviceId, label: c.label || `Kamera ${i + 1}` })));
          }
        }
      } catch {}

      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d", { willReadFrequently: true });

      const scanLoop = () => {
        if (!active) return;
        const v = videoRef.current;
        if (v && v.readyState >= 2 && v.videoWidth > 0 && !disabledRef.current && ctx) {
          const scale = v.videoWidth > 640 ? 640 / v.videoWidth : 1;
          canvas.width = Math.round(v.videoWidth * scale);
          canvas.height = Math.round(v.videoHeight * scale);
          ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
          const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const found = jsQR(img.data, img.width, img.height, { inversionAttempts: "attemptBoth" });
          if (found?.data) emit(found.data);
        }
        if (active) timer = setTimeout(scanLoop, 100);
      };
      scanLoop();
    };

    run();
    return () => {
      active = false;
      if (timer) clearTimeout(timer);
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, [facing, camId, retry]);

  const toggleTorch = async () => {
    try {
      const track = streamRef.current?.getVideoTracks()?.[0];
      if (!track) return;
      const next = !torchOn;
      await track.applyConstraints({ advanced: [{ torch: next } as MediaTrackConstraintSet] });
      setTorchOn(next);
    } catch {}
  };

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setFileErr("");
    const url = URL.createObjectURL(file);
    const imgEl = new Image();
    imgEl.onload = () => {
      const canvas = document.createElement("canvas");
      const maxDim = 1000;
      const scale = Math.max(imgEl.width, imgEl.height) > maxDim ? maxDim / Math.max(imgEl.width, imgEl.height) : 1;
      canvas.width = Math.round(imgEl.width * scale);
      canvas.height = Math.round(imgEl.height * scale);
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.drawImage(imgEl, 0, 0, canvas.width, canvas.height);
        const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const res = jsQR(data.data, data.width, data.height, { inversionAttempts: "attemptBoth" });
        URL.revokeObjectURL(url);
        if (res?.data) {
          setLastCode(res.data.trim());
          onScanRef.current(res.data.trim());
          return;
        }
      }
      URL.revokeObjectURL(url);
      setFileErr("QR tidak ditemukan pada foto ini. Pastikan kode berbentuk QR kotak dan terlihat jelas.");
    };
    imgEl.onerror = () => {
      URL.revokeObjectURL(url);
      setFileErr("File gambar tidak dapat dibaca.");
    };
    imgEl.src = url;
  };

  const activeLabel = cams.find((c) => c.id === camId)?.label || "";
  const isMirror = facing === "user" && !/back|rear|belakang|environment/i.test(activeLabel);

  return (
    <div onClick={(e) => e.stopPropagation()} className="w-full max-w-md rounded-2xl border border-slate-700 bg-slate-900 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
        <span className={`flex items-center gap-2 font-bold ${status === "active" ? "text-emerald-400" : status === "error" ? "text-rose-400" : "text-amber-300"}`}>
          <span className={`h-2 w-2 rounded-full ${status === "active" ? "bg-emerald-400" : status === "error" ? "bg-rose-400" : "bg-amber-300"}`} />
          {status === "active" ? "Kamera Aktif" : status === "error" ? "Kamera Belum Aktif" : "Menghubungkan Kamera..."}
        </span>
        <div className="flex flex-wrap items-center gap-1.5">
          <button type="button" onClick={() => captureRef.current?.click()} className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1 text-[11px] font-bold text-emerald-300 hover:bg-slate-700 transition-colors">
            <Camera size={12} /> Foto Kamera
          </button>
          <button type="button" onClick={() => fileRef.current?.click()} className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1 text-[11px] font-bold text-sky-300 hover:bg-slate-700 transition-colors">
            <ImagePlus size={12} /> Uji Foto
          </button>
          {hasTorch && (
            <button type="button" onClick={toggleTorch} className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold ${torchOn ? "bg-amber-500 text-slate-950" : "bg-slate-800 text-slate-200"}`}>
              <Flashlight size={12} /> {torchOn ? "ON" : "Senter"}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setCamId("");
              localStorage.removeItem("preferred_cam_id");
              setFacing((f) => (f === "environment" ? "user" : "environment"));
            }}
            className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1 text-[11px] font-semibold hover:bg-slate-700 transition-colors"
          >
            <RefreshCw size={12} /> {facing === "environment" ? "Kamera Depan" : "Kamera Belakang"}
          </button>
        </div>
      </div>

      <input ref={captureRef} type="file" accept="image/*" capture="environment" onChange={handleFile} className="hidden" />
      <input ref={fileRef} type="file" accept="image/*" onChange={handleFile} className="hidden" />

      {cams.length > 0 && (
        <select
          value={camId}
          onChange={(e) => {
            setCamId(e.target.value);
            if (e.target.value) localStorage.setItem("preferred_cam_id", e.target.value);
            else localStorage.removeItem("preferred_cam_id");
          }}
          className="w-full rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 focus:border-emerald-500 focus:outline-none"
        >
          <option value="">Otomatis ({facing === "environment" ? "Kamera Belakang / Utama" : "Kamera Depan / Webcam"})</option>
          {cams.map((c) => (
            <option key={c.id} value={c.id}>{c.label}</option>
          ))}
        </select>
      )}

      {fileErr && (
        <div className="rounded-lg bg-amber-950/60 border border-amber-700 px-3 py-2 text-[11px] text-amber-200">
          {fileErr}
        </div>
      )}

      {err ? (
        <div className="rounded-xl bg-rose-950/60 border border-rose-800 p-4 text-xs text-rose-200 space-y-3">
          <div className="flex items-start gap-2"><AlertCircle size={16} className="shrink-0 mt-0.5" /><span className="leading-relaxed">{err}</span></div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setRetry((r) => r + 1)} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-500 transition-colors">
              <RotateCcw size={12} /> Izinkan / Coba Lagi
            </button>
            <button type="button" onClick={() => captureRef.current?.click()} className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 border border-slate-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-slate-700 transition-colors">
              <Camera size={12} /> Ambil Foto QR
            </button>
          </div>
        </div>
      ) : (
        <div className="relative overflow-hidden rounded-xl bg-black aspect-[4/3]">
          <video ref={videoRef} autoPlay playsInline muted className={`h-full w-full object-cover ${isMirror ? "-scale-x-100" : ""}`} />
          <div className="pointer-events-none absolute inset-4 rounded-2xl border-2 border-dashed border-emerald-400/70" />
        </div>
      )}

      <p className="text-center text-[11px] text-slate-400">
        {lastCode ? <span className="font-mono font-bold text-emerald-400">Terbaca: {lastCode}</span> : "Arahkan QR kartu ke kamera"}
      </p>
    </div>
  );
}
