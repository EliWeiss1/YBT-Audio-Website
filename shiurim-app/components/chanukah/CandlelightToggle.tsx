'use client'

import { useChanukah } from '@/lib/season-context'
import Flame from './Flame'

type DocWithVT = Document & { startViewTransition?: (cb: () => void) => unknown }

/** Header button that dims the site to warm candlelight (Chanukah only).
 *  Uses a View Transition cross-fade where supported (opacity-only, and the
 *  browser skips it under reduced motion); otherwise switches instantly. */
export default function CandlelightToggle() {
  const { active, candlelight, setCandlelight } = useChanukah()
  if (!active) return null

  function toggle() {
    const next = !candlelight
    const doc = document as DocWithVT
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (doc.startViewTransition && !reduce) doc.startViewTransition(() => setCandlelight(next))
    else setCandlelight(next)
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={candlelight}
      aria-label={candlelight ? 'Turn off candlelight mode' : 'Turn on candlelight mode'}
      title={candlelight ? 'Lights on' : 'Candlelight mode'}
      className={`group relative grid place-items-center w-9 h-9 rounded-full border
                  transition-colors duration-200
                  focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c9a03e]/60
                  active:scale-95
                  ${candlelight
                    ? 'border-[#c9a03e]/50 bg-[#2a2117] hover:bg-[#3a2e21]'
                    : 'border-stone-200 bg-white hover:border-[#c9a03e]/60 hover:bg-[#fbf5e6]'}`}
    >
      <svg width="14" height="22" viewBox="0 0 14 22" aria-hidden="true" className="absolute bottom-[7px]">
        {/* candle body */}
        <rect x="4" y="9" width="6" height="12" rx="1.4" fill={candlelight ? '#efe3c8' : '#f6eedc'}
          stroke={candlelight ? 'none' : '#b8912f'} strokeWidth="0.9" />
        <rect x="5" y="10" width="1.2" height="6" rx="0.6" fill="#fffaf0" opacity="0.8" />
      </svg>
      <span className="absolute top-[3px] left-1/2 -translate-x-1/2">
        <Flame height={13} lit={candlelight} glow={candlelight} />
      </span>
    </button>
  )
}
