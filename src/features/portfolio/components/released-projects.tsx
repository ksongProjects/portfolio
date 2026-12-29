import Link from 'next/link'
import { ArrowUpRight, GitBranch } from 'lucide-react'
import { releasedProjects } from '@/lib/portfolio-content'

export function ReleasedProjects() {
  return (
    <section className="released-list" aria-labelledby="releases-title">
      <h2 className="project-group__eyebrow" id="releases-title">
        Releases
      </h2>
      {releasedProjects.map((project, index) => (
        <article className="mono-row mono-row--released" key={project.title}>
          <p className="mono-row__index">{String(index + 1).padStart(2, '0')}</p>
          <div className="mono-row__body">
            <div className="mono-row__heading">
              <h3>{project.title}</h3>
              {project.isComingSoon ? <span className="mono-row__status">Coming soon</span> : null}
            </div>
            <p className="mono-row__strap">{project.strapline}</p>
          </div>
          <div className="mono-row__actions">
            {project.links.map((link) => {
              const isOnThisSite = link.href.startsWith('/')

              return (
                <Link
                  key={link.href}
                  href={link.href}
                  target={isOnThisSite ? undefined : '_blank'}
                  rel={isOnThisSite ? undefined : 'noreferrer'}
                  className="mono-row__action mono-row__action--site"
                  aria-label={`${project.title}: ${link.label}`}
                >
                  <span>{link.label}</span>
                  {isOnThisSite ? null : (
                    <ArrowUpRight aria-hidden="true" size={12} strokeWidth={2} />
                  )}
                </Link>
              )
            })}
            {project.repoHref ? (
              <a
                href={project.repoHref}
                target="_blank"
                rel="noreferrer"
                className="mono-row__icon-link"
                aria-label={`${project.title} GitHub repository`}
                title={`${project.title} GitHub repository`}
              >
                <GitBranch aria-hidden="true" size={14} strokeWidth={1.8} />
              </a>
            ) : null}
          </div>
        </article>
      ))}
    </section>
  )
}
