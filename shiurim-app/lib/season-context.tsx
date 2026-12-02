'use client'

// Seasonal theme state (currently: Chanukah). The server computes the real
// state per request (lib/chanukah.ts) and hands it down; this provider adds:
//  - a preview override for testing off-season: ?theme=chanukah&night=N
//    (N = 0 → erev, 1–8 → that night) or ?theme=off. Sticks for the tab
//    session (sessionStorage) so you can click around while previewing.
//  - the user's Candlelight-mode preference (localStorage), applied as a
//    `candlelight` class on <html> — only while the season is active.

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { CHANUKAH_OFF, type ChanukahState } from '@/lib/chanukah'

const PREVIEW_KEY = 'ybt-season-preview'
const CANDLELIGHT_KEY = 'ybt-candlelight'

type SeasonValue = ChanukahState & {
  active: boolean
  candlelight: boolean
  setCandlelight: (on: boolean) => void
}

const SeasonContext = createContext<SeasonValue>({
  ...CHANUKAH_OFF,
  active: false,
  candlelight: false,
  setCandlelight: () => {},
})

function readPreview(): ChanukahState | null {
  const params = new URLSearchParams(window.location.search)
  const theme = params.get('theme')
  if (theme === 'off') {
    sessionStorage.setItem(PREVIEW_KEY, JSON.stringify(CHANUKAH_OFF))
  } else if (theme === 'chanukah') {
    const n = Math.max(0, Math.min(8, Number(params.get('night') ?? 3) || 0))
    const state: ChanukahState = n === 0 ? { phase: 'erev', night: 0 } : { phase: 'night', night: n }
    sessionStorage.setItem(PREVIEW_KEY, JSON.stringify(state))
  } else if (theme === 'live') {
    sessionStorage.removeItem(PREVIEW_KEY)
  }
  try {
    const raw = sessionStorage.getItem(PREVIEW_KEY)
    return raw ? (JSON.parse(raw) as ChanukahState) : null
  } catch {
    return null
  }
}

export function SeasonProvider({
  initial,
  children,
}: {
  initial: ChanukahState
  children: React.ReactNode
}) {
  const [state, setState] = useState<ChanukahState>(initial)
  const [candlelight, setCandlelightState] = useState(false)

  useEffect(() => {
    const preview = readPreview()
    if (preview) setState(preview)
    setCandlelightState(localStorage.getItem(CANDLELIGHT_KEY) === '1')
  }, [])

  const active = state.phase !== 'off'
  const candlelightOn = active && candlelight

  useEffect(() => {
    const root = document.documentElement
    root.classList.toggle('candlelight', candlelightOn)
    const meta = document.querySelector('meta[name="theme-color"]')
    if (meta) meta.setAttribute('content', candlelightOn ? '#17120c' : '#ffffff')
  }, [candlelightOn])

  const setCandlelight = useCallback((on: boolean) => {
    setCandlelightState(on)
    localStorage.setItem(CANDLELIGHT_KEY, on ? '1' : '0')
  }, [])

  const value = useMemo<SeasonValue>(
    () => ({ ...state, active, candlelight: candlelightOn, setCandlelight }),
    [state, active, candlelightOn, setCandlelight],
  )

  return <SeasonContext.Provider value={value}>{children}</SeasonContext.Provider>
}

export function useChanukah() {
  return useContext(SeasonContext)
}
