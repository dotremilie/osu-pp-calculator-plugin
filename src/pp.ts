import init, * as rosu from 'rosu-pp-js'
import wasmUrl from 'rosu-pp-js/rosu_pp_js_bg.wasm?url'
import type { SelectedMod } from './mods'
import { calculateAccuracy, calculateGrade } from './scoreRules'
import type { Grade } from './scoreRules'

export interface FcResult {
  pp100: number
  pp99: number
  pp98: number
  stars: number
}

export type ScoreInput = Partial<Pick<rosu.PerformanceArgs,
  'accuracy' | 'combo' | 'nGeki' | 'nKatu' | 'n300' | 'n100' | 'n50' | 'misses'
  | 'largeTickHits' | 'smallTickHits' | 'sliderEndHits' | 'legacyTotalScore'>>

export interface SimulatedScore {
  mode: rosu.GameMode
  maxCombo: number
  perfectState: rosu.ScoreState
  state: rosu.ScoreState
  stars: number
  grade: Grade
  silverGrade: boolean
  accuracy: number
  pp: number
  fcPp: number
  ppLoss: number
  isFc: boolean
}

let rosuPromise: Promise<typeof rosu> | null = null

export function loadRosu(): Promise<typeof rosu> {
  rosuPromise ??= init({ module_or_path: wasmUrl }).then(() => rosu).catch(error => {
    rosuPromise = null
    throw error
  })
  return rosuPromise
}

export async function simulateScore(beatmapText: string, lazer: boolean, mods: SelectedMod[], input: ScoreInput): Promise<SimulatedScore> {
  const rosu = await loadRosu()
  const map = new rosu.Beatmap(beatmapText)

  try {
    if (map.isSuspicious()) {
      throw new Error('Beatmap is too suspicious to calculate')
    }

    const settings: rosu.PerformanceArgs = mods.length > 0 ? { lazer, mods } : { lazer }
    const maxCalculator = new rosu.Performance(settings)
    let maxAttrs: rosu.PerformanceAttributes | null = null
    let difficulty: rosu.DifficultyAttributes | null = null

    try {
      maxAttrs = maxCalculator.calculate(map)
      difficulty = maxAttrs.difficulty
      const perfectState = maxAttrs.state

      if (!perfectState) {
        throw new Error('Could not determine the maximum score state')
      }

      const maximumHits = (perfectState.nGeki ?? 0) + (perfectState.nKatu ?? 0)
        + (perfectState.n300 ?? 0) + (perfectState.n100 ?? 0) + (perfectState.n50 ?? 0)
        + (perfectState.misses ?? 0)
      const specifiedHits = (input.nGeki ?? 0) + (input.nKatu ?? 0)
        + (input.n300 ?? 0) + (input.n100 ?? 0) + (input.n50 ?? 0)
        + (input.misses ?? 0)

      if (specifiedHits > maximumHits) {
        throw new Error(`Hit counts exceed the map's ${maximumHits} judgements.`)
      }
      if (input.combo != null && input.combo > difficulty.maxCombo) {
        throw new Error(`Combo cannot exceed ${difficulty.maxCombo}.`)
      }

      const tickLimits = [
        [input.largeTickHits, perfectState.osuLargeTickHits, 'Large tick hits'],
        [input.smallTickHits, perfectState.osuSmallTickHits, 'Small tick hits'],
        [input.sliderEndHits, perfectState.sliderEndHits, 'Slider end hits'],
      ] as const

      for (const [hits, maximum, label] of tickLimits) {
        if (hits != null && hits > (maximum ?? 0)) {
          throw new Error(`${label} cannot exceed ${maximum ?? 0}.`)
        }
      }

      const calculate = (scoreInput: rosu.PerformanceArgs): { pp: number; state: rosu.ScoreState } => {
        const calculator = new rosu.Performance({ ...settings, ...scoreInput })
        let attrs: rosu.PerformanceAttributes | null = null

        try {
          calculator.setHitresultGenerator(rosu.HitResultGenerator.Closest, map.mode)
          attrs = calculator.calculate(maxAttrs!)
          const state = attrs.state

          if (!state) {
            throw new Error('Could not determine the calculated score state')
          }

          return { pp: attrs.pp, state }
        } finally {
          attrs?.free()
          calculator.free()
        }
      }

      const current = calculate(input)
      const accuracy = calculateAccuracy(map.mode, lazer, current.state, perfectState)
      const isFc = (map.mode === rosu.GameMode.Mania || current.state.maxCombo === difficulty.maxCombo)
        && (current.state.misses ?? 0) === 0
      const fcPp = isFc
        ? current.pp
        : calculate({ accuracy: accuracy * 100, combo: difficulty.maxCombo, misses: 0 }).pp
      const grade = calculateGrade(map.mode, lazer, accuracy, current.state)

      return {
        mode: map.mode,
        maxCombo: difficulty.maxCombo,
        perfectState,
        state: current.state,
        stars: difficulty.stars,
        grade,
        silverGrade: (grade === 'SS' || grade === 'S') && mods.some(mod => ['HD', 'FL', 'FI'].includes(mod.acronym)),
        accuracy,
        pp: current.pp,
        fcPp,
        ppLoss: Math.max(0, fcPp - current.pp),
        isFc,
      }
    } finally {
      difficulty?.free()
      maxAttrs?.free()
      maxCalculator.free()
    }
  } finally {
    map.free()
  }
}

export async function calculateCommonFc(beatmapText: string, lazer: boolean, modSets: string[]): Promise<FcResult[]> {
  const rosu = await loadRosu()
  const map = new rosu.Beatmap(beatmapText)

  try {
    if (map.isSuspicious()) {
      throw new Error('Beatmap is too suspicious to calculate')
    }

    return modSets.map(mods => {
      const settings = mods ? { lazer, mods } : { lazer }
      const maxCalculator = new rosu.Performance(settings)
      let maxAttrs: rosu.PerformanceAttributes | null = null
      let difficulty: rosu.DifficultyAttributes | null = null

      try {
        const calculatedMaxAttrs = maxCalculator.calculate(map)
        maxAttrs = calculatedMaxAttrs
        difficulty = calculatedMaxAttrs.difficulty

        const calculateAtAccuracy = (accuracy: number): number => {
          const calculator = new rosu.Performance({ ...settings, accuracy })
          let attrs: rosu.PerformanceAttributes | null = null

          try {
            calculator.setHitresultGenerator(rosu.HitResultGenerator.Closest, map.mode)
            attrs = calculator.calculate(calculatedMaxAttrs)
            return attrs.pp
          } finally {
            attrs?.free()
            calculator.free()
          }
        }

        return {
          pp100: calculatedMaxAttrs.pp,
          pp99: calculateAtAccuracy(99),
          pp98: calculateAtAccuracy(98),
          stars: difficulty.stars,
        }
      } finally {
        difficulty?.free()
        maxAttrs?.free()
        maxCalculator.free()
      }
    })
  } finally {
    map.free()
  }
}
