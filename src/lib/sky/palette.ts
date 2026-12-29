import type { Theme } from '@/lib/theme'

/** Colours of the sky behind the stars. Stars, constellations and moonlight look the same in both themes. */
export type SkyPalette = {
  top: string
  middle: string
  bottom: string
  haze: string
  label: string
  labelShadow: string
  guideMajor: string
  guideMinor: string
  moonShade: string
  portraitFrom: string
  portraitTo: string
  portraitLabel: string
  portraitTitle: string
}

export const skyPalettes: Record<Theme, SkyPalette> = {
  black: {
    top: '#0d0d0d',
    middle: '#161616',
    bottom: '#262626',
    haze: 'rgba(190, 190, 190, 0.1)',
    label: 'rgba(242, 242, 242, 0.78)',
    labelShadow: 'rgba(20, 20, 20, 0.55)',
    guideMajor: 'rgba(190, 190, 190, 0.2)',
    guideMinor: 'rgba(190, 190, 190, 0.12)',
    moonShade: '#3a3a3a',
    portraitFrom: '#141414',
    portraitTo: '#1a1a1a',
    portraitLabel: '#f2f2f2',
    portraitTitle: '#f2f2f2',
  },
  blue: {
    top: '#081121',
    middle: '#101d38',
    bottom: '#1a2c48',
    haze: 'rgba(149, 171, 255, 0.16)',
    label: 'rgba(238, 244, 255, 0.78)',
    labelShadow: 'rgba(8, 17, 34, 0.55)',
    guideMajor: 'rgba(133, 163, 228, 0.2)',
    guideMinor: 'rgba(118, 150, 220, 0.12)',
    moonShade: '#2c374e',
    portraitFrom: '#091425',
    portraitTo: '#142544',
    portraitLabel: '#E8F0FF',
    portraitTitle: '#F7FAFF',
  },
}
