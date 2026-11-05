export type DebugErrorKind = 'beatmap-not-found' | 'beatmap-server-error' | 'invalid-beatmap' | 'pp-calculation-failed' | 'combo-too-high' | 'score-calculation-failed'

type DebugCommands = {
  beatmapNotFound: () => void
  beatmapServerError: () => void
  invalidBeatmap: () => void
  ppCalculationFailed: () => void
  comboTooHigh: () => void
  scoreCalculationFailed: () => void
}

declare global {
  interface Window {
    ppDebug?: DebugCommands
  }
}

const EVENT_NAME = 'pp-calculator-debug-error'

export function createDebugError(kind: DebugErrorKind, maxCombo = 0): Error {
  switch (kind) {
    case 'beatmap-not-found': return new Error('Beatmap request failed with 404')
    case 'beatmap-server-error': return new Error('Beatmap request failed with 503')
    case 'invalid-beatmap': return new Error('Beatmap is too suspicious to calculate')
    case 'combo-too-high': return new Error(`Combo cannot exceed ${maxCombo}.`)
    case 'pp-calculation-failed':
    case 'score-calculation-failed': return new Error('Simulated calculator failure')
  }
}

export function installDebugErrorCommands(): () => void {
  if (!import.meta.env.DEV) return () => {}

  const dispatch = (kind: DebugErrorKind) => window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: kind }))
  const commands: DebugCommands = {
    beatmapNotFound: () => dispatch('beatmap-not-found'),
    beatmapServerError: () => dispatch('beatmap-server-error'),
    invalidBeatmap: () => dispatch('invalid-beatmap'),
    ppCalculationFailed: () => dispatch('pp-calculation-failed'),
    comboTooHigh: () => dispatch('combo-too-high'),
    scoreCalculationFailed: () => dispatch('score-calculation-failed'),
  }
  window.ppDebug = commands

  return () => {
    if (window.ppDebug === commands) delete window.ppDebug
  }
}

export function onDebugError(listener: (kind: DebugErrorKind) => void): () => void {
  if (!import.meta.env.DEV) return () => {}

  const handle = (event: Event) => listener((event as CustomEvent<DebugErrorKind>).detail)
  window.addEventListener(EVENT_NAME, handle)
  return () => window.removeEventListener(EVENT_NAME, handle)
}
