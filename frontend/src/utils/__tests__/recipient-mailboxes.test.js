import { describe, expect, it } from 'vitest'
import { buildRecipientMailboxOptions, fetchBoundMailboxOptions } from '../recipient-mailboxes'

describe('buildRecipientMailboxOptions', () => {
  it('excludes the current sender and deduplicates addresses case-insensitively', () => {
    const options = buildRecipientMailboxOptions([
      { id: 1, name: 'a@example.com' },
      { id: 2, name: 'B@example.com' },
      { id: 3, name: 'b@example.com' },
      { id: 4, name: 'c@example.com' },
    ], 'A@example.com')

    expect(options).toEqual([
      { label: 'B@example.com', value: 'B@example.com' },
      { label: 'c@example.com', value: 'c@example.com' },
    ])
  })

  it('accepts plain strings and ignores empty values', () => {
    expect(buildRecipientMailboxOptions(['', null, 'a@x.com', 'b@x.com'], '')).toEqual([
      { label: 'a@x.com', value: 'a@x.com' },
      { label: 'b@x.com', value: 'b@x.com' },
    ])
  })
})

describe('fetchBoundMailboxOptions', () => {
  it('paginates through bound addresses and excludes the sender', async () => {
    const calls = []
    const apiFetch = async (path) => {
      calls.push(path)
      if (path.includes('offset=0')) {
        return { count: 3, results: [{ name: 'a@x.com' }, { name: 'b@x.com' }] }
      }
      return { count: 3, results: [{ name: 'c@x.com' }] }
    }

    const options = await fetchBoundMailboxOptions(apiFetch, 'a@x.com', 2)
    expect(calls).toEqual([
      '/user_api/bind_address?limit=2&offset=0',
      '/user_api/bind_address?limit=2&offset=2',
    ])
    expect(options).toEqual([
      { label: 'b@x.com', value: 'b@x.com' },
      { label: 'c@x.com', value: 'c@x.com' },
    ])
  })
})
