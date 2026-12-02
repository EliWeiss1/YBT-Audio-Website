'use client'

import { useId } from 'react'
import { FlameGlyph } from './Flame'

/** Brass chanukiah, drawn as one SVG (viewBox 240×176): eight branches on
 *  nested arcs + a raised shamash in the middle.
 *
 *  `lit[i]` is per position, left→right as the viewer sees it. Candles only
 *  stand in positions that hold one tonight (`candles[i]`) — a real menorah on
 *  the third night has three candles, not eight with five unlit. */

const CX = 120
export const BRANCH_X = [24, 48, 72, 96, 144, 168, 192, 216]
const CUP_Y = 98          // top of a branch cup
const CANDLE_H = 24
const SHAMASH_CUP_Y = 64
const SHAMASH_CANDLE_H = 26
const FLAME_SCALE = 0.84

function Candle({ uid, x, cupY, height, lit, igniting, delay }: {
  uid: string; x: number; cupY: number; height: number; lit: boolean; igniting: boolean; delay: number
}) {
  const top = cupY - height
  return (
    <g>
      {lit && (
        <circle cx={x} cy={top - 11} r={20} fill={`url(#${uid}-halo)`} className="flame-glow"
          style={{ animationDelay: `${-delay * 1.4}s` }} />
      )}
      <rect x={x - 4.2} y={top} width={8.4} height={height} rx={1.8} fill={`url(#${uid}-wax)`} />
      {/* soft drip highlight */}
      <rect x={x - 2.6} y={top + 1} width={1.4} height={height * 0.55} rx={0.65} fill="#fffaf0" opacity={0.7} />
      <g transform={`translate(${x - 12 * FLAME_SCALE} ${top - 31 * FLAME_SCALE}) scale(${FLAME_SCALE})`}>
        <FlameGlyph lit={lit} igniting={igniting} delay={delay} />
      </g>
    </g>
  )
}

export default function Menorah({
  candles,
  lit,
  shamashLit,
  igniting = -2,
  className = '',
}: {
  /** which of the 8 positions hold a candle tonight */
  candles: boolean[]
  /** which of those candles are burning */
  lit: boolean[]
  shamashLit: boolean
  /** index currently being lit (one-shot ignite animation); -1 = shamash */
  igniting?: number
  className?: string
}) {
  const uid = 'm' + useId().replace(/:/g, '')
  const litCount = lit.filter(Boolean).length + (shamashLit ? 1 : 0)

  return (
    <svg viewBox="0 0 240 176" className={`overflow-visible ${className}`} aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-brass`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#f0d488" />
          <stop offset="45%" stopColor="#c9a03e" />
          <stop offset="100%" stopColor="#8a6a1f" />
        </linearGradient>
        <linearGradient id={`${uid}-brass-h`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#8a6a1f" />
          <stop offset="35%" stopColor="#e6c46a" />
          <stop offset="60%" stopColor="#f6dc94" />
          <stop offset="100%" stopColor="#9c7a26" />
        </linearGradient>
        <linearGradient id={`${uid}-wax`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#e9dcc0" />
          <stop offset="40%" stopColor="#fbf6ea" />
          <stop offset="100%" stopColor="#cdb98f" />
        </linearGradient>
        <radialGradient id={`${uid}-halo`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#ffd77a" stopOpacity="0.55" />
          <stop offset="45%" stopColor="#f5a742" stopOpacity="0.18" />
          <stop offset="100%" stopColor="#f08a24" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`${uid}-aura`} cx="50%" cy="40%" r="50%">
          <stop offset="0%" stopColor="#ffc95e" stopOpacity="0.55" />
          <stop offset="60%" stopColor="#f08a24" stopOpacity="0.12" />
          <stop offset="100%" stopColor="#f08a24" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* warm aura — grows with the number of flames */}
      <ellipse
        cx={CX} cy={64} rx={150} ry={78}
        fill={`url(#${uid}-aura)`}
        style={{ opacity: litCount ? Math.min(1, 0.25 + litCount * 0.09) : 0, transition: 'opacity 600ms ease-out' }}
      />

      {/* arms: nested half-ellipses meeting at the stem */}
      <g fill="none" stroke={`url(#${uid}-brass)`} strokeWidth={3.4} strokeLinecap="round">
        {[24, 48, 72, 96].map(d => (
          <path key={d} d={`M${CX - d} ${CUP_Y + 5} A ${d} ${d * 0.56} 0 0 0 ${CX + d} ${CUP_Y + 5}`} />
        ))}
        {/* stem */}
        <path d={`M${CX} ${SHAMASH_CUP_Y + 5} V156`} strokeWidth={4.2} />
      </g>

      {/* knop where the arms meet */}
      <circle cx={CX} cy={CUP_Y + 5 + 96 * 0.56 - 4} r={4.2} fill={`url(#${uid}-brass-h)`} />

      {/* base */}
      <path d="M104 156 L136 156 L146 166 L94 166 Z" fill={`url(#${uid}-brass-h)`} />
      <rect x={84} y={165} width={72} height={4.5} rx={2.2} fill={`url(#${uid}-brass)`} />

      {/* cups */}
      {BRANCH_X.map(x => (
        <rect key={x} x={x - 7.5} y={CUP_Y} width={15} height={6} rx={2.4} fill={`url(#${uid}-brass-h)`} />
      ))}
      <rect x={CX - 8} y={SHAMASH_CUP_Y} width={16} height={6.5} rx={2.6} fill={`url(#${uid}-brass-h)`} />

      {/* candles */}
      {BRANCH_X.map((x, i) =>
        candles[i] ? (
          <Candle
            uid={uid}
            key={x}
            x={x}
            cupY={CUP_Y}
            height={CANDLE_H}
            lit={lit[i]}
            igniting={igniting === i}
            delay={(i * 0.37) % 1.7}
          />
        ) : null,
      )}
      <Candle
        uid={uid}
        x={CX}
        cupY={SHAMASH_CUP_Y}
        height={SHAMASH_CANDLE_H}
        lit={shamashLit}
        igniting={igniting === -1}
        delay={0.9}
      />
    </svg>
  )
}

/** Positions holding a candle on night `n`: the rightmost n (candles are
 *  placed from the right, one more each night). */
export function candlesForNight(n: number): boolean[] {
  return BRANCH_X.map((_, i) => i >= 8 - n)
}
