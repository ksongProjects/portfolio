import { Suspense } from 'react'
import type { Metadata } from 'next'
import { PortfolioLandingPage } from '@/features/portfolio/components/portfolio-landing-page'
import { PortfolioLoadingState } from '@/features/portfolio/components/portfolio-loading-state'
import { PortfolioInteractiveSection } from '@/features/portfolio/components/portfolio-project-list'
import { PortfolioSection } from '@/features/portfolio/components/portfolio-section'
import { profile, socialLinks } from '@/lib/portfolio-content'
import { getPortfolioGitHubData } from '@/server/github/repository'

export const metadata: Metadata = {
  title: 'ksongProjects | Portfolio',
  description: 'Portfolio landing page and entry point into the demo app collection.',
}

export default function Home() {
  return (
    <PortfolioLandingPage>
      <Suspense
        fallback={
          <PortfolioSection profile={profile} socialLinks={socialLinks}>
            <PortfolioLoadingState />
          </PortfolioSection>
        }
      >
        <PortfolioProjectsContent />
      </Suspense>
    </PortfolioLandingPage>
  )
}

async function PortfolioProjectsContent() {
  const initialData = await getPortfolioGitHubData()

  return (
    <PortfolioInteractiveSection
      profile={profile}
      socialLinks={socialLinks}
      initialData={initialData}
    />
  )
}
