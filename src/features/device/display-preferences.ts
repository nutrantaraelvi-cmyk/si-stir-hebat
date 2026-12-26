import { useLayoutEffect, useMemo } from 'react'
import { usePreference, writePreference } from '../../lib/device-preference.ts'

// Milik perangkat, bukan akun: berlaku juga di halaman masuk dan untuk semua pemakai perangkat ini.
const KEY = 'si-stir:tampilan'

export const TEXT_SIZES = { normal: 'Normal', besar: 'Besar', 'sangat-besar': 'Sangat besar' } as const
export type TextSize = keyof typeof TEXT_SIZES
export type DisplayPreferences = { textSize: TextSize; lessMotion: boolean }

export function parseDisplayPreferences(raw: string | null): DisplayPreferences {
  let value: Record<string, unknown> | null = null
  try { value = JSON.parse(raw ?? 'null') } catch { /* isi rusak: pakai bawaan */ }
  const size = value?.textSize
  return {
    textSize: typeof size === 'string' && Object.hasOwn(TEXT_SIZES, size) ? size as TextSize : 'normal',
    lessMotion: value?.lessMotion === true,
  }
}

export function useDisplayPreferences() {
  const raw = usePreference(KEY)
  const preferences = useMemo(() => parseDisplayPreferences(raw), [raw])
  const change = (next: Partial<DisplayPreferences>) => writePreference(KEY, JSON.stringify({ ...preferences, ...next }))
  return [preferences, change] as const
}

/** Memasang pilihan di <html>. Aturan tampilannya ada di Device.css. */
export function useApplyDisplayPreferences() {
  const [{ textSize, lessMotion }] = useDisplayPreferences()
  useLayoutEffect(() => {
    const { dataset } = document.documentElement
    if (textSize === 'normal') delete dataset.teks
    else dataset.teks = textSize
    if (lessMotion) dataset.gerak = 'kurang'
    else delete dataset.gerak
  }, [textSize, lessMotion])
}
