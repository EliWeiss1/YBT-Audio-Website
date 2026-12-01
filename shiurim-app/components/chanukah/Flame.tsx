'use client'

import { useId } from 'react'

/** The flame drawing itself, in a 24×32 box (wick base at bottom-center,
 *  y≈32). An SVG <g>, so it can be placed inside another SVG (the menorah)
 *  with a transform. `lit={false}` draws only the charred wick. */
export function FlameGlyph({
  lit = true,
  delay = 0,
  igniting = false,
  glow = true,
}: {
  lit?: boolean
  delay?: number
  igniting?: boolean
  glow?: boolean
}) {
  const id = useId().replace(/:/g, '')
  return (
    <g>
      <defs>
        <radialGradient id={`g${id}`} cx="50%" cy="62%" r="50%">
          <stop offset="0%" stopColor="#ffc95e" stopOpacity="0.75" />
          <stop offset="55%" stopColor="#f08a24" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#f08a24" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`b${id}`} x1="0" y1="1" x2="0" y2="0">
          <stop offset="0%" stopColor="#f08a24" />
          <stop offset="45%" stopColor="#ffc95e" />
          <stop offset="100%" stopColor="#ffe9a8" stopOpacity="0.9" />
        </linearGradient>
      </defs>

      {/* wick */}
      <rect x="11.2" y="27" width="1.6" height="5" rx="0.8" fill={lit ? '#3b2a17' : '#5c4a36'} />

      {lit && (
        // keyed on `igniting` so re-lighting replays the one-shot animation
        <g key={igniting ? 'ign' : 'lit'} className={igniting ? 'flame-ignite' : undefined}>
          {glow && (
            <ellipse
              cx="12" cy="18" rx="16" ry="18"
              fill={`url(#g${id})`}
              className="flame-glow"
              style={{ animationDelay: `${-delay * 1.3}s` }}
            />
          )}
          <g className="flame-body" style={{ animationDelay: `${-delay}s` }}>
            <path
              d="M12 1.5C14.6 8 19.5 12.5 19.5 20.2a7.5 7.5 0 0 1-15 0C4.5 12.5 9.4 8 12 1.5Z"
              fill={`url(#b${id})`}
            />
            <path
              d="M12 11c1.4 3.4 3.8 5.6 3.8 9.6a3.8 3.8 0 0 1-7.6 0c0-4 2.4-6.2 3.8-9.6Z"
              fill="#fff4d1"
            />
            <ellipse cx="12" cy="25.4" rx="1.9" ry="1.3" fill="#7aa7e6" opacity="0.55" />
          </g>
        </g>
      )}
    </g>
  )
}

/** A single candle flame as a standalone SVG — layered glow, body and core,
 *  flickering from its base. Shared by the hero menorah, the sidebar strip
 *  and the player so every flame on the site is the same flame.
 *
 *  Unlit: a short charred wick only. `delay` staggers the flicker so a row of
 *  flames never moves in lockstep. `igniting` plays the one-shot light-up. */
export default function Flame({
  height = 24,
  lit = true,
  delay = 0,
  igniting = false,
  glow = true,
  className = '',
}: {
  height?: number
  lit?: boolean
  delay?: number
  igniting?: boolean
  glow?: boolean
  className?: string
}) {
  return (
    <svg
      width={height * 0.75}
      height={height}
      viewBox="0 0 24 32"
      className={`overflow-visible ${className}`}
      aria-hidden="true"
    >
      <FlameGlyph lit={lit} delay={delay} igniting={igniting} glow={glow} />
    </svg>
  )
}
