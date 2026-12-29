import { revalidateTag, unstable_cache } from 'next/cache'
import type {
  GitHubPortfolioData,
  Project,
  ProjectStatus,
  RepoActivity,
  RepoRelease,
} from '@/lib/types'

const GITHUB_ORGANIZATION = 'ksongProjects'
const GITHUB_API_VERSION = '2022-11-28'
const GITHUB_PROJECTS_CACHE_TAG = 'github-organization-projects'
const REPO_ACTIVITY_REVALIDATE_SECONDS = 60 * 60
const FAILED_LOAD_RETRY_SECONDS = 60
const WEBSITE_TIMEOUT_MS = 5000
const GITHUB_PER_PAGE = 100
const WEEKLY_WINDOW_WEEKS = 12
const WEEKLY_WINDOW_DAYS = WEEKLY_WINDOW_WEEKS * 7
const OVERALL_CONTRIBUTION_WEEKS = 16
const OVERALL_CONTRIBUTION_DAYS = OVERALL_CONTRIBUTION_WEEKS * 7
const MAX_COMMIT_PAGES = 3
const MS_PER_DAY = 24 * 60 * 60 * 1000
const IN_DEVELOPMENT_MAX_DAYS = 14
const LIVE_PRODUCTION_MAX_DAYS = 30

const TITLE_ACRONYMS: Record<string, string> = {
  ai: 'AI',
  api: 'API',
  ar: 'AR',
  cli: 'CLI',
  css: 'CSS',
  db: 'DB',
  html: 'HTML',
  http: 'HTTP',
  ios: 'iOS',
  json: 'JSON',
  macos: 'macOS',
  ml: 'ML',
  os: 'OS',
  sdk: 'SDK',
  sql: 'SQL',
  ui: 'UI',
  ux: 'UX',
  vr: 'VR',
  '2d': '2D',
  '3d': '3D',
}

type GitHubRepoResponse = {
  name: string
  full_name: string
  html_url: string
  private?: boolean
  description?: string | null
  homepage?: string | null
  pushed_at?: string | null
  updated_at?: string | null
}

type GitHubReleaseResponse = {
  tag_name: string
  name?: string | null
  html_url: string
  published_at?: string | null
  created_at?: string | null
  draft?: boolean
  prerelease?: boolean
}

type GitHubCommitResponse = {
  commit?: {
    author?: {
      date?: string | null
    } | null
    committer?: {
      date?: string | null
    } | null
  } | null
}

type GitHubContributionCalendar = {
  weeks?: Array<{
    contributionDays?: Array<{
      date?: string
      contributionCount?: number
    }>
  }>
}

type GitHubGraphQLContributionsResponse = {
  data?: {
    viewer?: {
      contributionsCollection?: {
        contributionCalendar?: GitHubContributionCalendar
      }
    } | null
    user?: {
      contributionsCollection?: {
        contributionCalendar?: GitHubContributionCalendar
      }
    } | null
  }
  errors?: Array<{ message?: string }>
}

type GitHubFetchMode = 'cached' | 'fresh'

// A token that GitHub has refused. Public data is also available without one.
let refusedToken: string | undefined

function getGitHubToken() {
  const token = process.env.GITHUB_TOKEN?.trim()

  return token && token !== refusedToken ? token : undefined
}

function getContributionsUser() {
  const login = process.env.GITHUB_CONTRIBUTIONS_USER?.trim()

  return login || undefined
}

function buildGitHubHeaders(token?: string) {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'portfolio-next',
    'X-GitHub-Api-Version': GITHUB_API_VERSION,
  }

  if (token) {
    headers.Authorization = `Bearer ${token}`
  }

  return headers
}

function requestGitHub(url: string, fetchMode: GitHubFetchMode, token?: string) {
  return fetch(
    url,
    fetchMode === 'fresh'
      ? {
          cache: 'no-store',
          headers: buildGitHubHeaders(token),
        }
      : {
          headers: buildGitHubHeaders(token),
          next: {
            revalidate: REPO_ACTIVITY_REVALIDATE_SECONDS,
            tags: [GITHUB_PROJECTS_CACHE_TAG],
          },
        },
  )
}

