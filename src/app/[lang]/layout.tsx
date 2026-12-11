import type { Metadata, Viewport } from "next";
import { Manrope, Newsreader } from "next/font/google";
import Script from "next/script";
import { Providers } from "@/components/providers";
import { THEME_COOKIE } from "@/features/settings/constants";
import { locales } from "@/i18n/config";
import { I18nProvider } from "@/i18n/client";
import { getI18n } from "@/i18n/server";
import "@/styles/globals.css";

/*
 * Newsreader: editorial serif with an optical-size axis — hairline capitals at
 * masthead sizes, sturdy text at reading sizes. Titles, letters, quotes, dates.
 * Manrope: interface, navigation, body text.
 * The Google "latin" subset covers French (é à ç œ « » ’ €, narrow NBSP).
 */
const newsreader = Newsreader({
  subsets: ["latin"],
  axes: ["opsz"],
  style: ["normal", "italic"],
  variable: "--font-newsreader",
  display: "swap",
});

const manrope = Manrope({
  subsets: ["latin"],
  variable: "--font-manrope",
  display: "swap",
});

export async function generateStaticParams() {
  return locales.map((lang) => ({ lang }));
}

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return {
    title: { default: t.meta.appName, template: `%s · ${t.meta.appName}` },
    description: t.meta.description,
    applicationName: t.meta.appName,
    robots: { index: false, follow: false },
    appleWebApp: { capable: true, title: t.meta.appName, statusBarStyle: "default" },
    icons: {
      icon: [{ url: "/icons/favicon-32.png", sizes: "32x32", type: "image/png" }],
      apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
    },
  };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f7f4ee" },
    { media: "(prefers-color-scheme: dark)", color: "#1e1a18" },
  ],
};

/**
 * Applies the theme chosen in Settings (light or dark; otherwise the OS
 * decides) before the page paints, from a cookie on this device.
 */
const themeScript = `try{var m=document.cookie.match(/(?:^|; )${THEME_COOKIE}=(light|dark)(?:;|$)/);if(m)document.documentElement.dataset.theme=m[1]}catch(e){}`;

export default async function RootLayout({ children }: LayoutProps<"/[lang]">) {
  const { locale, t } = await getI18n();

  return (
    // The theme script sets data-theme before first paint, hence suppressHydrationWarning.
    <html lang={locale} className={`${newsreader.variable} ${manrope.variable}`} suppressHydrationWarning>
      <body>
        <Script id="theme" strategy="beforeInteractive">
          {themeScript}
        </Script>
        <a
          href="#main"
          className="sr-only rounded-control bg-ink px-4 py-2 text-small text-paper focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50"
        >
          {t.common.skipToContent}
        </a>
        <I18nProvider locale={locale} dictionary={t}>
          <Providers>{children}</Providers>
        </I18nProvider>
      </body>
    </html>
  );
}
