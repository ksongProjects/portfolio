'use client'

import { ArrowUpRight, GitBranch, Globe, RefreshCw, Tag } from 'lucide-react'
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type Ref,
} from 'react'
import type { Project, ProjectStatus } from '@/lib/types'

const DEFAULT_PROJECTS_PER_PAGE = 4
const MIN_PROJECTS_PER_PAGE = 1
const VIEWPORT_BOTTOM_MARGIN_RATIO = 0.15
const ACTIVITY_WEEKS = 13
const ACTIVITY_DAYS_PER_WEEK = 7
const ACTIVITY_TOTAL_DAYS = ACTIVITY_WEEKS * ACTIVITY_DAYS_PER_WEEK

const STATUS_LABELS: Record<ProjectStatus, string> = {
  'in-development': 'In Development',
  'live-production': 'Live Production',
  inactive: 'Inactive',
}

type PortfolioProjectListProps = {
  /** Null when they could not be loaded. */
  projects: Project[] | null
}

type ProjectRefreshState = 'idle' | 'refreshing' | 'success' | 'error'

type ProjectRefreshResponse = {
  projects: Project[]
  refreshedAt: string
}

function formatLiveLabel(url: string) {
  try {
    const parsed = new URL(url)
    const host = parsed.hostname.replace(/^www\./, '')
    const path = parsed.pathname.replace(/\/+$/, '')

    if (!path || path.length > 22) {
      return host
    }

    return `${host}${path}`
  } catch {
    return 'Website'
  }
}

function getActivityLevel(count: number, maxCount: number) {
  if (count <= 0) {
    return 0
  }

  const ratio = count / Math.max(4, maxCount)

  if (ratio <= 0.25) {
    return 1
  }

  if (ratio <= 0.5) {
    return 2
  }

  if (ratio <= 0.78) {
    return 3
  }

  return 4
}

function normalizeDailyCommits(dailyCommits?: number[]) {
  if (!Array.isArray(dailyCommits) || dailyCommits.length === 0) {
    return Array.from({ length: ACTIVITY_TOTAL_DAYS }, () => 0)
  }

  if (dailyCommits.length >= ACTIVITY_TOTAL_DAYS) {
    return dailyCommits.slice(-ACTIVITY_TOTAL_DAYS)
  }

  return [
    ...Array.from({ length: ACTIVITY_TOTAL_DAYS - dailyCommits.length }, () => 0),
    ...dailyCommits,
  ]
}

function toPixels(value: string) {
  const parsedValue = Number.parseFloat(value)

  return Number.isFinite(parsedValue) ? parsedValue : 0
}

function getListRowGap(element: HTMLElement) {
  const styles = window.getComputedStyle(element)
  const rowGap = styles.rowGap === 'normal' ? styles.gap : styles.rowGap

  return toPixels(rowGap)
}

function getMeasuredHeight(element: HTMLElement | null) {
  return element?.getBoundingClientRect().height ?? 0
}

function calculateProjectsPerPage({
  headerElement,
  listElement,
  pagerElement,
  projectCount,
  rowElements,
}: {
  headerElement: HTMLElement | null
  listElement: HTMLElement | null
  pagerElement: HTMLElement | null
  projectCount: number
  rowElements: HTMLElement[]
}) {
  if (!listElement || projectCount <= 0) {
    return DEFAULT_PROJECTS_PER_PAGE
  }

  const rowHeights = rowElements
    .map((rowElement) => rowElement.getBoundingClientRect().height)
    .filter((height) => height > 0)

  if (!rowHeights.length) {
    return Math.min(DEFAULT_PROJECTS_PER_PAGE, projectCount)
  }

  const rowHeight = Math.max(...rowHeights)
  const rowGap = getListRowGap(listElement)
  const headerHeight = getMeasuredHeight(headerElement)
  const pagerHeight = getMeasuredHeight(pagerElement)
  const viewportBottomLimit = window.innerHeight * (1 - VIEWPORT_BOTTOM_MARGIN_RATIO)
  const availableHeight = viewportBottomLimit - listElement.getBoundingClientRect().top
  const rowStep = rowHeight + rowGap

  if (availableHeight <= headerHeight || rowStep <= 0) {
    return MIN_PROJECTS_PER_PAGE
  }

  const rowsWithoutPager = Math.floor((availableHeight - headerHeight) / rowStep)

  if (projectCount <= rowsWithoutPager) {
    return Math.max(MIN_PROJECTS_PER_PAGE, projectCount)
  }

  const rowsWithPager = Math.floor(
    (availableHeight - headerHeight - pagerHeight - rowGap) / rowStep,
  )

  return Math.max(MIN_PROJECTS_PER_PAGE, Math.min(projectCount, rowsWithPager))
}

