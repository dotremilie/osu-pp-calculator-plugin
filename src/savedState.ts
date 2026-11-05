import type { ScoreInput } from './pp'

export type ScoreType = 'stable' | 'lazer'
export type InputValues = Partial<Record<keyof ScoreInput, string>>
export type ModSettings = Record<string, Record<string, string>>
export type TopMods = { nm: string[]; hr: string[]; dt: string[] }
export type SimulatorState = { selectedMods: string[]; modSettings: ModSettings; inputValues: InputValues }
export type BeatmapState = { topMods: TopMods; simulator: SimulatorState; updatedAt: number }

type SavedState = { version: 1; scoreType: ScoreType; beatmaps: Record<string, BeatmapState> }
const STORAGE_KEY = 'osu-pp-calculator-state-v1'
const MAX_SAVED_BEATMAPS = 30

const emptyTopMods = (): TopMods => ({ nm: [], hr: [], dt: [] })
const emptySimulator = (): SimulatorState => ({ selectedMods: [], modSettings: {}, inputValues: {} })
const emptyState = (): SavedState => ({ version: 1, scoreType: 'lazer', beatmaps: {} })
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
const strings = (value: unknown): string[] => Array.isArray(value) ? value.filter(item => typeof item === 'string') : []
const stringRecord = (value: unknown): Record<string, string> => isRecord(value)
  ? Object.fromEntries(Object.entries(value).filter((entry): entry is [string, string] => typeof entry[1] === 'string'))
  : {}

export function readSavedState(storage?: Pick<Storage, 'getItem'>): SavedState {
  try {
    const parsed: unknown = JSON.parse((storage ?? window.localStorage).getItem(STORAGE_KEY) ?? 'null')
    if (!isRecord(parsed) || parsed.version !== 1 || !isRecord(parsed.beatmaps)) return emptyState()
    const beatmaps: Record<string, BeatmapState> = {}
    for (const [id, raw] of Object.entries(parsed.beatmaps)) {
      if (!/^\d+$/.test(id) || !isRecord(raw)) continue
      const top = isRecord(raw.topMods) ? raw.topMods : {}
      const simulator = isRecord(raw.simulator) ? raw.simulator : {}
      const rawSettings = isRecord(simulator.modSettings) ? simulator.modSettings : {}
      beatmaps[id] = {
        topMods: {
          nm: strings(top.nm).filter(mod => mod === 'HD'),
          hr: strings(top.hr).filter(mod => mod === 'HD'),
          dt: strings(top.dt).filter(mod => mod === 'HD' || mod === 'HR'),
        },
        simulator: {
          selectedMods: strings(simulator.selectedMods),
          modSettings: Object.fromEntries(Object.entries(rawSettings).map(([mod, settings]) => [mod, stringRecord(settings)])),
          inputValues: stringRecord(simulator.inputValues),
        },
        updatedAt: typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt) ? raw.updatedAt : 0,
      }
    }
    return { version: 1, scoreType: parsed.scoreType === 'stable' ? 'stable' : 'lazer', beatmaps }
  } catch {
    return emptyState()
  }
}

function writeSavedState(state: SavedState, storage: Pick<Storage, 'setItem'>): void {
  try { storage.setItem(STORAGE_KEY, JSON.stringify(state)) } catch { /* Storage can be disabled or full. */ }
}

export function readBeatmapState(id: string, storage?: Pick<Storage, 'getItem'>): BeatmapState {
  return readSavedState(storage).beatmaps[id] ?? { topMods: emptyTopMods(), simulator: emptySimulator(), updatedAt: 0 }
}

export function saveScoreType(scoreType: ScoreType, storage?: Storage): void {
  try {
    const target = storage ?? window.localStorage
    writeSavedState({ ...readSavedState(target), scoreType }, target)
  } catch { /* Persistence is optional when storage is unavailable. */ }
}

export function saveBeatmapState(
  id: string,
  patch: Partial<Pick<BeatmapState, 'topMods' | 'simulator'>>,
  storage?: Storage,
): void {
  try {
    const target = storage ?? window.localStorage
    const state = readSavedState(target)
    const previous = state.beatmaps[id] ?? readBeatmapState(id, target)
    state.beatmaps[id] = { ...previous, ...patch, updatedAt: Date.now() }
    const recent = Object.entries(state.beatmaps)
      .sort((left, right) => right[1].updatedAt - left[1].updatedAt)
      .slice(0, MAX_SAVED_BEATMAPS)
    writeSavedState({ ...state, beatmaps: Object.fromEntries(recent) }, target)
  } catch { /* Persistence is optional when storage is unavailable. */ }
}
