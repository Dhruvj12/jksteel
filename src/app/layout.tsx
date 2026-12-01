import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { Toaster } from "sonner";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });

export const metadata: Metadata = {
  title: { default: "J K Steel — Operations", template: "%s · J K Steel" },
  description: "Inventory, warehouse and operations database for J K Steel Strips LLP",
  icons: { icon: "/icon.svg" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={inter.variable}>
      <body className="min-h-screen font-sans text-[14px]">
        {children}
        <Toaster position="bottom-right" toastOptions={{ classNames: { toast: "!rounded-lg !border-line !shadow-[var(--shadow-pop)] !text-[13px]" } }} richColors closeButton />
      </body>
    </html>
  );
}
