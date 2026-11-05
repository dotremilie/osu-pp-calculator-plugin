export interface ScoreState {
  n300?: number
  n100?: number
  n50?: number
  misses?: number
  maxCombo?: number
  osuLargeTickHits?: number
  sliderEndHits?: number
  legacyTotalScore?: number
}

export type Grade = 'SS' | 'S' | 'A' | 'B' | 'C' | 'D'

const count = (value: number | undefined): number => value ?? 0

export function calculateAccuracy(lazer: boolean, state: ScoreState, perfect: ScoreState): number {
  const n300 = count(state.n300)
  const n100 = count(state.n100)
  const n50 = count(state.n50)
  const misses = count(state.misses)
  let earned = 300 * n300 + 100 * n100 + 50 * n50
  let possible = 300 * (n300 + n100 + n50 + misses)

  if (lazer) {
    earned += 30 * count(state.osuLargeTickHits) + 150 * count(state.sliderEndHits)
    possible += 30 * count(perfect.osuLargeTickHits) + 150 * count(perfect.sliderEndHits)
  }

  return possible > 0 ? Math.min(1, Math.max(0, earned / possible)) : 1
}

export function calculateGrade(lazer: boolean, accuracy: number, state: ScoreState): Grade {
  const misses = count(state.misses)

  if (lazer) {
    if (accuracy >= 1 - 1e-10) return 'SS'
    if (accuracy >= 0.95 && misses === 0) return 'S'
    if (accuracy >= 0.9) return 'A'
    if (accuracy >= 0.8) return 'B'
    if (accuracy >= 0.7) return 'C'
    return 'D'
  }

  if (accuracy >= 1 - 1e-10) return 'SS'
  const total = count(state.n300) + count(state.n100) + count(state.n50) + misses
  const greatRatio = total > 0 ? count(state.n300) / total : 0
  const fewFifties = count(state.n50) <= total * 0.01

  if (greatRatio > 0.9 && fewFifties && misses === 0) return 'S'
  if ((greatRatio > 0.8 && misses === 0) || greatRatio > 0.9) return 'A'
  if ((greatRatio > 0.7 && misses === 0) || greatRatio > 0.8) return 'B'
  if (greatRatio > 0.6) return 'C'
  return 'D'
}
