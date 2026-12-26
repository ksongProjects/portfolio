import { AppShell } from '@/components/app-shell'
import { PageMobileNav } from '@/components/site-nav'
import { MiniGamesFrame } from '@/features/mini-games/components/mini-games-frame'

export function MiniGamesPage() {
  return (
    <AppShell>
      <section className="mini-games">
        <div className="mini-games__nav">
          <PageMobileNav />
        </div>
        <MiniGamesFrame />
      </section>
    </AppShell>
  )
}
