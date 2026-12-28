nl = "\\n"

p1 = "src/components/StudentIdCardStudio.tsx"
s1 = open(p1).read()
s1 = s1.replace("6285156542399", "6287810945837").replace("https://wa.me{DEV_WA}", "https://wa.me" + "${DEV_WA}")
old1 = 'const orderWa = () => { const msg = `Halo Admin TEKNOKARYA, kami ingin pesan cetak kartu siswa:\\n• Sekolah: ${p.schoolName} (${p.schoolCode || "-"})\\n• Jumlah: ${p.students.length} siswa\\n• Paket: ${pkg}\\n• Tambah Scanner Gerbang: ${addScan ? "Ya" : "Tidak"}`; window.open(`https://wa.me{DEV_WA}?text=${encodeURIComponent(msg)}`, "_blank"); };'
new1 = (
    'const orderWa = () => { const cls = p.selectedClass === "ALL" ? "Semua Kelas" : (p.classes.find((c) => c.id === p.selectedClass)?.name || p.selectedClass); '
    'const msg = ["Assalamu\'alaikum / Halo Admin *TEKNOKARYA*,", `Perkenalkan, kami dari *${p.schoolName}* (Kode: ${p.schoolCode || "-"}) ingin memesan cetak kartu siswa resmi:`, "", '
    '`• *Target Cetak:* ${cls}`, `• *Jumlah Kartu:* ${p.students.length} siswa`, `• *Pilihan Paket:* ${pkg}`, `• *Tambah Scanner Gerbang:* ${addScan ? "Ya, sekalian pesan paket Scanner" : "Belum perlu"}`, "", '
    '"Mohon info rincian biaya, pengiriman data siswa/foto, dan estimasi pengerjaannya. Terima kasih."].join("' + nl + '"); '
    'window.open("https://wa.me" + DEV_WA + "?text=" + encodeURIComponent(msg), "_blank", "noopener,noreferrer"); };'
)
assert old1 in s1, "old1 not found"
s1 = s1.replace(old1, new1)
open(p1, "w").write(s1)

p2 = "src/app/scan/page.tsx"
s2 = open(p2).read()
s2 = s2.replace("6285156542399", "6287810945837").replace("https://wa.me{DEV_WA}", "https://wa.me" + "${DEV_WA}")
old2 = 'onClick={() => window.open(`https://wa.me{DEV_WA}?text=${encodeURIComponent(`Halo Developer TEKNOKARYA, mohon info aktivasi Scanner Barcode & Kartu Siswa untuk ${schoolName} (${schoolCode}).`)}`, "_blank")}'
new2 = (
    'onClick={() => { const msg = ["Assalamu\'alaikum / Halo Developer *TEKNOKARYA*,", '
    '`Kami dari *${schoolName}* (Kode: ${schoolCode}) ingin berkonsultasi mengenai pengadaan & aktivasi *Perangkat Pemindai Barcode Gerbang + Kartu Siswa Digital*.`, "", '
    '"Mohon info pilihan paket dan jadwal aktivasinya. Terima kasih."].join("' + nl + '"); '
    'window.open("https://wa.me" + DEV_WA + "?text=" + encodeURIComponent(msg), "_blank", "noopener,noreferrer"); }}'
)
assert old2 in s2, "old2 not found"
s2 = s2.replace(old2, new2)
open(p2, "w").write(s2)
print("OK s_wa_clean")
