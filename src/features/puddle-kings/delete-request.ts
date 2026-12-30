'use server'

import { getFeatureServiceStatus } from '@/server/services/registry'

export type DeleteRequestState = { status: 'idle' | 'sent' | 'mail' | 'often' | 'name' | 'failed' }

const ACCOUNTS = { google: 'Google', apple: 'Apple', guest: 'Guest, no sign-in' }
const field = (data: FormData, name: string, most: number) => String(data.get(name) ?? '').replace(/\s+/g, ' ').trim().slice(0, most)

/** Sends the request to our mailbox, the same way as "Contact support" in the app. Only the game server knows the address, and it refuses requests from browsers, so this goes through the website. */
export async function requestDeletion(_: DeleteRequestState, data: FormData): Promise<DeleteRequestState> {
  const name = field(data, 'name', 40)
  const mail = field(data, 'mail', 254)
  const account = field(data, 'account', 10)
  const more = field(data, 'more', 500)

  if (!name) return { status: 'name' }
  if (!mail) return { status: 'mail' }

  const { baseUrl } = getFeatureServiceStatus('mini-games')
  const text = [
    'REQUEST TO DELETE AN ACCOUNT, from the website',
    `Display name: ${name}`,
    `Signed in with: ${Object.hasOwn(ACCOUNTS, account) ? ACCOUNTS[account as keyof typeof ACCOUNTS] : 'unknown'}`,
    `More: ${more || 'nothing'}`,
  ].join('\n')

  try {
    const res = await fetch(`${baseUrl}/arcade/support`, {
      method: 'POST',
      body: JSON.stringify({ kind: 'other', text, mail, version: 'website', phone: 'website' }),
      signal: AbortSignal.timeout(12_000),
      cache: 'no-store',
    })
    if (!res.ok) return { status: 'failed' }
    const { no } = (await res.json()) as { no?: string }
    return { status: no === 'mail' || no === 'often' ? no : no ? 'failed' : 'sent' }
  } catch {
    return { status: 'failed' }
  }
}
