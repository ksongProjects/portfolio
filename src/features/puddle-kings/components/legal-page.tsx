import Image from 'next/image'
import Link from 'next/link'
import { Fragment, type ReactNode } from 'react'
import { socialLinks } from '@/lib/portfolio-content'
import styles from './legal-page.module.css'

/** Change it with every change of these pages. */
const CHANGED = '30 December 2026'

const PAGES = {
  terms: { title: 'Terms of use', href: '/puddle-kings/terms' },
  privacy: { title: 'Privacy policy', href: '/puddle-kings/privacy' },
  delete: { title: 'Delete your account', href: '/puddle-kings/delete-account' },
}

/** Where people reach us, on both pages. */
export function Contact() {
  return socialLinks.map(({ label, href, handle }, index) => (
    <Fragment key={label}>
      {index ? ' or ' : ''}
      <a href={href}>{handle}</a>
    </Fragment>
  ))
}

export function Part({ id, title, children }: { id?: string; title: string; children: ReactNode }) {
  return (
    <section>
      <h2 id={id}>{title}</h2>
      {children}
    </section>
  )
}

/** The app opens these pages from its settings, and the stores link to them. */
export function LegalPage({ page, short, children }: { page: keyof typeof PAGES; short: ReactNode; children: ReactNode }) {
  const other = PAGES[page === 'privacy' ? 'terms' : 'privacy']

  return (
    <main className={styles.page}>
      <article className={styles.sheet}>
        <header>
          <Image className={styles.logo} src="/games/logo.png" alt="Puddle Kings" width={1401} height={342} priority />
          <h1>{PAGES[page].title}</h1>
          <p className={styles.date}>Last changed on {CHANGED}</p>
        </header>
        <div className={styles.short}>{short}</div>
        {children}
        <p className={styles.other}>
          See also the <Link href={other.href}>{other.title.toLowerCase()}</Link>.
        </p>
      </article>
    </main>
  )
}
