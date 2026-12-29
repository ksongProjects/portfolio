'use client'

import { setTheme, themes, useTheme } from '@/lib/theme'

export function ThemeSwitch() {
  const theme = useTheme()

  return (
    <div className="theme-switch" role="group" aria-label="Theme">
      {themes.map(({ value, label }) => (
        <button
          key={value}
          type="button"
          className="theme-switch__button"
          data-value={value}
          aria-label={label}
          aria-pressed={theme === value}
          title={label}
          onClick={() => {
            setTheme(value)
          }}
        >
          <span className="theme-switch__swatch" aria-hidden="true" />
        </button>
      ))}
    </div>
  )
}
