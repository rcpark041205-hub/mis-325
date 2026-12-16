import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Header from "@/components/Header";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "OptionsLab — Learn options by simulating them",
  description: "An educational options simulator: build a trade, see your profit and loss, and understand the risk before you ever place it.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">
        <Header />
        <main className="flex-1">{children}</main>
        <footer className="border-t border-slate-800 py-6 text-center text-xs text-slate-500">
          <p className="font-medium text-slate-400">Made for MIS325</p>
          <p className="mt-1">
            OptionsLab is for education only. It is not financial advice, and simulated prices are estimates.
          </p>
        </footer>
      </body>
    </html>
  );
}
