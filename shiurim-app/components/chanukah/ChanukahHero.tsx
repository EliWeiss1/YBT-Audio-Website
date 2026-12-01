'use client'

import Link from 'next/link'
import { useChanukah } from '@/lib/season-context'
import { describeChanukah } from '@/lib/chanukah'
import Menorah, { candlesForNight } from './Menorah'
import Embers from './Embers'
import { useMenorahLighting } from './useMenorahLighting'

// Film-grain texture for the panel (SVG turbulence, tiled as a data URI).
const GRAIN =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 1 0 0 0 0 0.9 0 0 0 0 0.7 0 0 0 0.55 0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")"

/** The homepage's Chanukah moment: a deep-green window with tonight's
 *  menorah burning in it, embers rising, and a link to the Chanukah shiurim.
 *  Renders nothing outside the season. */
export default function ChanukahHero() {
  const { active, phase, night } = useChanukah()
  const candles = candlesForNight(night)
  const { lit, shamashLit, igniting, busy, light } = useMenorahLighting(candles, phase)
  if (!active) return null

  return (
    <section
      aria-label={describeChanukah({ phase, night })}
      className="relative isolate overflow-hidden rounded-2xl text-[#f6ecd6]
                 flex items-center gap-4 px-4 py-4
                 sm:flex-col sm:gap-3 sm:w-[272px] sm:shrink-0 sm:px-5 sm:pt-6 sm:pb-5"
      style={{
        background:
          'radial-gradient(70% 55% at 50% 30%, rgba(255,201,94,0.16) 0%, rgba(255,201,94,0) 70%),' +
          'radial-gradient(120% 90% at 50% 0%, #1f5a46 0%, #143a2e 55%, #0d271f 100%)',
        boxShadow:
          '0 1px 2px rgba(20,58,46,0.18), 0 10px 28px -10px rgba(20,58,46,0.55), 0 24px 48px -24px rgba(240,138,36,0.25), inset 0 0 0 1px rgba(230,196,106,0.16)',
      }}
    >
      {/* grain */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 opacity-[0.14] mix-blend-overlay"
        style={{ backgroundImage: GRAIN }}
      />
      <div className="relative w-[150px] shrink-0 sm:w-[224px]">
        {phase === 'night' && <Embers count={Math.min(11, 4 + night)} />}
        <Menorah
          candles={candles}
          lit={lit}
          shamashLit={shamashLit}
          igniting={igniting}
          className="relative w-full"
        />
        {/* Tap the shamash to light the menorah — an HTML button laid over
            the shamash for reliable focus/keyboard handling. */}
        <button
          type="button"
          onClick={light}
          disabled={busy}
          aria-label={phase === 'erev' ? 'Light the shamash' : 'Light the menorah'}
          title={phase === 'erev' ? 'Light the shamash' : 'Light the menorah'}
          className="absolute left-1/2 top-[2%] h-[40%] w-[17%] -translate-x-1/2 rounded-full
                     cursor-pointer disabled:cursor-default
                     [@media(hover:hover)]:hover:bg-[#ffd77a]/[0.07] active:bg-[#ffd77a]/15
                     focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e6c46a]/70"
        />
      </div>

      <div className="relative min-w-0 sm:text-center">
        <p className="font-seasonal text-[17px] leading-snug tracking-[-0.01em] text-[#fbf1da] sm:text-lg">
          {describeChanukah({ phase, night })}
        </p>
        <Link
          href="/chanukah"
          className="mt-1.5 inline-block rounded text-sm text-[#e6c46a] underline decoration-[#e6c46a]/40
                     underline-offset-4 hover:decoration-[#e6c46a] active:opacity-80
                     focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e6c46a]/60
                     focus-visible:ring-offset-2 focus-visible:ring-offset-[#143a2e]"
        >
          Chanukah shiurim
        </Link>
      </div>
    </section>
  )
}
