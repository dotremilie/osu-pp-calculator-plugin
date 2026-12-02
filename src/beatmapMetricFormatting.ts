import type { BeatmapDetails } from './beatmap'

export const bpmFormatter = new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 })
export const countFormatter = new Intl.NumberFormat()

export function formatLength(seconds: number | null): string {
  if (seconds === null) return '—'
  const minutes = Math.floor(seconds / 60)
  const remainder = String(seconds % 60).padStart(2, '0')
  if (minutes < 60) return `${minutes}:${remainder}`
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}:${remainder}`
}

export function formatBpm(bpm: BeatmapDetails['bpm']): string {
  if (!bpm) return '—'
  const minimum = bpmFormatter.format(bpm.minimum)
  const maximum = bpmFormatter.format(bpm.maximum)
  return minimum === maximum ? minimum : `${minimum}-${maximum} (mostly ${bpmFormatter.format(bpm.mostly)})`
}