function getListMessage({
  hasProjects,
  isLoaded,
  refreshState,
}: {
  hasProjects: boolean
  isLoaded: boolean
  refreshState: ProjectRefreshState
}) {
  if (refreshState === 'refreshing') {
    return hasProjects ? null : 'Loading projects'
  }

  if (refreshState === 'error') {
    return hasProjects
      ? 'GitHub did not answer, so this list may be out of date.'
      : 'GitHub did not answer. Try again in a few minutes.'
  }

  if (!isLoaded) {
    return 'The projects could not be loaded. Press refresh to try again.'
  }

  return hasProjects ? null : 'No public projects yet.'
}

export function PortfolioProjectList({ projects }: PortfolioProjectListProps) {
  const [currentProjects, setCurrentProjects] = useState(projects ?? [])
  const [isLoaded, setIsLoaded] = useState(projects !== null)
  const [page, setPage] = useState(1)
  const [projectsPerPage, setProjectsPerPage] = useState(DEFAULT_PROJECTS_PER_PAGE)
  const [refreshState, setRefreshState] = useState<ProjectRefreshState>('idle')
  const listRef = useRef<HTMLDivElement>(null)
  const measureHeaderRef = useRef<HTMLDivElement>(null)
  const measurePagerRef = useRef<HTMLDivElement>(null)
  const measureRowRefs = useRef(new Map<string, HTMLElement>())

  useEffect(() => {
    setCurrentProjects(projects ?? [])
    setIsLoaded(projects !== null)
    setPage(1)
  }, [projects])

  useEffect(() => {
    if (refreshState !== 'success') {
      return
    }

    const timeoutId = window.setTimeout(() => {
      setRefreshState('idle')
    }, 2200)

    return () => {
      window.clearTimeout(timeoutId)
    }
  }, [refreshState])

  const refreshProjects = useCallback(async () => {
    setRefreshState('refreshing')

    try {
      const response = await fetch('/api/github/projects', {
        method: 'POST',
        cache: 'no-store',
        headers: {
          Accept: 'application/json',
        },
      })

      if (!response.ok) {
        throw new Error('Unable to refresh projects')
      }

      const data = (await response.json()) as ProjectRefreshResponse

      if (!Array.isArray(data.projects)) {
        throw new Error('Refresh response did not include projects')
      }

      setCurrentProjects(data.projects)
      setIsLoaded(true)
      setPage(1)
      setRefreshState('success')
    } catch {
      setRefreshState('error')
    }
  }, [])

  const setMeasureRowRef = useCallback((projectSlug: string, element: HTMLElement | null) => {
    if (element) {
      measureRowRefs.current.set(projectSlug, element)
      return
    }

    measureRowRefs.current.delete(projectSlug)
  }, [])

  const measureProjectsPerPage = useCallback(() => {
    const nextProjectsPerPage = calculateProjectsPerPage({
      headerElement: measureHeaderRef.current,
      listElement: listRef.current,
      pagerElement: measurePagerRef.current,
      projectCount: currentProjects.length,
      rowElements: Array.from(measureRowRefs.current.values()),
    })

    setProjectsPerPage((currentProjectsPerPage) =>
      currentProjectsPerPage === nextProjectsPerPage
        ? currentProjectsPerPage
        : nextProjectsPerPage,
    )
  }, [currentProjects.length])

  useLayoutEffect(() => {
    if (!currentProjects.length) {
      return
    }

    let animationFrameId = 0
    const scheduleMeasurement = () => {
      window.cancelAnimationFrame(animationFrameId)
      animationFrameId = window.requestAnimationFrame(measureProjectsPerPage)
    }
    const resizeObserver =
      typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(scheduleMeasurement)
    const observedElements = [
      listRef.current,
      measureHeaderRef.current,
      measurePagerRef.current,
      ...measureRowRefs.current.values(),
    ].filter((element): element is HTMLElement => element !== null)

    scheduleMeasurement()
    observedElements.forEach((element) => {
      resizeObserver?.observe(element)
    })
    window.addEventListener('resize', scheduleMeasurement)

    return () => {
      window.cancelAnimationFrame(animationFrameId)
      resizeObserver?.disconnect()
      window.removeEventListener('resize', scheduleMeasurement)
    }
  }, [measureProjectsPerPage, currentProjects])

  const pageCount = Math.max(1, Math.ceil(currentProjects.length / projectsPerPage))
  const currentPage = Math.min(page, pageCount)
  const visibleProjects = currentProjects.slice(
    (currentPage - 1) * projectsPerPage,
    currentPage * projectsPerPage,
  )

  const message = getListMessage({
    hasProjects: currentProjects.length > 0,
    isLoaded,
    refreshState,
  })

  return (
    <div className="monograph-list" ref={listRef}>
      <ProjectsHeader onRefresh={refreshProjects} refreshState={refreshState} />
      <p className="project-group__copy" role="status" hidden={!message}>
        {message}
      </p>
      {currentProjects.length > 0 ? (
        <>
          {visibleProjects.map((project) => (
            <ProjectRow key={project.slug} project={project} />
          ))}
          {pageCount > 1 ? (
            <PortfolioPager
              currentPage={currentPage}
              pageCount={pageCount}
              onNext={() => {
                setPage(Math.min(pageCount, currentPage + 1))
              }}
              onPrevious={() => {
                setPage(Math.max(1, currentPage - 1))
              }}
            />
          ) : null}
          <div className="monograph-list__measure" aria-hidden="true">
            <ProjectsHeader
              headerRef={measureHeaderRef}
              isMeasurement
              refreshState="idle"
            />
            {currentProjects.map((project) => (
              <ProjectRow
                key={project.slug}
                project={project}
                rowRef={(element) => {
                  setMeasureRowRef(project.slug, element)
                }}
                isMeasurement
              />
            ))}
            {currentProjects.length > 1 ? (
              <PortfolioPager
                currentPage={1}
                pageCount={2}
                isMeasurement
                pagerRef={measurePagerRef}
              />
            ) : null}
          </div>
        </>
      ) : null}
    </div>
  )
}

