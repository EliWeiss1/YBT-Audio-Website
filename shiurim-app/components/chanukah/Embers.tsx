/** A handful of gold sparks drifting up from the menorah. CSS-only (see
 *  `.ember` in globals.css); hidden entirely under prefers-reduced-motion.
 *  Values are fixed rather than random so server and client render the same. */

const EMBERS = [
  { left: 18, size: 3, delay: 0, duration: 6.5, drift: 10, rise: 150, opacity: 0.8 },
  { left: 31, size: 2, delay: 2.2, duration: 7.5, drift: -8, rise: 130, opacity: 0.6 },
  { left: 39, size: 2.5, delay: 4.1, duration: 6.8, drift: 14, rise: 170, opacity: 0.7 },
  { left: 46, size: 2, delay: 1.1, duration: 8.2, drift: -12, rise: 160, opacity: 0.55 },
  { left: 53, size: 3, delay: 3.3, duration: 7.1, drift: 6, rise: 175, opacity: 0.75 },
  { left: 60, size: 2, delay: 5.4, duration: 6.2, drift: -6, rise: 140, opacity: 0.6 },
  { left: 67, size: 2.5, delay: 0.6, duration: 7.8, drift: 12, rise: 165, opacity: 0.7 },
  { left: 75, size: 2, delay: 2.9, duration: 6.9, drift: -10, rise: 135, opacity: 0.55 },
  { left: 86, size: 3, delay: 4.8, duration: 8.4, drift: 8, rise: 155, opacity: 0.65 },
  { left: 28, size: 1.5, delay: 6.1, duration: 7.3, drift: 16, rise: 180, opacity: 0.5 },
  { left: 71, size: 1.5, delay: 6.8, duration: 7.6, drift: -14, rise: 170, opacity: 0.5 },
]

export default function Embers({ count = EMBERS.length }: { count?: number }) {
  return (
    // Positioned over the menorah (its wrapper is `relative`); sparks start at
    // flame height and are clipped by the panel, not by this box.
    <div className="pointer-events-none absolute inset-x-0 top-0 h-[30%]" aria-hidden="true">
      {EMBERS.slice(0, count).map((e, i) => (
        <span
          key={i}
          className="ember"
          style={{
            left: `${e.left}%`,
            width: e.size * 2,
            height: e.size * 2,
            ['--ember-delay' as string]: `${e.delay}s`,
            ['--ember-duration' as string]: `${e.duration}s`,
            ['--ember-drift' as string]: `${e.drift}px`,
            ['--ember-rise' as string]: `${e.rise}px`,
            ['--ember-opacity' as string]: e.opacity,
          }}
        />
      ))}
    </div>
  )
}
