import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({ variable: "--font-jakarta", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "OnePayroll", template: "%s · OnePayroll" },
  description: "Low-cost, powerful, simple payroll for Zambian businesses. By One Digital.",
  icons: { icon: "/onepayroll-favicon-32.png", apple: "/icon-192.png" },
};

export const viewport: Viewport = { themeColor: "#2FCB74", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${jakarta.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col font-sans">{children}</body>
    </html>
  );
}