/** Throws when GitHub does not answer with data. */
async function fetchGitHubJsonOrThrow<T>(
  url: string,
  fetchMode: GitHubFetchMode,
  fallbackPublicUrl?: string,
): Promise<T> {
  const token = getGitHubToken()
  let response = await requestGitHub(url, fetchMode, token)

  if (response.status === 401 && token) {
    if (refusedToken !== token) {
      refusedToken = token
      console.error('GitHub refused GITHUB_TOKEN. Renew it. Going on without a token.')
    }

    response = await requestGitHub(fallbackPublicUrl ?? url, fetchMode)
  }

  if (!response.ok) {
    const requestsLeft = response.headers.get('x-ratelimit-remaining') ?? 'unknown'

    throw new Error(
      `GitHub answered ${response.status} for ${url} (requests left this hour: ${requestsLeft})`,
    )
  }

  return (await response.json()) as T
}

/** For extra details: a project is still shown without them. */
async function fetchGitHubJson<T>(url: string, fetchMode: GitHubFetchMode): Promise<T | null> {
  try {
    return await fetchGitHubJsonOrThrow<T>(url, fetchMode)
  } catch {
    return null
  }
}

function sanitizeUrl(url?: string | null) {
  const value = url?.trim()

  if (!value) {
    return undefined
  }

  try {
    const parsed = new URL(value)

    if (!['http:', 'https:'].includes(parsed.protocol)) {
      return undefined
    }

    return parsed.toString()
  } catch {
    return undefined
  }
}

/** The website of a project, or nothing when it does not answer with 200. */
async function getWorkingWebsite(url: string | null | undefined, fetchMode: GitHubFetchMode) {
  const href = sanitizeUrl(url)

  if (!href) {
    return undefined
  }

  try {
    const response = await fetch(href, {
      signal: AbortSignal.timeout(WEBSITE_TIMEOUT_MS),
      ...(fetchMode === 'fresh'
        ? { cache: 'no-store' as const }
        : {
            next: {
              revalidate: REPO_ACTIVITY_REVALIDATE_SECONDS,
              tags: [GITHUB_PROJECTS_CACHE_TAG],
            },
          }),
    })

    return response.status === 200 ? href : undefined
  } catch {
    return undefined
  }
}

function toProjectTitle(repoName: string) {
  const spaced = repoName.replace(/([a-z0-9])([A-Z])/g, '$1 $2')

  return spaced
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((part) => {
      const acronym = TITLE_ACRONYMS[part.toLowerCase()]

      if (acronym) {
        return acronym
      }

      if (part === part.toUpperCase() && part.length > 1) {
        return part
      }

      return part.charAt(0).toUpperCase() + part.slice(1)
    })
    .join(' ')
}

function toProjectStrapline(repo: GitHubRepoResponse) {
  const source = repo.description?.trim() || (repo.private ? '' : repo.full_name)

  if (!source || source.length <= 76) {
    return source
  }

  const compact = source.slice(0, 73).trimEnd()
  const lastSpaceIndex = compact.lastIndexOf(' ')

  if (lastSpaceIndex < 24) {
    return `${compact}...`
  }

  return `${compact.slice(0, lastSpaceIndex)}...`
}

function getRepoActivity(repo: GitHubRepoResponse): RepoActivity | null {
  if (repo.pushed_at) {
    return {
      label: 'Last active',
      iso: repo.pushed_at,
    }
  }

  if (repo.updated_at) {
    return {
      label: 'Last updated',
      iso: repo.updated_at,
    }
  }

  return null
}

function getRepoActivityTime(repo: GitHubRepoResponse) {
  const iso = repo.pushed_at || repo.updated_at

  if (!iso) {
    return 0
  }

  const timestamp = Date.parse(iso)

  return Number.isFinite(timestamp) ? timestamp : 0
}

