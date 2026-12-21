import { afterEach, describe, expect, it, vi } from 'vitest'
import {
    applyCreatedAddress,
    canCreateNewAddress,
    canRandomSubdomainForDomain,
    createRandomAddress,
    generateRandomAddressName,
    getCreateAddressDomains,
    resolveAutoCreateDomain,
} from '../address-auto-create'

const mockApiFetch = vi.fn()

vi.mock('../../api', () => ({
    api: {
        fetch: (...args) => mockApiFetch(...args),
    },
}))

afterEach(() => {
    vi.restoreAllMocks()
    mockApiFetch.mockReset()
})

const baseOpenSettings = {
    fetched: true,
    enableUserCreateEmail: true,
    disableAnonymousUserCreateEmail: false,
    disableCustomAddressName: false,
    domains: [
        { label: 'example.com', value: 'example.com' },
        { label: 'mail.example.com', value: 'mail.example.com' },
    ],
    defaultDomains: [],
    randomSubdomainDomains: [],
    minAddressLen: 1,
    maxAddressLen: 30,
    addressRegex: '',
}

describe('address auto create helpers', () => {
    it('filters domains by user role, then by default domains', () => {
        expect(getCreateAddressDomains(baseOpenSettings, { user_role: null }).map((d) => d.value))
            .toEqual(['example.com', 'mail.example.com'])
        expect(getCreateAddressDomains(baseOpenSettings, { user_role: { domains: ['mail.example.com'] } }).map((d) => d.value))
            .toEqual(['mail.example.com'])
        expect(getCreateAddressDomains({ ...baseOpenSettings, defaultDomains: ['example.com'] }, { user_role: null }).map((d) => d.value))
            .toEqual(['example.com'])
    })

    it('only allows creation when the feature is enabled and a domain is available', () => {
        expect(canCreateNewAddress(baseOpenSettings, { user_email: '' })).toBe(true)
        expect(canCreateNewAddress({ ...baseOpenSettings, enableUserCreateEmail: false }, { user_email: '' })).toBe(false)
        expect(canCreateNewAddress({ ...baseOpenSettings, disableAnonymousUserCreateEmail: true }, { user_email: '' })).toBe(false)
        expect(canCreateNewAddress({ ...baseOpenSettings, disableAnonymousUserCreateEmail: true }, { user_email: 'user@example.com' })).toBe(true)
        expect(canCreateNewAddress({ ...baseOpenSettings, domains: [] }, { user_email: '' })).toBe(false)
    })

    it('generates a name that satisfies the configured regex and length', () => {
        for (let i = 0; i < 20; i++) {
            const name = generateRandomAddressName({ ...baseOpenSettings, addressRegex: '[^a-z]' })
            expect(name).toMatch(/^[a-z]+$/)
            expect(name.length).toBeGreaterThanOrEqual(1)
            expect(name.length).toBeLessThanOrEqual(30)
        }
        expect(generateRandomAddressName({ ...baseOpenSettings, minAddressLen: 5, maxAddressLen: 5 }))
            .toHaveLength(5)
    })

    it('prefers the current domain when it is still allowed', () => {
        expect(resolveAutoCreateDomain(baseOpenSettings, { user_role: null }, 'abc@mail.example.com'))
            .toBe('mail.example.com')
        expect(resolveAutoCreateDomain(baseOpenSettings, { user_role: null }, 'abc@other.example.com'))
            .toBe('example.com')
        expect(canRandomSubdomainForDomain({ ...baseOpenSettings, randomSubdomainDomains: ['example.com'] }, 'example.com'))
            .toBe(true)
        expect(canRandomSubdomainForDomain(baseOpenSettings, 'example.com')).toBe(false)
    })

    it('posts a random address to /api/new_address and returns the created address', async () => {
        mockApiFetch.mockResolvedValue({
            address: 'random123@example.com',
            jwt: 'header.payload.signature',
        })
        const res = await createRandomAddress({
            openSettings: baseOpenSettings,
            userSettings: { user_email: '' },
            currentAddress: 'old@example.com',
        })
        expect(res.created).toBe(true)
        expect(res.address).toBe('random123@example.com')
        expect(mockApiFetch).toHaveBeenCalledWith('/api/new_address', expect.objectContaining({
            method: 'POST',
        }))
        const body = JSON.parse(mockApiFetch.mock.calls[0][1].body)
        expect(body.domain).toBe('example.com')
        expect(body.name).toMatch(/^[a-z0-9]+$/)
        expect(body.enableRandomSubdomain).toBe(false)
    })

    it('reports disabled and turnstile states without calling the API', async () => {
        const disabled = await createRandomAddress({
            openSettings: { ...baseOpenSettings, enableUserCreateEmail: false },
            userSettings: {},
        })
        expect(disabled).toEqual({ created: false, reason: 'disabled' })

        const turnstile = await createRandomAddress({
            openSettings: baseOpenSettings,
            userSettings: {},
            turnstileEnabled: true,
        })
        expect(turnstile).toEqual({ created: false, reason: 'turnstile' })
        expect(mockApiFetch).not.toHaveBeenCalled()
    })

    it('uses the Telegram endpoint when inside Telegram', async () => {
        mockApiFetch.mockResolvedValue({ address: 'tg123@example.com', jwt: 'jwt' })
        const res = await createRandomAddress({
            openSettings: baseOpenSettings,
            userSettings: {},
            isTelegram: true,
            telegramApp: { initData: 'init-data' },
        })
        expect(res.created).toBe(true)
        expect(mockApiFetch).toHaveBeenCalledWith('/telegram/new_address', expect.anything())
        const body = JSON.parse(mockApiFetch.mock.calls[0][1].body)
        expect(body.initData).toBe('init-data')
        expect(body.address).toMatch(/@example\.com$/)
    })

    it('sends the Turnstile token when verification is required', async () => {
        mockApiFetch.mockResolvedValue({ address: 'new@example.com', jwt: 'new-jwt' })
        const res = await createRandomAddress({
            openSettings: baseOpenSettings,
            userSettings: {},
            turnstileEnabled: true,
            cfToken: 'turnstile-token',
        })
        expect(res.created).toBe(true)
        const body = JSON.parse(mockApiFetch.mock.calls[0][1].body)
        expect(body.cf_token).toBe('turnstile-token')
    })

    it('applies the created address and binds it to the logged-in user', async () => {
        const calls = []
        const jwt = { value: 'old-jwt' }
        const addressPassword = { value: '' }
        const api = {
            getSettings: vi.fn(async () => { calls.push('getSettings') }),
        }
        await applyCreatedAddress({
            res: { jwt: 'new-jwt', password: 'new-password' },
            jwt,
            addressPassword,
            api,
            bindUserAddress: async () => { calls.push('bind') },
        })
        expect(jwt.value).toBe('new-jwt')
        expect(addressPassword.value).toBe('new-password')
        expect(calls).toEqual(['getSettings', 'bind'])
    })
})
