import { HitResult } from 'osu-classes'
import { BeatmapDecoder } from 'osu-parsers'
import { StandardClassic, StandardHitResult, StandardRuleset, StandardScoreInfo } from 'osu-pp-standard'
import type { StandardBeatmap, StandardDifficultyAttributes, StandardModCombination } from 'osu-pp-standard'
import type { SelectedMod } from './mods'
import { calculateAccuracy, calculateGrade } from './scoreRules'
import type { Grade, ScoreState } from './scoreRules'

export interface FcResult {
  pp100: number
  pp99: number
  pp98: number
  stars: number
}

export interface ScoreInput {
  accuracy?: number
  combo?: number
  n300?: number
  n100?: number
  n50?: number
  misses?: number
  largeTickHits?: number
  sliderEndHits?: number
  legacyTotalScore?: number
}

export interface ModdedBeatmapStats {
  circleSize: number
  approachRate: number
  overallDifficulty: number
  drainRate: number
  clockRate: number
}

export interface SimulatedScore {
  maxCombo: number
  maxJudgements: number
  perfectState: ScoreState
  state: ScoreState
  stars: number
  grade: Grade
  silverGrade: boolean
  accuracy: number
  pp: number
  fcPp: number
  ppLoss: number
  isFc: boolean
  beatmapStats: ModdedBeatmapStats
}

const ruleset = new StandardRuleset()
const decoder = new BeatmapDecoder()

function prepareBeatmap(text: string, lazer: boolean, selectedMods: SelectedMod[]) {
  const parsed = decoder.decodeFromString(text, false)
  if (parsed.mode !== 0) throw new Error('Only osu!standard beatmaps are supported by osu-pp-standard.')
  if (parsed.hitObjects.length === 0) throw new Error('Beatmap has no hit objects.')

  const difficultyAdjust = selectedMods.find(mod => mod.acronym === 'DA')?.settings
  if (difficultyAdjust) {
    for (const [setting, property] of [
      ['circle_size', 'circleSize'],
      ['approach_rate', 'approachRate'],
      ['overall_difficulty', 'overallDifficulty'],
    ] as const) {
      const value = difficultyAdjust[setting]
      if (typeof value === 'number') parsed.difficulty[property] = value
    }
  }

  const acronyms = selectedMods.filter(mod => mod.acronym !== 'DA').map(mod => mod.acronym)
  if (!lazer && !acronyms.includes('CL')) acronyms.push('CL')
  const mods = ruleset.createModCombination(acronyms.join(''))
  const classic = mods.all.find(mod => mod instanceof StandardClassic) as StandardClassic | undefined
  const classicSetting = selectedMods.find(mod => mod.acronym === 'CL')?.settings?.no_slider_head_accuracy
  if (classic && typeof classicSetting === 'boolean') classic.noSliderHeadAccuracy = classicSetting

  const beatmap = ruleset.applyToBeatmapWithMods(parsed, mods)
  const rate = selectedMods.find(mod => mod.acronym === 'DT' || mod.acronym === 'HT')?.settings?.speed_change
  const clockRate = typeof rate === 'number' ? rate : beatmap.difficulty.clockRate
  const difficulty = ruleset.createDifficultyCalculator(beatmap).calculate(clockRate)
  return { beatmap, mods, difficulty, clockRate }
}

function perfectScore(beatmap: StandardBeatmap, difficulty: StandardDifficultyAttributes): ScoreState {
  return {
    n300: beatmap.hitObjects.length,
    n100: 0,
    n50: 0,
    misses: 0,
    maxCombo: difficulty.maxCombo,
    osuLargeTickHits: beatmap.sliders.reduce((sum, slider) => sum + Math.max(0, slider.nestedHitObjects.length - 2), 0),
    sliderEndHits: difficulty.sliderCount,
  }
}

function scoreState(input: ScoreInput, perfect: ScoreState, lazer: boolean): ScoreState {
  const total = perfect.n300 ?? 0
  let misses = input.misses ?? 0
  let n300 = input.n300 ?? 0
  let n100 = input.n100 ?? 0
  let n50 = input.n50 ?? 0
  if (n300 + n100 + n50 + misses > total) {
    throw new Error(`Hit counts exceed the map's ${total} judgements.`)
  }
  if (input.combo != null && input.combo > (perfect.maxCombo ?? 0)) {
    throw new Error(`Combo cannot exceed ${perfect.maxCombo}.`)
  }

  const largeTickHits = input.largeTickHits ?? perfect.osuLargeTickHits ?? 0
  const sliderEndHits = input.sliderEndHits ?? perfect.sliderEndHits ?? 0
  for (const [label, hits, maximum] of [
    ['Large tick hits', largeTickHits, perfect.osuLargeTickHits ?? 0],
    ['Slider end hits', sliderEndHits, perfect.sliderEndHits ?? 0],
  ] as const) {
    if (hits > maximum) throw new Error(`${label} cannot exceed ${maximum}.`)
  }

  if (input.accuracy != null) {
    let remaining = total - n300 - n100 - n50 - misses
    const sliderMaximum = lazer ? 30 * (perfect.osuLargeTickHits ?? 0) + 150 * (perfect.sliderEndHits ?? 0) : 0
    const sliderEarned = lazer ? 30 * largeTickHits + 150 * sliderEndHits : 0
    let targetLoss = (300 * total + sliderMaximum) * (1 - input.accuracy / 100)
      - (sliderMaximum - sliderEarned) - 300 * misses - 200 * n100 - 250 * n50
    if (input.misses == null && targetLoss > 250 * remaining) {
      const extraMisses = Math.min(remaining, Math.round((targetLoss - 250 * remaining) / 50))
      misses += extraMisses
      remaining -= extraMisses
      targetLoss -= 300 * extraMisses
    }
    let best = { hundreds: 0, fifties: 0, error: Infinity }
    const maxFifties = input.n50 == null ? remaining : 0
    for (let extraFifties = 0; extraFifties <= maxFifties; extraFifties++) {
      const extraHundreds = input.n100 == null
        ? Math.max(0, Math.min(remaining - extraFifties, Math.round((targetLoss - 250 * extraFifties) / 200))) : 0
      const error = Math.abs(targetLoss - 250 * extraFifties - 200 * extraHundreds)
      if (error < best.error) best = { hundreds: extraHundreds, fifties: extraFifties, error }
    }
    n100 += best.hundreds
    n50 += best.fifties
  }
  n300 += total - n300 - n100 - n50 - misses

  return {
    n300, n100, n50, misses,
    maxCombo: input.combo ?? Math.max(0, (perfect.maxCombo ?? 0) - misses
      - ((perfect.osuLargeTickHits ?? 0) - largeTickHits) - ((perfect.sliderEndHits ?? 0) - sliderEndHits)),
    osuLargeTickHits: largeTickHits,
    sliderEndHits,
    legacyTotalScore: input.legacyTotalScore,
  }
}

