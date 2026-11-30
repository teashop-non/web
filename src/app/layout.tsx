import type { Metadata } from "next";
import { Noto_Sans_TC } from "next/font/google";
import "./globals.css";

const notoSansTC = Noto_Sans_TC({
  weight: ["400", "500", "600", "700"],
  display: "swap",
  preload: false,
  variable: "--font-noto-sans-tc",
});

export const metadata: Metadata = {
  title: "產品研發資料庫",
  description: "吃茶三千 / 喫茶小舖 產品研發資料庫",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-Hant-TW" className={notoSansTC.variable}>
      <body>{children}</body>
    </html>
  );
}
