import { ArrowUpRight, GitBranch } from 'lucide-react'
import { releasedProjects } from '@/lib/portfolio-content'

export function ReleasedProjects() {
  return (
    <section className="released-list" aria-labelledby="released-title">
      <h2 className="project-group__eyebrow" id="released-title">
        Released
      </h2>
      {releasedProjects.map((project, index) => (
        <article className="mono-row mono-row--released" key={project.title}>
          <p className="mono-row__index">{String(index + 1).padStart(2, '0')}</p>
          <div className="mono-row__body">
            <h3>{project.title}</h3>
            <p className="mono-row__strap">{project.strapline}</p>
          </div>
          <div className="mono-row__actions">
            {project.links.map((link) => (
              <a
                key={link.href}
                href={link.href}
                target="_blank"
                rel="noreferrer"
                className="mono-row__action mono-row__action--site"
                aria-label={`${project.title}: ${link.label}`}
              >
                <span>{link.label}</span>
                <ArrowUpRight aria-hidden="true" size={12} strokeWidth={2} />
              </a>
            ))}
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
