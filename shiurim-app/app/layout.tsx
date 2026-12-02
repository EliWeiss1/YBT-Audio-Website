import type { Metadata, Viewport } from 'next'
import { Inter, Frank_Ruhl_Libre } from 'next/font/google'
import Script from 'next/script'
import { Analytics } from '@vercel/analytics/next'
import './globals.css'
import LayoutShell from '@/components/layout/LayoutShell'
import BottomPlayer from '@/components/player/BottomPlayer'
import ServiceWorkerRegister from '@/components/pwa/ServiceWorkerRegister'
import InstallBanner from '@/components/pwa/InstallBanner'
import { createClient } from '@/lib/supabase-server'
import { PlayerProvider } from '@/lib/player-context'
import { PwaInstallProvider } from '@/lib/pwa-install'
import { ScopeProvider } from '@/lib/scope-context'
import { SeasonProvider } from '@/lib/season-context'
import { getChanukahState } from '@/lib/chanukah'

const inter = Inter({ subsets: ['latin'] })
// Display serif used only for seasonal accents (Chanukah captions, dreidel
// letters) — exposed as a CSS variable so it never touches body text.
const frank = Frank_Ruhl_Libre({ subsets: ['latin', 'hebrew'], weight: ['500', '700'], variable: '--font-seasonal' })

export const metadata: Metadata = {
  title: 'YBT Shiurim',
  description: 'Browse, listen, and discuss thousands of shiurim',
  applicationName: 'YBT Shiurim',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'YBT Shiurim',
  },
  icons: {
    apple: '/icons/apple-touch-icon.png',
  },
}

export const viewport: Viewport = {
  themeColor: '#ffffff',
  // viewportFit: 'cover' lets the app paint behind the iPhone notch/home
  // indicator in standalone mode; safe-area insets handle the padding.
  viewportFit: 'cover',
  width: 'device-width',
  initialScale: 1,
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const chanukah = getChanukahState()

  return (
    <html lang="en" className={frank.variable}>
      <body className={inter.className}>
        {/* Catch Chrome's beforeinstallprompt even if it fires before React hydrates;
            PwaInstallProvider picks the stashed event up on mount. */}
        <Script id="pwa-early-install-prompt" strategy="beforeInteractive">{`
          window.addEventListener('beforeinstallprompt', function (e) {
            e.preventDefault();
            window.__deferredInstallPrompt = e;
          });
        `}</Script>
        <SeasonProvider initial={chanukah}>
          <PwaInstallProvider>
            <PlayerProvider userId={user?.id}>
              <ScopeProvider>
                <LayoutShell user={user ?? null}>
                  {children}
                </LayoutShell>
              </ScopeProvider>
              <BottomPlayer />
              <InstallBanner />
              <ServiceWorkerRegister />
            </PlayerProvider>
          </PwaInstallProvider>
        </SeasonProvider>
        <Analytics />
      </body>
    </html>
  )
}
