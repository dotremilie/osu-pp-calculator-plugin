const SPACE = /[\s\u00a0\u202f]/g

export function normalizePastedNumber(text: string, allowsDecimal: boolean): string | null {
  const trimmed = text.trim()
  const compact = trimmed.replace(SPACE, '')
  if (/^\d+$/.test(compact)) return compact

  if (!allowsDecimal) {
    return /^\d{1,3}(?:[ ,.\u00a0\u202f]\d{3})+$/.test(trimmed)
      ? compact.replace(/[,.]/g, '') : null
  }

  const decimal = /^\d+(?:[.,]\d+)?$/.test(compact)
    ? compact.replace(',', '.')
    : null
  if (decimal) return decimal

  const grouped = /^\d{1,3}(?:[ ,.\u00a0\u202f]\d{3})+(?:[.,]\d+)?$/.exec(trimmed)
  if (!grouped) return null
  const lastSeparator = Math.max(compact.lastIndexOf(','), compact.lastIndexOf('.'))
  const decimalLength = compact.length - lastSeparator - 1
  const hasDecimal = lastSeparator !== -1 && decimalLength !== 3
  return hasDecimal
    ? `${compact.slice(0, lastSeparator).replace(/[,.]/g, '')}.${compact.slice(lastSeparator + 1)}`
    : compact.replace(/[,.]/g, '')
}
