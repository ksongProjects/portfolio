'use client'

import Image from 'next/image'
import { useState, useSyncExternalStore } from 'react'
import { APP_ID, SCHEME, SOON, STORES, invitePath } from '../../../../public/games/app-links.js'
import styles from './play-invite.module.css'

type Phone = 'ios' | 'android' | ''

const never = () => () => {}

function phoneOf(): Phone {
  const { userAgent, maxTouchPoints } = navigator

  if (/android/i.test(userAgent)) return 'android'

  // An iPad calls itself a Mac, but no Mac has a touch screen.
  return /iphone|ipad|ipod/i.test(userAgent) || (/macintosh/i.test(userAgent) && maxTouchPoints > 1) ? 'ios' : ''
}

/** Messenger, Instagram and others open links in a small browser of their own, which may not start apps. */
const insideAnotherApp = () => /FBAN|FBAV|FB_IAB|Instagram|Line\/|; wv\)/.test(navigator.userAgent)

function openApp(phone: Phone, code: string, onMissing: () => void) {
  const place = invitePath(code).slice(1)

  if (phone === 'android') {
    // Android itself goes to the fallback when the app is not there.
    const fallback = STORES.android.url || `${location.origin}/${place}?app=missing`

    location.href = `intent://${place}#Intent;scheme=${SCHEME};package=${APP_ID};S.browser_fallback_url=${encodeURIComponent(fallback)};end`
    return
  }

  // An iPhone does not tell. If this page is still in front after a moment, there is no app.
  const timer = setTimeout(() => {
    if (document.hidden) return
    if (STORES.ios.url) location.href = STORES.ios.url
    else onMissing()
  }, 1800)

  document.addEventListener('visibilitychange', () => clearTimeout(timer), { once: true })
  location.href = `${SCHEME}://${place}`
}

/** An invitation to a room: opens the app there, or leads to the store. */
export function PlayInvite({ code }: { code: string }) {
  const phone = useSyncExternalStore(never, phoneOf, () => null)
  const inside = useSyncExternalStore(never, insideAnotherApp, () => false)
  const cameBack = useSyncExternalStore(never, () => new URLSearchParams(location.search).has('app'), () => false)
  const [gone, setGone] = useState(false)
  const missing = gone || cameBack
  const store = phone ? STORES[phone] : null

  return (
    <main className={styles.page}>
      <section className={styles.card}>
        <Image className={styles.picture} src="/games/invite.png" alt="" width={1200} height={630} priority />
        <h1>Come play Puddle Kings!</h1>
        <p>
          A friend waits for you in room <strong className={styles.code}>{code}</strong>
        </p>

        {phone && (
          <button type="button" className={styles.main} onClick={() => openApp(phone, code, () => setGone(true))}>
            Open the game
          </button>
        )}
        {phone === '' && <p>Puddle Kings is a phone game. Open this link on your Android phone or iPhone.</p>}

        {missing && store && (
          <p role="status" className={styles.note}>
            The app is not on this phone yet.{' '}
            {store.url ? <a href={store.url}>Get it from {store.name === 'App Store' ? 'the App Store' : store.name}</a> : `It comes to ${store.name === 'App Store' ? 'the App Store' : store.name} in 2027.`}
          </p>
        )}
        {phone && inside && !missing && <p className={styles.hint}>Nothing happens? Open the menu ⋯ or ⋮ at the top and choose to open this page in your browser.</p>}
        {phone && !missing && <p className={styles.hint}>You can also type the code {code} in the app, under “Enter code”.</p>}

        <div className={styles.stores}>
          {Object.values(STORES).map(({ name, url }) =>
            url ? (
              <a key={name} href={url}>{name}</a>
            ) : (
              <span key={name}><small>{SOON}</small> {name}</span>
            ),
          )}
        </div>
        {/* A new page load, because the demo is not part of this app. */}
        <a className={styles.demo} href="/mini-games">Try the demo in your browser</a>
      </section>
    </main>
  )
}
