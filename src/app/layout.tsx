import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { cookies } from "next/headers";
import { ThemeProvider, Theme } from "@/components/theme/ThemeProvider";
import { AccessibilityProvider, DensityMode } from "@/components/theme/AccessibilityProvider";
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
  title: "TeamManager — Operations Centre",
  description: "Logistics operations task scheduling & team workload manager",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const cookieStore = await cookies();
  const rawTheme = cookieStore.get('app_theme')?.value;
  const initialTheme: Theme =
    rawTheme === 'light' || rawTheme === 'system' ? rawTheme : 'dark';

  const rawDensity = cookieStore.get('app_density')?.value;
  const initialDensity: DensityMode =
    rawDensity === 'compact' ? 'compact' : 'comfortable';

  const initialHighContrast = cookieStore.get('app_high_contrast')?.value === 'true';
  const initialDyslexicFont = cookieStore.get('app_dyslexic_font')?.value === 'true';
  const initialReducedMotion = cookieStore.get('app_reduced_motion')?.value === 'true';

  return (
    <html
      lang="en"
      suppressHydrationWarning
      data-density={initialDensity}
      data-contrast={initialHighContrast ? 'high' : 'standard'}
      data-font={initialDyslexicFont ? 'dyslexic' : 'standard'}
      data-motion={initialReducedMotion ? 'reduced' : 'standard'}
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased ${initialTheme === 'dark' ? 'dark' : ''} ${initialDensity === 'compact' ? 'compact' : ''} ${initialHighContrast ? 'high-contrast' : ''} ${initialDyslexicFont ? 'dyslexic' : ''} ${initialReducedMotion ? 'reduced-motion' : ''}`}
    >
      <body className="min-h-full flex flex-col font-sans bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors duration-150">
        <ThemeProvider initialTheme={initialTheme}>
          <AccessibilityProvider
            initialDensity={initialDensity}
            initialHighContrast={initialHighContrast}
            initialDyslexicFont={initialDyslexicFont}
            initialReducedMotion={initialReducedMotion}
          >
            {children}
          </AccessibilityProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