function getProjectStatus(iso: string | null | undefined, nowMs: number): ProjectStatus {
  if (!iso) {
    return 'inactive'
  }

  const timestamp = Date.parse(iso)

  if (!Number.isFinite(timestamp)) {
    return 'inactive'
  }

  const elapsedDays = Math.max(0, Math.floor((nowMs - timestamp) / MS_PER_DAY))

  if (elapsedDays <= IN_DEVELOPMENT_MAX_DAYS) {
    return 'in-development'
  }

  if (elapsedDays <= LIVE_PRODUCTION_MAX_DAYS) {
    return 'live-production'
  }

  return 'inactive'
}

function getUtcDayStartMs(timestampMs: number) {
  const date = new Date(timestampMs)

  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())
}

async function fetchOrganizationRepos(fetchMode: GitHubFetchMode) {
  const repos: GitHubRepoResponse[] = []

  for (let page = 1; page < 100; page += 1) {
    const token = getGitHubToken()
    const repoType = token ? 'all' : 'public'
    const baseUrl = `https://api.github.com/orgs/${encodeURIComponent(GITHUB_ORGANIZATION)}/repos`
    const url = `${baseUrl}?type=${repoType}&sort=pushed&direction=desc&per_page=${GITHUB_PER_PAGE}&page=${page}`
    const publicUrl = `${baseUrl}?type=public&sort=pushed&direction=desc&per_page=${GITHUB_PER_PAGE}&page=${page}`
    const pageRepos = await fetchGitHubJsonOrThrow<GitHubRepoResponse[]>(
      url,
      fetchMode,
      publicUrl,
    )

    repos.push(...pageRepos)

    if (pageRepos.length < GITHUB_PER_PAGE) {
      break
    }
  }

  return repos
}

async function fetchLatestRelease(
  repo: GitHubRepoResponse,
  fetchMode: GitHubFetchMode,
): Promise<RepoRelease | null> {
  // /releases/latest returns the newest published, non-draft, non-prerelease
  // release, or 404 when the repository has none.
  const release = await fetchGitHubJson<GitHubReleaseResponse>(
    `https://api.github.com/repos/${repo.full_name}/releases/latest`,
    fetchMode,
  )
  const href = sanitizeUrl(release?.html_url)
  const tag = release?.tag_name?.trim()

  if (!release || !href || !tag || release.draft) {
    return null
  }

  const name = release.name?.trim()

  return {
    tag,
    name: name && name !== tag ? name : undefined,
    // Private repo release pages return 404 to public visitors.
    href: repo.private ? undefined : href,
    iso: release.published_at || release.created_at || undefined,
  }
}

async function fetchRepoCommitActivity(
  repo: GitHubRepoResponse,
  fetchMode: GitHubFetchMode,
  todayUtcStartMs: number,
): Promise<{ dailyCommits: number[]; weeklyCommits: number[] }> {
  const dailyCommits = Array.from({ length: WEEKLY_WINDOW_DAYS }, () => 0)
  const weeklyCommits = Array.from({ length: WEEKLY_WINDOW_WEEKS }, () => 0)
  const windowStartMs = todayUtcStartMs - (WEEKLY_WINDOW_DAYS - 1) * MS_PER_DAY
  const lastActivityMs = getRepoActivityTime(repo)

  if (lastActivityMs < windowStartMs) {
    return { dailyCommits, weeklyCommits }
  }

  const sinceIso = new Date(windowStartMs).toISOString()

  for (let page = 1; page <= MAX_COMMIT_PAGES; page += 1) {
    const commits = await fetchGitHubJson<GitHubCommitResponse[]>(
      `https://api.github.com/repos/${repo.full_name}/commits?since=${encodeURIComponent(sinceIso)}&per_page=${GITHUB_PER_PAGE}&page=${page}`,
      fetchMode,
    )

    if (!Array.isArray(commits) || commits.length === 0) {
      break
    }

    for (const entry of commits) {
      const dateIso = entry.commit?.author?.date || entry.commit?.committer?.date

      if (!dateIso) {
        continue
      }

      const timestampMs = Date.parse(dateIso)

      if (!Number.isFinite(timestampMs)) {
        continue
      }

      const dayIndex = Math.floor((getUtcDayStartMs(timestampMs) - windowStartMs) / MS_PER_DAY)

      if (dayIndex >= 0 && dayIndex < WEEKLY_WINDOW_DAYS) {
        dailyCommits[dayIndex] += 1
        weeklyCommits[Math.floor(dayIndex / 7)] += 1
      }
    }

    if (commits.length < GITHUB_PER_PAGE) {
      break
    }
  }

  return { dailyCommits, weeklyCommits }
}

