import { Anonymous_Pro, Courier_Prime } from 'next/font/google'

export const anonymousPro = Anonymous_Pro({
  subsets: ['latin'],
  weight: ['400', '700'],
  display: 'swap',
  variable: '--font-mono',
})

// Close to the Courier New of the logo, which phones do not have.
export const courierPrime = Courier_Prime({
  subsets: ['latin'],
  weight: '700',
  display: 'swap',
  variable: '--font-display',
})

export const anonymousProFontFamily = anonymousPro.style.fontFamily
