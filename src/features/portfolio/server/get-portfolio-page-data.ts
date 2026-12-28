import { profile, socialLinks } from '@/lib/portfolio-content'
import { getPortfolioGitHubData } from '@/server/github/repository'

export async function getPortfolioPageData() {
  const githubData = await getPortfolioGitHubData()

  return {
    profile,
    socialLinks,
    projects: githubData?.projects ?? null,
    overallDailyContributions: githubData?.overallDailyContributions ?? null,
    overallActivityEndIso: githubData?.overallActivityEndIso ?? null,
  }
}
