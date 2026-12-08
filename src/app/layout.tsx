import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "@/components/theme-provider";
import { EngajaProvider } from "@/context/engaja-context";
import { AppShell } from "@/components/app-shell";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Engaja Social — Automação & CRM",
  description:
    "Plataforma de automação conversacional, fluxos inteligentes, atendimento unificado e gestão de contatos.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="pt-BR"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} dark h-full antialiased`}
    >
      <body className="min-h-full bg-[#f8fafc] text-zinc-950 selection:bg-indigo-500/20 selection:text-indigo-900 dark:bg-[#08090c] dark:text-zinc-100 dark:selection:bg-indigo-500/30 dark:selection:text-indigo-200">
        <ThemeProvider>
          <EngajaProvider>
            <AppShell>{children}</AppShell>
          </EngajaProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
