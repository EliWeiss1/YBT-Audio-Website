import { afterEach, describe, expect, it } from 'vitest'
import { r2KeyFromUrl, r2PublicBases } from '@/lib/r2'
import { isR2Hosted } from '@/lib/lecture-utils'

const OLD = 'https://pub-f7e468cb523143d080b0a917b25420fd.r2.dev'
const NEW = 'https://audio.ybtshiurim.org'
const saved = { pub: process.env.R2_PUBLIC_URL, legacy: process.env.R2_LEGACY_PUBLIC_URLS }

afterEach(() => {
  process.env.R2_PUBLIC_URL = saved.pub
  process.env.R2_LEGACY_PUBLIC_URLS = saved.legacy
  if (saved.pub === undefined) delete process.env.R2_PUBLIC_URL
  if (saved.legacy === undefined) delete process.env.R2_LEGACY_PUBLIC_URLS
})

describe('r2KeyFromUrl', () => {
  it('before cutover: only the old public URL maps to a key', () => {
    process.env.R2_PUBLIC_URL = OLD
    delete process.env.R2_LEGACY_PUBLIC_URLS
    expect(r2KeyFromUrl(`${OLD}/Chumash/BN-9293%20Genesis%2025.mp3`)).toBe('Chumash/BN-9293 Genesis 25.mp3')
    expect(r2KeyFromUrl(`${NEW}/Chumash/x.mp3`)).toBeNull()
  })

  it('after cutover: new host and legacy host both map to the same key', () => {
    process.env.R2_PUBLIC_URL = `${NEW}/`
    process.env.R2_LEGACY_PUBLIC_URLS = ` ${OLD} , `
    expect(r2PublicBases()).toEqual([NEW, OLD])
    const key = 'Discussion/Tefila/BN-9303 Prayer (#1).mp3'
    expect(r2KeyFromUrl(`${NEW}/Discussion/Tefila/BN-9303%20Prayer%20(%231).mp3`)).toBe(key)
    expect(r2KeyFromUrl(`${OLD}/Discussion/Tefila/BN-9303%20Prayer%20(%231).mp3`)).toBe(key)
  })

  it('rejects other hosts and prefix look-alikes', () => {
    process.env.R2_PUBLIC_URL = NEW
    expect(r2KeyFromUrl('https://www.ybt.org/audio/x.mp3')).toBeNull()
    expect(r2KeyFromUrl('https://audio.ybtshiurim.org.evil.com/x.mp3')).toBeNull()
  })
})

describe('isR2Hosted', () => {
  it('accepts r2.dev and the YBT custom domain, nothing else', () => {
    expect(isR2Hosted(`${OLD}/a.mp3`)).toBe(true)
    expect(isR2Hosted(`${NEW}/a.mp3`)).toBe(true)
    expect(isR2Hosted('https://www.ybt.org/a.mp3')).toBe(false)
    expect(isR2Hosted('https://audio.ybtshiurim.org.evil.com/a.mp3')).toBe(false)
    expect(isR2Hosted('not a url')).toBe(false)
  })
})
