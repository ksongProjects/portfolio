import { revalidateTag, unstable_cache } from 'next/cache'
import type { Project, ProjectStatus, RepoActivity, RepoRelease } from '@/lib/types'

const GITHUB_ORGANIZATION = 'ksongProjects'
const GITHUB_API_VERSION = '2022-11-28'
const GITHUB_PROJECTS_CACHE_TAG = 'github-organization-projects'
const REPO_ACTIVITY_REVALIDATE_SECONDS = 60 * 60
const FAILED_LOAD_RETRY_SECONDS = 60
const GITHUB_PER_PAGE = 100
const ACTIVITY_WINDOW_WEEKS = 13
const ACTIVITY_WINDOW_DAYS = ACTIVITY_WINDOW_WEEKS * 7
const MAX_COMMIT_PAGES = 3
const MS_PER_DAY = 24 * 60 * 60 * 1000
const IN_DEVELOPMENT_MAX_DAYS = 14
const LIVE_PRODUCTION_MAX_DAYS = 30

type GitHubRepoResponse = {
  name: string
  full_name: string
  html_url: string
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

type GitHubFetchMode = 'cached' | 'fresh'

// A token that GitHub has refused. Public data is also available without one.
let refusedToken: string | undefined

function getGitHubToken() {
  const token = process.env.GITHUB_TOKEN?.trim()

  return token && token !== refusedToken ? token : undefined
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
async function fetchGitHubJsonOrThrow<T>(url: string, fetchMode: GitHubFetchMode): Promise<T> {
  const token = getGitHubToken()
  let response = await requestGitHub(url, fetchMode, token)

  if (response.status === 401 && token) {
    if (refusedToken !== token) {
      refusedToken = token
      console.error('GitHub refused GITHUB_TOKEN. Renew it. Going on without a token.')
    }

    response = await requestGitHub(url, fetchMode)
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

function toProjectTitle(repoName: string) {
  const spaced = repoName.replace(/([a-z0-9])([A-Z])/g, '$1 $2')

  return spaced
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((part) => {
      if (part === part.toUpperCase() && part.length > 1) {
        return part
      }

      return part.charAt(0).toUpperCase() + part.slice(1)
    })
    .join(' ')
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

function toProjectStrapline(repo: GitHubRepoResponse) {
  const source = repo.description?.trim() || repo.full_name

  if (source.length <= 76) {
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

async function fetchOrganizationRepos(fetchMode: GitHubFetchMode) {
  const repos: GitHubRepoResponse[] = []

  for (let page = 1; page < 100; page += 1) {
    const pageRepos = await fetchGitHubJsonOrThrow<GitHubRepoResponse[]>(
      `https://api.github.com/orgs/${encodeURIComponent(GITHUB_ORGANIZATION)}/repos?type=public&sort=pushed&direction=desc&per_page=${GITHUB_PER_PAGE}&page=${page}`,
      fetchMode,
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
    href,
    iso: release.published_at || release.created_at || undefined,
  }
}

function getUtcDayStartMs(timestampMs: number) {
  const date = new Date(timestampMs)

  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())
}

async function fetchRepoDailyCommits(
  repo: GitHubRepoResponse,
  fetchMode: GitHubFetchMode,
  todayUtcStartMs: number,
): Promise<number[]> {
  const dailyCommits = Array.from({ length: ACTIVITY_WINDOW_DAYS }, () => 0)
  const windowStartMs = todayUtcStartMs - (ACTIVITY_WINDOW_DAYS - 1) * MS_PER_DAY
  const lastActivityMs = getRepoActivityTime(repo)

  if (lastActivityMs < windowStartMs) {
    return dailyCommits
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

      if (dayIndex >= 0 && dayIndex < ACTIVITY_WINDOW_DAYS) {
        dailyCommits[dayIndex] += 1
      }
    }

    if (commits.length < GITHUB_PER_PAGE) {
      break
    }
  }

  return dailyCommits
}

async function loadOrganizationProjects(fetchMode: GitHubFetchMode): Promise<Project[]> {
  const repos = await fetchOrganizationRepos(fetchMode)
  const nowMs = Date.now()
  const todayUtcStartMs = getUtcDayStartMs(nowMs)

  const sortedRepos = [...repos].sort(
    (left, right) => getRepoActivityTime(right) - getRepoActivityTime(left),
  )

  const projects = await Promise.all(
    sortedRepos.map(async (repo, index) => {
      const [latestRelease, dailyCommits] = await Promise.all([
        fetchLatestRelease(repo, fetchMode),
        fetchRepoDailyCommits(repo, fetchMode, todayUtcStartMs),
      ])
      const repoActivity = getRepoActivity(repo)

      return {
        slug: repo.name,
        title: toProjectTitle(repo.name),
        strapline: toProjectStrapline(repo),
        repoHref: repo.html_url,
        liveHref: sanitizeUrl(repo.homepage),
        index: String(index + 1).padStart(2, '0'),
        status: getProjectStatus(repoActivity?.iso, nowMs),
        repoActivity,
        latestRelease,
        dailyCommits,
      } satisfies Project
    }),
  )

  return projects
}

// When loading throws, Next.js keeps the list it saved before.
const getCachedOrganizationProjects = unstable_cache(
  () => loadOrganizationProjects('cached'),
  ['github-organization-projects-v3', GITHUB_ORGANIZATION],
  {
    revalidate: REPO_ACTIVITY_REVALIDATE_SECONDS,
    tags: [GITHUB_PROJECTS_CACHE_TAG],
  },
)

// Using this in a page makes Next.js build that page again after a minute instead of an hour.
const retrySoon = unstable_cache(async () => true, ['github-organization-projects-retry'], {
  revalidate: FAILED_LOAD_RETRY_SECONDS,
})

/** Null when GitHub does not answer and no earlier list is saved. */
export async function getOrganizationProjects(): Promise<Project[] | null> {
  try {
    return await getCachedOrganizationProjects()
  } catch (error) {
    console.error('Unable to load the projects', error)
    await retrySoon()

    return null
  }
}

/** Throws when GitHub does not answer. The saved list stays as it is then. */
export async function refreshOrganizationProjects(): Promise<Project[]> {
  const projects = await loadOrganizationProjects('fresh')

  // 'max' marks the saved list as old but keeps it in case the next load fails.
  revalidateTag(GITHUB_PROJECTS_CACHE_TAG, 'max')

  return projects
}