function ProjectsHeader({
  headerRef,
  isMeasurement = false,
  onRefresh,
  refreshState,
}: {
  headerRef?: Ref<HTMLDivElement>
  isMeasurement?: boolean
  onRefresh?: () => void
  refreshState: ProjectRefreshState
}) {
  const isRefreshing = refreshState === 'refreshing'
  const refreshLabel =
    refreshState === 'error'
      ? 'Refresh public GitHub repositories. Previous refresh failed.'
      : isRefreshing
        ? 'Refreshing public GitHub repositories'
        : refreshState === 'success'
          ? 'Public GitHub repositories refreshed'
          : 'Refresh public GitHub repositories'

  return (
    <div className="project-group__header" ref={headerRef}>
      <p className="project-group__eyebrow">Projects</p>
      <button
        type="button"
        className="project-group__refresh-button"
        data-state={refreshState}
        onClick={onRefresh}
        disabled={isRefreshing || isMeasurement}
        aria-busy={isRefreshing}
        aria-label={refreshLabel}
        title={refreshLabel}
        tabIndex={isMeasurement ? -1 : undefined}
      >
        <RefreshCw
          aria-hidden="true"
          className={
            isRefreshing
              ? 'project-group__refresh-icon project-group__refresh-icon--spinning'
              : 'project-group__refresh-icon'
          }
          size={15}
          strokeWidth={1.8}
        />
      </button>
    </div>
  )
}

function PortfolioPager({
  currentPage,
  isMeasurement = false,
  onNext,
  onPrevious,
  pageCount,
  pagerRef,
}: {
  currentPage: number
  isMeasurement?: boolean
  onNext?: () => void
  onPrevious?: () => void
  pageCount: number
  pagerRef?: Ref<HTMLDivElement>
}) {
  return (
    <div className="portfolio-pager" aria-label="Project pagination" ref={pagerRef}>
      <button
        type="button"
        className="portfolio-pager__button"
        onClick={onPrevious}
        disabled={currentPage === 1}
        tabIndex={isMeasurement ? -1 : undefined}
      >
        Prev
      </button>
      <p className="portfolio-pager__status">
        <span>Page</span>
        <strong>
          {String(currentPage).padStart(2, '0')} / {String(pageCount).padStart(2, '0')}
        </strong>
      </p>
      <button
        type="button"
        className="portfolio-pager__button"
        onClick={onNext}
        disabled={currentPage === pageCount}
        tabIndex={isMeasurement ? -1 : undefined}
      >
        Next
      </button>
    </div>
  )
}

