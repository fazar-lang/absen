p = "src/components/StudentIdCardStudio.tsx"
s = open(p).read()

s = s.replace(
    'import JsBarcode from "jsbarcode";',
    'import JsBarcode from "jsbarcode";\nimport QRCode from "qrcode";'
)

old_comp = """export function LocalBarcode({ value, height = 30 }: { value: string; height?: number }) {
  const ref = useRef<SVGSVGElement | null>(null);
  useEffect(() => { if (ref.current && value) { try { JsBarcode(ref.current, value, { format: "CODE128", width: 1.6, height, displayValue: false, margin: 12, background: "#ffffff", lineColor: "#000000" }); } catch {} } }, [value, height]);
  return <svg ref={ref} className="mx-auto block max-w-full rounded bg-white" />;
}"""

new_comp = """export function LocalBarcode({ value, height = 30 }: { value: string; height?: number }) {
  const ref = useRef<SVGSVGElement | null>(null);
  const [qrUrl, setQrUrl] = useState("");
  useEffect(() => {
    if (ref.current && value) {
      try { JsBarcode(ref.current, value, { format: "CODE128", width: 1.4, height, displayValue: false, margin: 8, background: "#ffffff", lineColor: "#000000" }); } catch {}
      QRCode.toDataURL(value, { width: 140, margin: 1, errorCorrectionLevel: "M" }).then(setQrUrl).catch(() => {});
    }
  }, [value, height]);
  return (
    <div className="flex items-center justify-center gap-1.5 rounded bg-white px-1 py-0.5">
      {qrUrl && <img src={qrUrl} alt="QR" style={{ width: height + 10, height: height + 10 }} className="shrink-0 object-contain" />}
      <svg ref={ref} className="block max-w-[76%] rounded bg-white" />
    </div>
  );
}"""

assert old_comp in s, "old_comp not found"
s = s.replace(old_comp, new_comp)
open(p, "w").write(s)

p2 = "src/components/CameraBarcodeScanner.tsx"
s2 = open(p2).read().replace(
    'qrbox: (vw: number, vh: number) => ({ width: Math.max(220, Math.floor(vw * 0.88)), height: Math.max(100, Math.floor(vh * 0.42)) }),',
    'aspectRatio: 1.333334,'
).replace(
    'Sejajarkan garis barcode kartu siswa di dalam kotak pemindai.',
    'Arahkan kamera ke QR Code atau garis barcode kartu siswa.'
)
open(p2, "w").write(s2)
print("OK s_qr_card")
