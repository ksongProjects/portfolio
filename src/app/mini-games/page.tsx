import type { Metadata } from 'next'
import { MiniGamesPage } from '@/features/mini-games/components/mini-games-page'

export const metadata: Metadata = {
  title: 'Puddle Kings',
  description: 'Try the demo of Puddle Kings, a water fight for your phone. Coming to the App Store and Google Play in 2027.',
}

export default function MiniGamesRoute() {
  return <MiniGamesPage />
}