function ProjectActivityMap({
  dailyCommits,
  status,
}: {
  dailyCommits: number[]
  status: ProjectStatus
}) {
  const counts = normalizeDailyCommits(dailyCommits)
  const maxCount = Math.max(0, ...counts)

  return (
    <div className={`mono-row__activity-map mono-row__activity-map--${status}`} aria-hidden="true">
      <div className="activity-grid">
        {Array.from({ length: ACTIVITY_WEEKS }, (_, weekIndex) => (
          <div className="activity-grid__col" key={weekIndex}>
            {Array.from({ length: ACTIVITY_DAYS_PER_WEEK }, (_, dayIndex) => {
              const count = counts[weekIndex * ACTIVITY_DAYS_PER_WEEK + dayIndex] ?? 0
              const level = getActivityLevel(count, maxCount)

              return (
                <span
                  key={dayIndex}
                  className={`activity-grid__cell activity-grid__cell--${level}`}
                />
              )
            })}
          </div>
        ))}
      </div>
    </div>
  )
}

function ProjectRow({
  isMeasurement = false,
  project,
  rowRef,
}: {
  isMeasurement?: boolean
  project: Project
  rowRef?: Ref<HTMLElement>
}) {
  const status: ProjectStatus = project.status ?? 'inactive'
  const latestRelease = project.latestRelease
  const liveLabel = project.liveHref ? formatLiveLabel(project.liveHref) : null

  return (
    <article className={`mono-row mono-row--${status}`} ref={rowRef}>
      <div className="mono-row__index-col">
        <p className="mono-row__index">{project.index}</p>
        <span className={`mono-row__pip mono-row__pip--${status}`} aria-hidden="true" />
      </div>

      <div className="mono-row__body">
        <div className="mono-row__heading">
          <h3>{project.title}</h3>
          <span className={`mono-row__status mono-row__status--${status}`}>
            {STATUS_LABELS[status]}
          </span>
        </div>

        <p className="mono-row__strap">{project.strapline}</p>

        {project.liveHref || latestRelease || project.repoHref ? (
          <div className="mono-row__actions">
            {project.liveHref && liveLabel ? (
              <a
                href={project.liveHref}
                target="_blank"
                rel="noreferrer"
                className="mono-row__action mono-row__action--site"
                aria-label={`${project.title} website (${liveLabel})`}
                tabIndex={isMeasurement ? -1 : undefined}
              >
                <Globe aria-hidden="true" size={12} strokeWidth={1.8} />
                <span>{liveLabel}</span>
                <ArrowUpRight aria-hidden="true" size={12} strokeWidth={2} />
              </a>
            ) : null}

            {latestRelease ? (
              <a
                href={latestRelease.href}
                target="_blank"
                rel="noreferrer"
                className="mono-row__action mono-row__action--release"
                aria-label={`${project.title} release ${latestRelease.tag}`}
                title={latestRelease.name ?? latestRelease.tag}
                tabIndex={isMeasurement ? -1 : undefined}
              >
                <Tag aria-hidden="true" size={11} strokeWidth={2} />
                <span>{latestRelease.tag}</span>
                <ArrowUpRight aria-hidden="true" size={12} strokeWidth={2} />
              </a>
            ) : null}

            {project.repoHref ? (
              <a
                href={project.repoHref}
                target="_blank"
                rel="noreferrer"
                className="mono-row__icon-link"
                aria-label={`${project.title} GitHub repository`}
                title={`${project.title} GitHub repository`}
                tabIndex={isMeasurement ? -1 : undefined}
              >
                <GitBranch aria-hidden="true" size={14} strokeWidth={1.8} />
              </a>
            ) : null}
          </div>
        ) : null}
      </div>

      <ProjectActivityMap dailyCommits={project.dailyCommits} status={status} />
    </article>
  )
}