/**
 * Fetches anonymous daily contribution counts (public + private repos)
 * via GitHub GraphQL when GITHUB_TOKEN is configured.
 */
async function fetchGraphQLContributions(
  fetchMode: GitHubFetchMode,
  todayUtcStartMs: number,
): Promise<number[] | null> {
  const token = getGitHubToken()

  if (!token) {
    return null
  }

  const windowStartMs = todayUtcStartMs - (OVERALL_CONTRIBUTION_DAYS - 1) * MS_PER_DAY
  const fromIso = new Date(windowStartMs).toISOString()
  const toIso = new Date(todayUtcStartMs + MS_PER_DAY - 1).toISOString()
  const login = getContributionsUser()

  const query = login
    ? `query($login: String!, $from: DateTime!, $to: DateTime!) {
        user(login: $login) {
          contributionsCollection(from: $from, to: $to) {
            contributionCalendar {
              weeks {
                contributionDays {
                  date
                  contributionCount
                }
              }
            }
          }
        }
      }`
    : `query($from: DateTime!, $to: DateTime!) {
        viewer {
          contributionsCollection(from: $from, to: $to) {
            contributionCalendar {
              weeks {
                contributionDays {
                  date
                  contributionCount
                }
              }
            }
          }
        }
      }`

  const variables = login ? { login, from: fromIso, to: toIso } : { from: fromIso, to: toIso }

  try {
    const response = await fetch('https://api.github.com/graphql', {
      method: 'POST',
      headers: {
        ...buildGitHubHeaders(token),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ query, variables }),
      ...(fetchMode === 'fresh'
        ? { cache: 'no-store' as const }
        : {
            next: {
              revalidate: REPO_ACTIVITY_REVALIDATE_SECONDS,
              tags: [GITHUB_PROJECTS_CACHE_TAG],
            },
          }),
    })

    if (!response.ok) {
      return null
    }

    const payload = (await response.json()) as GitHubGraphQLContributionsResponse
    const calendar =
      payload.data?.user?.contributionsCollection?.contributionCalendar ??
      payload.data?.viewer?.contributionsCollection?.contributionCalendar

    if (!calendar?.weeks?.length) {
      return null
    }

    const daily = Array.from({ length: OVERALL_CONTRIBUTION_DAYS }, () => 0)

    for (const week of calendar.weeks) {
      for (const day of week.contributionDays ?? []) {
        if (!day.date || typeof day.contributionCount !== 'number') {
          continue
        }

        const timestampMs = Date.parse(`${day.date}T00:00:00Z`)

        if (!Number.isFinite(timestampMs)) {
          continue
        }

        const dayIndex = Math.floor((timestampMs - windowStartMs) / MS_PER_DAY)

        if (dayIndex >= 0 && dayIndex < OVERALL_CONTRIBUTION_DAYS) {
          daily[dayIndex] = day.contributionCount
        }
      }
    }

    return daily
  } catch {
    return null
  }
}

