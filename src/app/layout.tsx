import "./globals.css";
export const metadata = { title: "Sistem Absensi Sekolah | TEKNOKARYA", description: "Platform Absensi Digital Multi-Sekolah" };
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (<html lang="id"><body className="bg-slate-50 text-slate-800 antialiased">{children}</body></html>);
}
