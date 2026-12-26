import type { Metadata } from 'next'
import { MiniGamesPage } from '@/features/mini-games/components/mini-games-page'

export const metadata: Metadata = {
  title: 'Mini Games',
  description: 'Real-time 1v1 browser games. Send a friend a link and play.',
}

export default function MiniGamesRoute() {
  return <MiniGamesPage />
}
