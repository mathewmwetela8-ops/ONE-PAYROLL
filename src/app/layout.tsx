import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { PwaRegister } from "@/components/pwa";

const jakarta = Plus_Jakarta_Sans({ variable: "--font-jakarta", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "OnePayroll", template: "%s · OnePayroll" },
  description: "Low-cost, powerful, simple payroll for Zambian businesses. By One Digital.",
  metadataBase: new URL(process.env.APP_URL ?? "http://localhost:3000"),
  applicationName: "OnePayroll",
  openGraph: {
    siteName: "OnePayroll",
    type: "website",
    locale: "en_ZM",
    images: [{ url: "/og.png", width: 1200, height: 630, alt: "OnePayroll: payroll for Zambian businesses" }],
  },
  icons: { icon: "/onepayroll-favicon-32.png", apple: "/icon-180.png" },
  appleWebApp: { capable: true, title: "OnePayroll", statusBarStyle: "default" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = { themeColor: "#2FCB74", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${jakarta.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col font-sans">
        {children}
        <PwaRegister />
      </body>
    </html>
  );
}
