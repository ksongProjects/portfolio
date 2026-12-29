import type { Metadata } from 'next'
import { Analytics } from '@vercel/analytics/next'
import { SpeedInsights } from '@vercel/speed-insights/next'
import { anonymousPro, courierPrime } from '@/lib/fonts'
import { themeScript } from '@/lib/theme-script'
import './globals.css'

export const metadata: Metadata = {
  title: {
    default: 'ksongProjects',
    template: '%s | ksongProjects',
  },
  description:
    'Modular Next.js portfolio and demo lab with route-based feature apps and service seams.',
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html
      lang="en"
      className={`${anonymousPro.variable} ${courierPrime.variable} ${anonymousPro.className}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <Analytics />
      <SpeedInsights />
      <body>{children}</body>
    </html>
  )
}
