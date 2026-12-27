'use client'

import { useEffect, useState } from 'react'

export function MiniGamesFrame() {
  const [visit, setVisit] = useState(0)

  // Opening another match link in the same tab only changes the part after the #.
  useEffect(() => {
    const restart = () => setVisit((current) => current + 1)

    window.addEventListener('hashchange', restart)

    return () => window.removeEventListener('hashchange', restart)
  }, [])

  return (
    <iframe
      key={visit}
      className="mini-games__frame"
      src="/games/arcade.html"
      title="Puddle Kings"
      allowFullScreen
    />
  )
}
