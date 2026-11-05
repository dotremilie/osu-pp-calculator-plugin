export interface PpFormatter {
  format(value: number): string
  formatFull(value: number): string
}

const SCIENTIFIC_THRESHOLD = 1_000_000
const scientificFormatter = new Intl.NumberFormat(undefined, {
  notation: 'scientific',
  maximumFractionDigits: 2,
})

export function createPpFormatter(fractionDigits: number): PpFormatter {
  const standardFormatter = new Intl.NumberFormat(undefined, {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  })

  return {
    format: value => Number.isFinite(value) && Math.abs(value) >= SCIENTIFIC_THRESHOLD
      ? scientificFormatter.format(value) : standardFormatter.format(value),
    formatFull: value => standardFormatter.format(value),
  }
}
