'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { ChanukahPhase } from '@/lib/chanukah'

const OUT_PAUSE_MS = 420   // candles dark for a beat before relighting
const STEP_MS = 280        // between candles

/** Drives the tap-to-light interaction on the hero menorah.
 *
 *  Resting state: tonight's candles burning. `light()` puts them out, then
 *  relights them one at a time, newest first: the leftmost candle is tonight's
 *  new one and is lit first, moving right. On erev there are no candles yet,
 *  so there's nothing to light (`canLight` is false). */
export function useMenorahLighting(candles: boolean[], phase: ChanukahPhase) {
  const [override, setOverride] = useState<boolean[] | null>(null)
  const [igniting, setIgniting] = useState(-2)
  const [busy, setBusy] = useState(false)
  const timers = useRef<number[]>([])

  const clear = () => { timers.current.forEach(t => window.clearTimeout(t)); timers.current = [] }

  // A new night (or preview change) resets to the resting state: drop any
  // pending timers (effect cleanup) and reset state during render.
  const key = candles.join() + phase
  useEffect(() => clear, [key])
  const [prevKey, setPrevKey] = useState(key)
  if (key !== prevKey) {
    setPrevKey(key)
    setOverride(null)
    setIgniting(-2)
    setBusy(false)
  }

  const canLight = phase === 'night' && candles.some(Boolean)

  const light = useCallback(() => {
    if (busy || !canLight) return
    clear()

    const order = candles.map((has, i) => (has ? i : -1)).filter(i => i >= 0) // left → right
    setBusy(true)
    setIgniting(-2)
    setOverride(candles.map(() => false))

    order.forEach((idx, n) => {
      timers.current.push(window.setTimeout(() => {
        setIgniting(idx)
        setOverride(prev => {
          const lit = [...(prev ?? candles.map(() => false))]
          lit[idx] = true
          return lit
        })
      }, OUT_PAUSE_MS + n * STEP_MS))
    })
    timers.current.push(window.setTimeout(() => {
      setBusy(false)
      setOverride(null)
      // keep `igniting` on the last candle until the next run so its flame
      // doesn't remount (and re-play the ignite) when the override clears
    }, OUT_PAUSE_MS + order.length * STEP_MS + 450))
  }, [busy, canLight, candles])

  return {
    lit: override ?? candles,
    igniting,
    busy,
    canLight,
    light,
  }
}
