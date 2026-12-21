import { describe, expect, it } from 'vitest'
import { DEFAULT_LOCALE, FALLBACK_LOCALE, getInitialLocale } from '../utils'

describe('default locale', () => {
  it('defaults to Vietnamese', () => {
    expect(DEFAULT_LOCALE).toBe('vi')
    expect(FALLBACK_LOCALE).toBe('vi')
    expect(getInitialLocale()).toBe('vi')
  })
})
