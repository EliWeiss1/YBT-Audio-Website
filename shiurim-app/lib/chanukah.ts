// Chanukah season detection for the seasonal theme. Pure + server/client safe:
// only needs @hebcal/core. Times are New York (the yeshiva is in Far Rockaway),
// and the Hebrew day turns over at sunset there — so "tonight's night" flips
// when people actually light, not at midnight or UTC.

import { HDate, months, Zmanim, GeoLocation } from '@hebcal/core'

export type ChanukahPhase = 'off' | 'erev' | 'night'

/** `night` is 1–8 during Chanukah, 0 otherwise (incl. erev, before lighting). */
export type ChanukahState = { phase: ChanukahPhase; night: number }

export const CHANUKAH_OFF: ChanukahState = { phase: 'off', night: 0 }

const FAR_ROCKAWAY = new GeoLocation('Far Rockaway', 40.6054, -73.7551, 0, 'America/New_York')

/** Calendar date in New York, as a local Date carrying NY's y/m/d (hebcal
 *  reads the local fields, so this is right even on a UTC server). */
function civilDateInNewYork(now: Date): Date {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York', year: 'numeric', month: 'numeric', day: 'numeric',
  }).formatToParts(now)
  const get = (t: string) => Number(parts.find(p => p.type === t)!.value)
  return new Date(get('year'), get('month') - 1, get('day'))
}

/**
 * Where we are in Chanukah at `now`.
 * - 'erev'  : daytime of 24 Kislev, before sunset ("begins tonight").
 * - 'night' : from sunset starting 25 Kislev through sunset ending the 8th day.
 *             The daytime after night N still reports night N.
 * - 'off'   : any other time.
 */
export function getChanukahState(now: Date = new Date()): ChanukahState {
  const civil = civilDateInNewYork(now)
  let hd = new HDate(civil)
  const sunset = new Zmanim(FAR_ROCKAWAY, civil, false).sunset()
  const afterSunset = !Number.isNaN(sunset.getTime()) && now.getTime() >= sunset.getTime()
  if (afterSunset) hd = hd.next()

  const firstDay = new HDate(25, months.KISLEV, hd.getFullYear())
  const d = hd.deltaDays(firstDay)

  if (d >= 0 && d <= 7) return { phase: 'night', night: d + 1 }
  if (d === -1 && !afterSunset) return { phase: 'erev', night: 0 }
  return CHANUKAH_OFF
}

const ORDINALS = ['', 'First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth']

/** "Third night of Chanukah" / "Chanukah begins tonight". Empty when off. */
export function describeChanukah(state: ChanukahState): string {
  if (state.phase === 'erev') return 'Chanukah begins tonight'
  if (state.phase === 'night') return `${ORDINALS[state.night]} night of Chanukah`
  return ''
}

/** The Chanukah category nodes in the lecture tree, in display order. */
export const CHANUKAH_NODES = [
  { name: 'Halacha', nodeId: 'halacha-chanukah' },
  { name: 'Holidays', nodeId: 'holidays-chanukah' },
  { name: 'Gemara', nodeId: 'chanukah-gemarah' },
] as const
