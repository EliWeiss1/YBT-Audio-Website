'use client'

import { describeChanukah } from '@/lib/chanukah'
import { useChanukah } from '@/lib/season-context'
import Menorah, { candlesForNight } from './Menorah'

const BLURB = 'Shiurim on the halachos, the Gemara in Shabbos, and the yom tov.'

/** Title row of /chanukah. Client-side so the ?theme=chanukah preview override
 *  (season context) drives the night text and the menorah. Off-season the
 *  page still works — just the title and blurb, no menorah. */
export default function ChanukahPageHeader() {
  const { active, phase, night } = useChanukah()
  const status = active ? describeChanukah({ phase, night }) : ''
  const candles = candlesForNight(night)

  return (
    <div className="flex items-center justify-between gap-6 mb-6">
      <div className="min-w-0">
        <h1 className="font-seasonal text-3xl font-bold text-stone-900 tracking-[-0.02em] mb-1">
          Chanukah
        </h1>
        <p className="text-stone-500 max-w-prose">{status ? `${status}. ${BLURB}` : BLURB}</p>
      </div>

      {active && (
        <Menorah
          candles={candles}
          lit={candles}
          shamashLit={phase === 'night'}
          className="w-[84px] sm:w-[120px] shrink-0"
        />
      )}
    </div>
  )
}
