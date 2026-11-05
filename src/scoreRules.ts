import type { ScoreState } from 'rosu-pp-js'

export type Grade = 'SS' | 'S' | 'A' | 'B' | 'C' | 'D'

const count = (value: number | undefined): number => value ?? 0

export function calculateAccuracy(mode: number, lazer: boolean, state: ScoreState, perfect: ScoreState): number {
  const n300 = count(state.n300)
  const n100 = count(state.n100)
  const n50 = count(state.n50)
  const misses = count(state.misses)
  let earned: number
  let possible: number

  switch (mode) {
    case 0: {
      earned = 300 * n300 + 100 * n100 + 50 * n50
      possible = 300 * (n300 + n100 + n50 + misses)

      if (lazer) {
        earned += 30 * count(state.osuLargeTickHits)
          + 10 * count(state.osuSmallTickHits)
          + 150 * count(state.sliderEndHits)
        possible += 30 * count(perfect.osuLargeTickHits)
          + 10 * count(perfect.osuSmallTickHits)
          + 150 * count(perfect.sliderEndHits)
      }
      break
    }
    case 1:
      earned = 2 * n300 + n100
      possible = 2 * (n300 + n100 + misses)
      break
    case 2:
      earned = n300 + n100 + n50
      possible = earned + misses + count(state.nKatu)
      break
    case 3: {
      const perfectWeight = lazer ? 305 : 300
      const nGeki = count(state.nGeki)
      const nKatu = count(state.nKatu)
      earned = perfectWeight * nGeki + 300 * n300 + 200 * nKatu + 100 * n100 + 50 * n50
      possible = perfectWeight * (nGeki + n300 + nKatu + n100 + n50 + misses)
      break
    }
    default:
      return 0
  }

  return possible > 0 ? Math.min(1, Math.max(0, earned / possible)) : 1
}

export function calculateGrade(mode: number, lazer: boolean, accuracy: number, state: ScoreState): Grade {
  const misses = count(state.misses)

  if (lazer) {
    if (mode === 3) {
      if (count(state.nKatu) + count(state.n100) + count(state.n50) + misses === 0) return 'SS'
    } else if (accuracy >= 1 - 1e-10) {
      return 'SS'
    }

    if (accuracy >= (mode === 2 ? 0.98 : 0.95) && (mode === 2 || mode === 3 || misses === 0)) return 'S'
    if (accuracy >= (mode === 2 ? 0.94 : 0.9)) return 'A'
    if (accuracy >= (mode === 2 ? 0.9 : 0.8)) return 'B'
    if (accuracy >= (mode === 2 ? 0.85 : 0.7)) return 'C'
    return 'D'
  }

  if (accuracy >= 1 - 1e-10) return 'SS'

  if (mode === 2 || mode === 3) {
    const cutoffs = mode === 2 ? [0.98, 0.94, 0.9, 0.85] : [0.95, 0.9, 0.8, 0.7]
    if (accuracy > cutoffs[0]) return 'S'
    if (accuracy > cutoffs[1]) return 'A'
    if (accuracy > cutoffs[2]) return 'B'
    if (accuracy > cutoffs[3]) return 'C'
    return 'D'
  }

  const total = count(state.n300) + count(state.n100) + count(state.n50) + misses
  const greatRatio = total > 0 ? count(state.n300) / total : 0
  const fewFifties = mode === 1 || count(state.n50) <= total * 0.01

  if (greatRatio > 0.9 && fewFifties && misses === 0) return 'S'
  if ((greatRatio > 0.8 && misses === 0) || greatRatio > 0.9) return 'A'
  if ((greatRatio > 0.7 && misses === 0) || greatRatio > 0.8) return 'B'
  if (greatRatio > 0.6) return 'C'
  return 'D'
}
