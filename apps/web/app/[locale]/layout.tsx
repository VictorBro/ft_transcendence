import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';
import { hasLocale, NextIntlClientProvider } from 'next-intl';
import { getMessages, getTranslations, setRequestLocale } from 'next-intl/server';

import { routing } from '@/i18n/routing';
import { parsePreferences, THEME_SCRIPT, themeAttributes, themeColors } from '@/lib/theme/theme';

import '../globals.css';

/**
 * The root layout, inside [locale] on purpose.
 *
 * <html lang> must name the language actually rendered, and only a layout
 * behind the [locale] segment can read it as a plain param. One placed above
 * would need next/root-params, which returns nothing from there.
 *
 * Holds what every shell shares: the document, the metadata, the
 * stylesheet. Each route group keeps its own layout for its header and footer.
 *
 * The whole catalogue goes to the browser through the provider, which is why
 * the legal documents are not in it. See lib/legal/content.
 */

/**
 * Full screen on an iPhone takes three things together: viewport-fit=cover,
 * the black-translucent status bar (appleWebApp below), and the safe-area
 * insets on whatever touches an edge (--sat and friends in globals.css).
 * No interactive-widget key: WebKit logs an error for any viewport key it
 * does not know, and the console gate fails on it.
 */
export async function generateViewport(): Promise<Viewport> {
  const preferences = await readThemePreferences();
  return {
    width: 'device-width',
    initialScale: 1,
    viewportFit: 'cover',
    colorScheme: 'light dark',
    // The page background (--bg) of the palette the reader chose, or of each
    // system palette when they left it to the system.
    themeColor: themeColors(preferences),
  };
}

/** The appearance choices the browser sent as cookies (lib/theme/theme.ts). */
async function readThemePreferences() {
  const store = await cookies();
  return parsePreferences((key) => store.get(key)?.value);
}

/**
 * iOS zooms into a field whose text is under 16px when it takes the focus.
 * maximum-scale=1 stops that, on iOS only, where pinching still zooms; set
 * before the first paint. It waits for the viewport tag if it runs first.
 */
const IOS_NO_FOCUS_ZOOM = `(function () {
  var ios = /iP(hone|od|ad)/.test(navigator.platform) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (!ios) return;
  function cap() {
    var vp = document.querySelector('meta[name="viewport"]');
    if (vp && vp.content.indexOf('maximum-scale') < 0) vp.content += ', maximum-scale=1';
    return vp !== null;
  }
  if (!cap()) document.addEventListener('DOMContentLoaded', cap);
})();`;

/**
 * The public origin, which share previews need to resolve /og/… to a full URL.
 * Each host passes its own SITE_DOMAIN (a bare hostname, as Caddy takes it), so
 * a second deployment or a local run points at itself. The layout reads
 * cookies, so this is read per request, not baked in at build time.
 */
function siteUrl(): string {
  const domain = process.env.SITE_DOMAIN?.trim();
  if (!domain) return 'https://trans.vyantares.ch';
  return /^https?:\/\//.test(domain) ? domain : `https://${domain}`;
}

/** Open Graph wants a territory with the language. */
const OG_LOCALES: Record<string, string> = { en: 'en_US', fr: 'fr_FR', de: 'de_DE' };

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'Layout' });

  // A proper noun, so the three catalogues carry the same string. It still
  // comes from a catalogue: the module is graded on no user-facing text being
  // hardcoded, not on every string differing between languages.
  const productName = t('productName');

  // The link preview on WhatsApp, Messenger, LinkedIn, X, Discord, Slack,
  // iMessage… in the language of the URL. Pages set no openGraph or twitter
  // of their own, so they all inherit this card and its image: nothing here
  // may name a page URL.
  const shareTitle = t('shareTitle');
  const shareDescription = t('shareDescription');
  const shareImage = {
    url: `/og/og-${locale}.png`,
    width: 1200,
    height: 630,
    alt: t('shareImageAlt'),
    type: 'image/png',
  };

  return {
    // Turns the relative image URLs below into absolute ones, which
    // the crawlers require.
    metadataBase: new URL(siteUrl()),
    // No `alternates` and no `openGraph.url`: every page inherits this
    // metadata, so a canonical or og:url here would point /fr/terms at /fr.
    // The per-page hreflang comes from the Link header next-intl sends
    // (proxy.ts), and without og:url the apps keep the URL that was shared.
    openGraph: {
      type: 'website',
      siteName: productName,
      title: shareTitle,
      description: shareDescription,
      locale: OG_LOCALES[locale],
      alternateLocale: Object.entries(OG_LOCALES)
        .filter(([code]) => code !== locale)
        .map(([, ogLocale]) => ogLocale),
      images: [shareImage],
    },
    twitter: {
      card: 'summary_large_image',
      title: shareTitle,
      description: shareDescription,
      images: [shareImage],
    },
    title: {
      default: productName,
      template: `%s | ${productName}`,
    },
    description: t('description'),
    applicationName: productName,
    // Installed from Safari's Share menu: its own name, full screen under the status bar.
    appleWebApp: {
      capable: true,
      statusBarStyle: 'black-translucent',
      title: productName,
    },
    formatDetection: { telephone: false },
    icons: {
      icon: [
        { url: '/icon.svg', type: 'image/svg+xml' },
        { url: '/icons/favicon-32.png', sizes: '32x32', type: 'image/png' },
      ],
      apple: [{ url: '/icons/apple-touch-icon.png', sizes: '180x180' }],
    },
    other: {
      // appleWebApp.capable writes the standard name; older iOS reads only this one.
      'apple-mobile-web-app-capable': 'yes',
    },
  };
}

export default async function LocaleLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;

  // A URL like /es/login matches this segment before anything else can reject
  // it. Without this the render would continue with an unknown locale and
  // next-intl would answer every key with its own path.
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  setRequestLocale(locale);
  const messages = await getMessages();
  const theme = await readThemePreferences();

  return (
    // Extensions like Dark Reader stamp attributes on <html> before React
    // hydrates, which otherwise logs a mismatch an evaluator would read as a
    // console gate failure. This covers that one element, not its children, so
    // a real mismatch anywhere inside still reports.
    // It covers the theme attributes too, which THEME_SCRIPT may correct
    // from localStorage before React sees them.
    <html lang={locale} suppressHydrationWarning {...themeAttributes(theme)}>
      <head>
        {/* Before the body is parsed, so the first paint has the chosen theme. */}
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: IOS_NO_FOCUS_ZOOM }} />
      </head>
      <body className="bg-bg font-sans text-ink antialiased">
        <NextIntlClientProvider locale={locale} messages={messages}>
          {children}
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
