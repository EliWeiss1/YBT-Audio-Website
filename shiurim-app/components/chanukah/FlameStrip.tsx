'use client'

import Flame from '@/components/chanukah/Flame'
import { useChanukah } from '@/lib/season-context'
import { describeChanukah } from '@/lib/chanukah'

/** Compact eight-flame strip for the sidebar logo block: shamash on the left,
 *  then eight candles. Lit candles fill from the RIGHT (night 1 = rightmost),
 *  matching the halachic order of lighting. Renders nothing off-season. */
export default function FlameStrip() {
  const { active, phase, night } = useChanukah()
  if (!active) return null

  const lit = phase === 'night' ? night : 0
  const label = phase === 'night' ? `Night ${night}` : 'Tonight'

  return (
    <div
      role="img"
      aria-label={describeChanukah({ phase, night })}
      className="mt-1 flex items-end gap-2 h-[15px]"
    >
      <div className="flex items-end gap-[3px]">
        <Flame height={15} lit={lit > 0} delay={0.2} glow={false} />
        <span className="w-1.5" aria-hidden="true" />
        {Array.from({ length: 8 }, (_, i) => (
          <Flame
            key={i}
            height={13}
            lit={i >= 8 - lit}
            delay={((i * 0.37) % 1.6) + 0.1}
            glow={false}
          />
        ))}
      </div>
      <span
        aria-hidden="true"
        className="font-seasonal text-[11px] leading-none whitespace-nowrap"
        style={{ color: '#8a6a1f' }}
      >
        {label}
      </span>
    </div>
  )
}
