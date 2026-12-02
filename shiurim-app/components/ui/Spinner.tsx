'use client'

import { useId } from 'react'
import { useChanukah } from '@/lib/season-context'

/** The app's inline loading spinner. Off-season it is the classic circle +
 *  arc (identical to the old inline markup); during Chanukah it is a small
 *  spinning dreidel at the same box size. `className` sets the size/color
 *  classes (default "w-4 h-4"). */
export default function Spinner({ className = 'w-4 h-4' }: { className?: string }) {
  const { active } = useChanukah()
  const id = useId().replace(/:/g, '')

  if (!active) {
    return (
      <svg className={`${className} animate-spin`} fill="none" viewBox="0 0 24 24">
        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
      </svg>
    )
  }

  return (
    <span className={`inline-block dreidel-spin ${className}`} role="status" aria-label="Loading">
      <svg viewBox="0 0 24 24" className="block w-full h-full" aria-hidden="true">
        <defs>
          <linearGradient id={`d${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#e6c46a" />
            <stop offset="100%" stopColor="#b8912f" />
          </linearGradient>
        </defs>
        {/* handle */}
        <rect x="10.8" y="0.8" width="2.4" height="4.4" rx="1.2" fill="#b8912f" stroke="#8a6a1f" strokeWidth="0.8" />
        {/* body: square shoulders tapering to a point */}
        <path
          d="M4.5 5.8h15v9.4L12 23.2 4.5 15.2Z"
          fill={`url(#d${id})`}
          stroke="#8a6a1f"
          strokeWidth="1.1"
          strokeLinejoin="round"
        />
        <text
          x="12"
          y="14.2"
          textAnchor="middle"
          fontSize="9.5"
          fontWeight="700"
          fill="#1a4a3a"
          className="font-seasonal"
        >
          ג
        </text>
      </svg>
    </span>
  )
}
