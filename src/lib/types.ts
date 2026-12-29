export type SocialLink = {
  label: string
  href: string
  handle: string
}

export type Profile = {
  name: string
  role: string
  intro: string
}

export type ReleasedProject = {
  title: string
  strapline: string
  /** For a project that is not out yet, but already has something to try. */
  isComingSoon?: boolean
  links: Array<{ label: string; href: string }>
  repoHref?: string
  /** Its GitHub repositories, so the list from GitHub does not show it again. */
  repos: string[]
}

export type ProjectStatus = 'in-development' | 'live-production' | 'inactive'

export type RepoActivity = {
  label: 'Last active' | 'Last updated'
  iso: string
}

export type RepoRelease = {
  tag: string
  name?: string
  href?: string
  iso?: string
}

export type Project = {
  slug: string
  title: string
  strapline: string
  isPrivate?: boolean
  repoHref?: string
  liveHref?: string
  index: string
  status: ProjectStatus
  repoActivity?: RepoActivity | null
  latestRelease?: RepoRelease | null
  weeklyCommits: number[]
}

export type GitHubPortfolioData = {
  projects: Project[]
  overallDailyContributions: number[]
  overallActivityEndIso: string
}

export type SkyCatalogStar = {
  hipId: number
  name?: string | null
  ra: number
  dec: number
  magnitude: number
  color?: string | null
  summary?: string | null
  imageUrl?: string | null
}

export type ZodiacSign = {
  key: string
  name: string
  symbol: string
  group?: 'zodiac' | 'popular'
  dates: string
  railSubtitle?: string
  metaLabel?: string
  metaValue?: string
  centerRa: number
  centerDec: number
  accent: string
  note: string
  brightest: string
  brightestStarSummary?: string | null
  brightestStarImageUrl?: string | null
  brightestStarSubtitle?: string | null
  brightestStarImageLicenseName?: string | null
  brightestStarImageLicenseUrl?: string | null
  brightestStarImageAttribution?: string | null
  brightestStarImageSourceUrl?: string | null
  stars: SkyCatalogStar[]
  edges: Array<[number, number]>
}

export type ReferenceStar = {
  name: string
  ra: number
  dec: number
  color: string
  priority: number
  constellation: string
  fact: string
  imageUrl?: string | null
  imageLicenseName?: string | null
  imageLicenseUrl?: string | null
  imageAttribution?: string | null
  imageSourceUrl?: string | null
  zodiacSignKey?: string
}

export type SkyDataset = {
  zodiacSigns: ZodiacSign[]
  zodiacSignsByYear: ZodiacSign[]
  popularConstellations: ZodiacSign[]
  allConstellations: ZodiacSign[]
  fieldStars: SkyCatalogStar[]
  referenceStars: ReferenceStar[]
}

export type AppLocation = {
  label: string
  latitude: number
  longitude: number
  timezone: string
}

export type ConstellationPosition = {
  azimuth: number
  altitude: number
}

export type SkyFocus =
  | {
      kind: 'sign'
      signKey: string
    }
  | {
      kind: 'star'
      starName: string
    }
