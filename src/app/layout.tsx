import type { Metadata } from "next";
import { Be_Vietnam_Pro, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const sans = Be_Vietnam_Pro({
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-be-vietnam",
  display: "swap",
});

const mono = JetBrains_Mono({
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600"],
  variable: "--font-jetbrains",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Thiết Kế Điện — Bản vẽ mặt bằng & hệ thống điện",
    template: "%s · Thiết Kế Điện",
  },
  description:
    "Công cụ thiết kế mặt bằng và hệ thống điện cho kỹ sư, thợ điện: kích thước thật (mm), chia lộ, tính tải, xuất DXF và PDF.",
  applicationName: "Thiết Kế Điện",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="vi" className={`${sans.variable} ${mono.variable}`}>
      <body className="min-h-dvh bg-paper font-sans text-ink-900">{children}</body>
    </html>
  );
}
