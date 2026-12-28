import { NextResponse } from 'next/server'
import { refreshPortfolioGitHubData } from '@/server/github/repository'

export const runtime = 'nodejs'

export async function POST() {
  try {
    const data = await refreshPortfolioGitHubData()

    return NextResponse.json({
      projects: data.projects,
      overallDailyContributions: data.overallDailyContributions,
      overallActivityEndIso: data.overallActivityEndIso,
      refreshedAt: new Date().toISOString(),
    })
  } catch (error) {
    console.error('Unable to refresh the projects', error)

    return NextResponse.json({ error: 'GitHub did not answer.' }, { status: 502 })
  }
}
