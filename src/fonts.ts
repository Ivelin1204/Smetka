import '@fontsource-variable/inter'
import '@fontsource-variable/onest'
import '@fontsource-variable/montserrat'
import '@fontsource-variable/geologica'
import { useEffect, useState } from 'react'

/** Typefaces the app can be set in. All have full Cyrillic. "manrope" is the original pairing. */
// bgForms: whether the font has Bulgarian letterforms at all (Inter and Onest only draw the standard ones).
export const FONTS = [
  { id: 'manrope', name: 'Manrope + Outfit', family: "'Manrope Variable'", bgForms: true },
  { id: 'inter', name: 'Inter', family: "'Inter Variable'", bgForms: false },
  { id: 'onest', name: 'Onest', family: "'Onest Variable'", bgForms: false },
  { id: 'montserrat', name: 'Montserrat', family: "'Montserrat Variable'", bgForms: true },
  { id: 'geologica', name: 'Geologica', family: "'Geologica Variable'", bgForms: true },
] as const

export type FontId = (typeof FONTS)[number]['id']
/** 'bg' = Bulgarian letterforms (д, т, в drawn the modern Bulgarian way); 'standard' = the common print forms. */
export type CyrillicStyle = 'bg' | 'standard'

function read<T extends string>(key: string, allowed: readonly string[], fallback: T): T {
  try {
    const v = localStorage.getItem(key)
    if (v && allowed.includes(v)) return v as T
  } catch {
    /* storage unavailable */
  }
  return fallback
}

function save(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
  } catch {
    /* ignore */
  }
}

/** Font and letterform choice, kept on <html> as data-font / data-cyr so CSS can switch everything at once. */
export function useTypography() {
  const [font, setFont] = useState<FontId>(() => read('smetka.font', FONTS.map((f) => f.id), 'manrope'))
  const [cyr, setCyr] = useState<CyrillicStyle>(() => read('smetka.cyr', ['bg', 'standard'], 'bg'))
  useEffect(() => {
    document.documentElement.dataset.font = font
    save('smetka.font', font)
  }, [font])
  useEffect(() => {
    document.documentElement.dataset.cyr = cyr
    save('smetka.cyr', cyr)
  }, [cyr])
  return { font, setFont, cyr, setCyr }
}
