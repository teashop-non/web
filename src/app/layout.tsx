import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "產品研發資料庫",
  description: "吃茶三千 / 喫茶小舖 產品研發資料庫",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-Hant-TW">
      <body>{children}</body>
    </html>
  );
}
