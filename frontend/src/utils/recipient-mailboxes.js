export const buildRecipientMailboxOptions = (addresses, senderAddress = '') => {
  const sender = `${senderAddress ?? ''}`.trim().toLowerCase()
  const seen = new Set()
  const options = []

  for (const item of addresses || []) {
    const address = typeof item === 'string'
      ? item
      : (item?.address ?? item?.name ?? item?.label ?? item?.value)
    if (typeof address !== 'string') continue
    const normalized = address.trim().toLowerCase()
    if (!normalized || normalized === sender || seen.has(normalized)) continue
    seen.add(normalized)
    options.push({ label: address, value: address })
  }

  return options
}

export const fetchBoundMailboxOptions = async (apiFetch, senderAddress = '', pageSize = 100) => {
  const addresses = []
  let offset = 0

  while (true) {
    const { results = [], count = 0 } = await apiFetch(
      `/user_api/bind_address?limit=${pageSize}&offset=${offset}`,
      { showLoading: false }
    )
    addresses.push(...results)
    offset += results.length
    if (!results.length || offset >= count) break
  }

  return buildRecipientMailboxOptions(addresses, senderAddress)
}
