import { api } from '../api'
import { resolveExpiryPayload } from './index'
import { decodeAddressToken } from './local-address-cache'

const DEFAULT_ADDRESS_REGEX = /[^a-z0-9]/g

export const getCreateAddressDomains = (openSettings, userSettings) => {
    const domains = openSettings?.domains || []
    const roleDomains = userSettings?.user_role?.domains
    if (Array.isArray(roleDomains) && roleDomains.length > 0) {
        const allowed = new Set(roleDomains)
        return domains.filter((domain) => allowed.has(domain.value))
    }
    const defaultDomains = openSettings?.defaultDomains
    if (Array.isArray(defaultDomains) && defaultDomains.length > 0) {
        const allowed = new Set(defaultDomains)
        return domains.filter((domain) => allowed.has(domain.value))
    }
    return domains
}

export const canCreateNewAddress = (openSettings, userSettings) => {
    if (!openSettings?.fetched) return false
    if (!openSettings.enableUserCreateEmail) return false
    if (openSettings.disableAnonymousUserCreateEmail && !userSettings?.user_email) return false
    return getCreateAddressDomains(openSettings, userSettings).length > 0
}

export const canRandomSubdomainForDomain = (openSettings, domain) => {
    if (!domain) return false
    return (openSettings?.randomSubdomainDomains || []).includes(domain)
}

export const getAddressRegex = (openSettings) => {
    if (!openSettings?.addressRegex) return DEFAULT_ADDRESS_REGEX
    try {
        return new RegExp(openSettings.addressRegex, 'g')
    } catch (error) {
        console.error('Invalid addressRegex', error)
        return DEFAULT_ADDRESS_REGEX
    }
}

const randomChars = (alphabet, length) => {
    const values = crypto.getRandomValues(new Uint32Array(length))
    return Array.from(values, (value) => alphabet[Math.floor((value / 2 ** 32) * alphabet.length)]).join('')
}

/**
 * Generate a random mailbox local part that satisfies the configured address
 * rules. Mirrors the Worker's random name generation so a one-click switch
 * does not depend on any external script.
 */
export const generateRandomAddressName = (openSettings) => {
    const minLength = Math.max(1, Number(openSettings?.minAddressLen) || 1)
    const maxLength = Math.max(minLength, Number(openSettings?.maxAddressLen) || 30)
    const regex = getAddressRegex(openSettings)
    const length = Math.min(Math.max(minLength, Math.min(10, maxLength)), maxLength)

    for (let attempt = 0; attempt < 20; attempt++) {
        const candidate = randomChars('abcdefghijklmnopqrstuvwxyz0123456789', length)
        const filtered = candidate.replace(regex, '')
        if (filtered.length >= minLength && filtered.length <= maxLength) {
            return filtered
        }
    }

    const fallback = randomChars('abcdefghijklmnopqrstuvwxyz', length)
    return fallback.slice(0, maxLength)
}

export const resolveAutoCreateDomain = (openSettings, userSettings, currentAddress = '') => {
    const domains = getCreateAddressDomains(openSettings, userSettings)
    if (domains.length === 0) return ''
    const currentDomain = typeof currentAddress === 'string' ? currentAddress.split('@')[1] : ''
    if (currentDomain) {
        const matching = domains.find((domain) => domain.value === currentDomain)
        if (matching) return matching.value
    }
    return domains[0].value
}

/**
 * Create a fresh random mailbox and make it the active one.
 *
 * Returns `{ created: true, res }` on success, or `{ created: false, reason }`
 * when the site configuration does not allow a one-click creation and the user
 * should be shown the regular creation form instead.
 */
export const createRandomAddress = async ({
    openSettings,
    userSettings,
    currentAddress = '',
    turnstileEnabled = false,
    cfToken = '',
    isTelegram = false,
    telegramApp = null,
}) => {
    if (!canCreateNewAddress(openSettings, userSettings)) {
        return { created: false, reason: 'disabled' }
    }
    if (turnstileEnabled && !cfToken) {
        return { created: false, reason: 'turnstile' }
    }

    const domain = resolveAutoCreateDomain(openSettings, userSettings, currentAddress)
    const enableRandomSubdomain = canRandomSubdomainForDomain(openSettings, domain)
    const name = generateRandomAddressName(openSettings)
    const expiryPayload = resolveExpiryPayload('never', null) || {}

    let res
    if (isTelegram && telegramApp?.initData) {
        res = await api.fetch('/telegram/new_address', {
            method: 'POST',
            body: JSON.stringify({
                initData: telegramApp.initData,
                address: `${name}@${domain}`,
                cf_token: cfToken,
                enableRandomSubdomain,
            }),
        })
    } else {
        res = await api.fetch('/api/new_address', {
            method: 'POST',
            body: JSON.stringify({
                name,
                domain,
                cf_token: cfToken,
                enableRandomSubdomain,
                ...expiryPayload,
            }),
        })
    }

    if (!res?.jwt) {
        throw new Error('Failed to create a new address')
    }

    return {
        created: true,
        res,
        address: res.address || decodeAddressToken(res.jwt)?.address || '',
    }
}

/**
 * Make a freshly created address the active mailbox, refresh its settings and
 * optionally bind it to the logged-in user account.
 */
export const applyCreatedAddress = async ({ res, jwt, addressPassword, api, bindUserAddress = null }) => {
    jwt.value = res.jwt
    if (addressPassword) addressPassword.value = res.password || ''
    await api.getSettings()
    if (typeof bindUserAddress === 'function') {
        await bindUserAddress()
    }
}