function performance(difficulty: StandardDifficultyAttributes, mods: StandardModCombination,
  state: ScoreState, perfect: ScoreState, lazer: boolean): number {
  const accuracy = calculateAccuracy(lazer, state, perfect)
  const score = new StandardScoreInfo({ maxCombo: state.maxCombo, mods, accuracy })
  score.statistics.set(HitResult.Great, state.n300 ?? 0)
  score.statistics.set(HitResult.Ok, state.n100 ?? 0)
  score.statistics.set(HitResult.Meh, state.n50 ?? 0)
  score.statistics.set(HitResult.Miss, state.misses ?? 0)
  score.statistics.set(HitResult.LargeTickMiss,
    Math.max(0, (perfect.osuLargeTickHits ?? 0) - (state.osuLargeTickHits ?? 0)))
  score.statistics.set(StandardHitResult.SliderTailHit, state.sliderEndHits ?? 0)
  score.legacyTotalScore = state.legacyTotalScore ?? null
  return ruleset.createPerformanceCalculator(difficulty, score).calculateAttributes().totalPerformance
}

export async function simulateScore(beatmapText: string, lazer: boolean, mods: SelectedMod[], input: ScoreInput): Promise<SimulatedScore> {
  const { beatmap, mods: combination, difficulty, clockRate } = prepareBeatmap(beatmapText, lazer, mods)
  const perfectState = perfectScore(beatmap, difficulty)
  const state = scoreState(input, perfectState, lazer)
  const accuracy = calculateAccuracy(lazer, state, perfectState)
  const pp = performance(difficulty, combination, state, perfectState, lazer)
  const isFc = state.maxCombo === difficulty.maxCombo && state.misses === 0
  const droppedSliderHits = (state.osuLargeTickHits ?? 0) < (perfectState.osuLargeTickHits ?? 0)
    || (state.sliderEndHits ?? 0) < (perfectState.sliderEndHits ?? 0)
  const fcState = droppedSliderHits
    ? scoreState({ n100: state.n100, n50: state.n50, combo: difficulty.maxCombo, misses: 0 }, perfectState, lazer)
    : isFc ? state : scoreState({ accuracy: accuracy * 100, combo: difficulty.maxCombo, misses: 0 }, perfectState, lazer)
  const fcPp = isFc && !droppedSliderHits ? pp : performance(difficulty, combination, fcState, perfectState, lazer)
  const grade = calculateGrade(lazer, accuracy, state)

  return {
    maxCombo: difficulty.maxCombo,
    maxJudgements: beatmap.hitObjects.length,
    perfectState,
    state,
    stars: difficulty.starRating,
    grade,
    silverGrade: (grade === 'SS' || grade === 'S') && mods.some(mod => ['HD', 'FL'].includes(mod.acronym)),
    accuracy,
    pp,
    fcPp,
    ppLoss: Math.max(0, fcPp - pp),
    isFc,
    beatmapStats: {
      circleSize: beatmap.difficulty.circleSize,
      approachRate: difficulty.approachRate,
      overallDifficulty: difficulty.overallDifficulty,
      drainRate: difficulty.drainRate,
      clockRate,
    },
  }
}

export async function calculateCommonFc(beatmapText: string, lazer: boolean, modSets: string[]): Promise<FcResult[]> {
  return modSets.map(value => {
    const mods = value.match(/.{2}/g)?.map(acronym => ({ acronym })) ?? []
    const { beatmap, mods: combination, difficulty } = prepareBeatmap(beatmapText, lazer, mods)
    const perfect = perfectScore(beatmap, difficulty)
    const calculateAtAccuracy = (accuracy: number) => {
      const state = scoreState({ accuracy }, perfect, lazer)
      return performance(difficulty, combination, state, perfect, lazer)
    }
    return {
      pp100: calculateAtAccuracy(100),
      pp99: calculateAtAccuracy(99),
      pp98: calculateAtAccuracy(98),
      stars: difficulty.starRating,
    }
  })
}
