import type { NextConfig } from 'next'

// Puddle Kings has a website of its own now. Old links and installed versions of the phone app still come here.
const PUDDLE_KINGS = 'https://puddlekings.ksongprojects.com'

const nextConfig: NextConfig = {
  reactStrictMode: true,
  reactCompiler: true,
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'upload.wikimedia.org',
        pathname: '/**',
      },
    ],
  },
  turbopack: {
    root: process.cwd(),
  },
  // Not permanent, because browsers remember those for good. The part after a # comes along by itself.
  redirects: async () => [
    { source: '/mini-games', destination: `${PUDDLE_KINGS}/`, permanent: false },
    { source: '/games/arcade.html', destination: `${PUDDLE_KINGS}/`, permanent: false },
    // The picture of invitations that somebody has already shared.
    { source: '/games/:path*', destination: `${PUDDLE_KINGS}/games/:path*`, permanent: false },
    { source: '/play/:code', destination: `${PUDDLE_KINGS}/play/:code`, permanent: false },
    { source: '/puddle-kings/:path*', destination: `${PUDDLE_KINGS}/puddle-kings/:path*`, permanent: false },
  ],
}

export default nextConfig
