import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { PlayInvite } from '@/features/mini-games/components/play-invite'
import { STORES, invitePath, roomCode } from '../../../../public/games/app-links.js'

type Props = { params: Promise<{ code: string }> }

/** What Messenger and other apps show below the link. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const code = roomCode((await params).code)

  if (!code) return {}

  const title = 'Come play Puddle Kings with me!'
  const description = `Room ${code} is open. Tap to join the water fight.`
  const appId = /\/id(\d+)/.exec(STORES.ios.url)?.[1]

  return {
    metadataBase: new URL('https://ksongprojects.com'),
    title: { absolute: title },
    description,
    robots: { index: false },
    openGraph: { title, description, url: invitePath(code), siteName: 'Puddle Kings', type: 'website', images: [{ url: '/games/invite.png', width: 1200, height: 630, alt: 'Puddle Kings, a water fight for up to six' }] },
    twitter: { card: 'summary_large_image' },
    ...(appId && { itunes: { appId, appArgument: invitePath(code) } }),
  }
}

export default async function PlayRoute({ params }: Props) {
  const code = roomCode((await params).code)

  if (!code) notFound()

  return <PlayInvite code={code} />
}
