import type { ReactNode } from 'react'
import { AppShell } from '@/components/app-shell'

type PortfolioLandingPageProps = {
  children: ReactNode
}

export function PortfolioLandingPage({ children }: PortfolioLandingPageProps) {
  return <AppShell>{children}</AppShell>
}
