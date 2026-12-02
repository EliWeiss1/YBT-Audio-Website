import { describe, it, expect } from 'vitest'
import { getChanukahState, describeChanukah } from '../chanukah'

// Times written with an explicit Eastern offset (EST = -05:00 in December).
// Chanukah 5787: first candle Fri Dec 4 2026, eighth candle Fri Dec 11 (sunset ~4:28pm).
const at = (iso: string) => new Date(iso)

describe('getChanukahState', () => {
  it('is off well before Chanukah', () => {
    expect(getChanukahState(at('2026-11-30T12:00:00-05:00'))).toEqual({ phase: 'off', night: 0 })
  })

  it('is off on the evening of 23 Kislev (night before erev)', () => {
    expect(getChanukahState(at('2026-12-03T18:00:00-05:00')).phase).toBe('off')
  })

  it('is erev during the day of 24 Kislev', () => {
    expect(getChanukahState(at('2026-12-04T15:00:00-05:00'))).toEqual({ phase: 'erev', night: 0 })
  })

  it('is night 1 after sunset on 24 Kislev', () => {
    expect(getChanukahState(at('2026-12-04T18:00:00-05:00'))).toEqual({ phase: 'night', night: 1 })
  })

  it('keeps night 1 through the next day', () => {
    expect(getChanukahState(at('2026-12-05T12:00:00-05:00'))).toEqual({ phase: 'night', night: 1 })
  })

  it('is night 5 on the evening of Dec 8', () => {
    expect(getChanukahState(at('2026-12-08T19:00:00-05:00'))).toEqual({ phase: 'night', night: 5 })
  })

  it('is night 8 on the evening of Dec 11 and the next day', () => {
    expect(getChanukahState(at('2026-12-11T18:00:00-05:00'))).toEqual({ phase: 'night', night: 8 })
    expect(getChanukahState(at('2026-12-12T12:00:00-05:00'))).toEqual({ phase: 'night', night: 8 })
  })

  it('turns off after sunset ending the eighth day', () => {
    expect(getChanukahState(at('2026-12-12T18:00:00-05:00')).phase).toBe('off')
  })

  it('handles a server running in UTC near midnight (still Dec 4 evening in NY)', () => {
    // 2026-12-05T03:00Z = Dec 4, 10pm ET → night 1
    expect(getChanukahState(at('2026-12-05T03:00:00Z'))).toEqual({ phase: 'night', night: 1 })
  })

  it('works in another year (Chanukah 5788 starts the evening of Dec 24, 2027)', () => {
    expect(getChanukahState(at('2027-12-24T19:00:00-05:00'))).toEqual({ phase: 'night', night: 1 })
    expect(getChanukahState(at('2027-12-24T10:00:00-05:00')).phase).toBe('erev')
  })
})

describe('describeChanukah', () => {
  it('formats each phase', () => {
    expect(describeChanukah({ phase: 'night', night: 3 })).toBe('Third night of Chanukah')
    expect(describeChanukah({ phase: 'erev', night: 0 })).toBe('Chanukah begins tonight')
    expect(describeChanukah({ phase: 'off', night: 0 })).toBe('')
  })
})