function aggregateRepoDailyFallback(repoDailyLists: number[][]): number[] {
  const overall = Array.from({ length: OVERALL_CONTRIBUTION_DAYS }, () => 0)
  const offset = OVERALL_CONTRIBUTION_DAYS - WEEKLY_WINDOW_DAYS

  for (const list of repoDailyLists) {
    for (let i = 0; i < list.length && offset + i < OVERALL_CONTRIBUTION_DAYS; i += 1) {
      overall[offset + i] += list[i] ?? 0
    }
  }

  return overall
}

async function loadPortfolioGitHubData(fetchMode: GitHubFetchMode): Promise<GitHubPortfolioData> {
  const nowMs = Date.now()
  const todayUtcStartMs = getUtcDayStartMs(nowMs)

  const [repos, graphQLContributions] = await Promise.all([
    fetchOrganizationRepos(fetchMode),
    fetchGraphQLContributions(fetchMode, todayUtcStartMs),
  ])

  const sortedRepos = [...repos].sort(
    (left, right) => getRepoActivityTime(right) - getRepoActivityTime(left),
  )

  const enriched = await Promise.all(
    sortedRepos.map(async (repo) => {
      const [liveHref, latestRelease] = await Promise.all([
        getWorkingWebsite(repo.homepage, fetchMode),
        fetchLatestRelease(repo, fetchMode),
      ])

      // Only showcase private repos that have a public website or published release.
      if (repo.private && !liveHref && !latestRelease) {
        return null
      }

      const { dailyCommits, weeklyCommits } = await fetchRepoCommitActivity(
        repo,
        fetchMode,
        todayUtcStartMs,
      )
      const repoActivity = getRepoActivity(repo)

      return {
        dailyCommits,
        project: {
          slug: repo.name,
          title: toProjectTitle(repo.name),
          strapline: toProjectStrapline(repo),
          isPrivate: Boolean(repo.private) || undefined,
          repoHref: repo.private ? undefined : repo.html_url,
          liveHref,
          index: '',
          status: getProjectStatus(repoActivity?.iso, nowMs),
          repoActivity,
          latestRelease,
          weeklyCommits,
        } satisfies Project,
      }
    }),
  )

  const visibleEntries = enriched.filter(
    (entry): entry is NonNullable<typeof entry> => entry !== null,
  )

  const projects = visibleEntries.map((entry, index) => ({
    ...entry.project,
    index: String(index + 1).padStart(2, '0'),
  }))

  const overallDailyContributions =
    graphQLContributions ??
    aggregateRepoDailyFallback(visibleEntries.map((entry) => entry.dailyCommits))
  const overallActivityEndIso = new Date(todayUtcStartMs).toISOString().slice(0, 10)

  return {
    projects,
    overallDailyContributions,
    overallActivityEndIso,
  }
}

// When loading throws, Next.js keeps the data it saved before.
const getCachedPortfolioGitHubData = unstable_cache(
  () => loadPortfolioGitHubData('cached'),
  ['github-organization-projects-v6', GITHUB_ORGANIZATION],
  {
    revalidate: REPO_ACTIVITY_REVALIDATE_SECONDS,
    tags: [GITHUB_PROJECTS_CACHE_TAG],
  },
)

// Using this in a page makes Next.js build that page again after a minute instead of an hour.
const retrySoon = unstable_cache(async () => true, ['github-organization-projects-retry'], {
  revalidate: FAILED_LOAD_RETRY_SECONDS,
})

/** Null when GitHub does not answer and no earlier data is saved. */
export async function getPortfolioGitHubData(): Promise<GitHubPortfolioData | null> {
  try {
    return await getCachedPortfolioGitHubData()
  } catch (error) {
    console.error('Unable to load the projects', error)
    await retrySoon()

    return null
  }
}

/** Throws when GitHub does not answer. The saved data stays as it is then. */
export async function refreshPortfolioGitHubData(): Promise<GitHubPortfolioData> {
  const data = await loadPortfolioGitHubData('fresh')

  // 'max' marks the saved data as old but keeps it in case the next load fails.
  revalidateTag(GITHUB_PROJECTS_CACHE_TAG, 'max')

  return data
}
