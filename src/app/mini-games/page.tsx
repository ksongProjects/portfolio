import type { Metadata } from 'next'
import { MiniGamesPage } from '@/features/mini-games/components/mini-games-page'

export const metadata: Metadata = {
  title: 'Mini Games',
  description: 'Climb the tower in Gladiator, or send friends a link and race, trap or duel them.',
}

export default function MiniGamesRoute() {
  return <MiniGamesPage />
}
