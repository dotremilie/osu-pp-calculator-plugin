import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react'
import GradeSprite from './GradeSprite'
import LoadingIndicator from './LoadingIndicator'
import LoadingPanel from './LoadingPanel'
import ModBadge, { getModColors } from './ModBadge'
import ModToggle from './ModToggle'
import NumberStepper from './NumberStepper'
import AnimatedNumber from './AnimatedNumber'
import ErrorNotice from './ErrorNotice'
import PpLossBadge from './PpLossBadge'
import QuickModToggle from './QuickModToggle'
import StarRatingBadge from './StarRatingBadge'
import Tooltip from './Tooltip'
import { createPpFormatter } from './ppFormat'
import type { BeatmapDetails } from './beatmap'
import { getAvailableMods, isCompatible } from './mods'
import type { ModDefinition, ModSetting, SelectedMod } from './mods'
import { simulateScore } from './pp'
import type { ModdedBeatmapStats, ScoreInput, SimulatedScore } from './pp'
import useDelayedBusy from './useDelayedBusy'
import { createDebugError, onDebugError } from './debugErrors'
import { saveBeatmapState } from './savedState'
import type { InputValues, ModSettings, ScoreType, SimulatorState } from './savedState'
import { formatScoreSummary } from './scoreSummary'
import { getScoreImageFilename, renderScoreImage, requestBeatmapCoverAccess } from './scoreImage'

type InputKey = keyof ScoreInput
type SettingsPosition = { top: number; left: number; width: number; viewportTop: number }
type VisibleModSettings = { mod: ModDefinition; phase: 'entering' | 'idle' | 'leaving'; exitPosition?: SettingsPosition }
type SimulationError = { title: string; description: string; action: 'retry' | 'revert' | null }
type ModIconSnapshot = { rect: DOMRect; dotRect?: DOMRect; clone: HTMLButtonElement }
type ModGridSnapshot = { scoreType: ScoreType; icons: Map<string, ModIconSnapshot> }
export type ScoreSimulatorHandle = { captureModGrid: () => void }

function describeSimulationError(cause: unknown, canRevert: boolean, canReset: boolean): SimulationError {
  const message = cause instanceof Error ? cause.message : ''
  if (/too suspicious|could not determine the calculated score state/i.test(message)) {
    return { title: 'Score cannot be calculated', description: 'This beatmap could not be calculated reliably.', action: null }
  }
  if (/must be|cannot exceed|hit counts exceed|score fields/i.test(message)) {
    return {
      title: 'Score values need adjustment',
      description: canRevert ? 'These values no longer fit. Revert to the last score.'
        : canReset ? 'These saved values no longer fit this beatmap. Revert to defaults.' : 'These values no longer fit this beatmap.',
      action: canRevert || canReset ? 'revert' : null,
    }
  }
  return { title: "Couldn't calculate score", description: 'The score calculation did not finish. Please try again.', action: 'retry' }
}

interface InputField {
  key: InputKey
  label: string
}

// osu!lazer's normal mod-setting bounds and slider increments.
const DIFFICULTY_RANGE = { min: 0, max: 10, step: 0.1 }
const NUMERIC_MOD_SETTING_OPTIONS: Record<string, Record<string, { min: number; max: number; step: number; defaultValue?: number }>> = {
  HT: { speed_change: { min: 0.5, max: 0.99, step: 0.01, defaultValue: 0.75 } },
  DT: { speed_change: { min: 1.01, max: 2, step: 0.01, defaultValue: 1.5 } },
  DA: {
    circle_size: DIFFICULTY_RANGE,
    approach_rate: DIFFICULTY_RANGE,
    overall_difficulty: DIFFICULTY_RANGE,
  },
}
// osu-pp-standard settings handled by the calculation adapter.
const PP_MOD_SETTINGS: Record<string, readonly string[]> = {
  HT: ['speed_change'], DT: ['speed_change'],
  DA: ['circle_size', 'approach_rate', 'overall_difficulty'],
  CL: ['no_slider_head_accuracy'],
}
const LAZER_OSU_MOD_COLUMNS = [
  ['NM', 'DA'], ['EZ', 'HR'], ['HT', 'DT'], ['TC', 'HD'], ['FL', 'BL'],
  ['RX', 'AP'], ['SO', 'NF'], ['CL', 'TD'],
] as const
const STABLE_OSU_MOD_COLUMNS = [
  ['NM'], ['EZ', 'HR'], ['HT', 'DT'], ['FL', 'HD'], ['RX', 'AP'], ['SO', 'NF'],
] as const
const ppFormatter = new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 })
const simulatedPpFormatter = createPpFormatter(2)
const accuracyFormatter = new Intl.NumberFormat(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const EXPORT_BUTTON_CLASS = 'inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-sm text-primary-l2 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-primary-h2 disabled:cursor-default disabled:opacity-50'
function ModSymbol() {
  const iconUrl = '/icons/mods/mod-difficulty-adjust.svg'

  return (
    <span
      aria-hidden="true"
      className="h-4 w-4 shrink-0"
      style={{
        backgroundColor: 'currentColor',
        maskImage: `url('${iconUrl}')`,
        maskPosition: 'center',
        maskRepeat: 'no-repeat',
        maskSize: 'auto 130%',
        WebkitMaskImage: `url('${iconUrl}')`,
        WebkitMaskPosition: 'center',
        WebkitMaskRepeat: 'no-repeat',
        WebkitMaskSize: 'auto 130%',
      }}
    />
  )
}

function ResetValueButton({ label, onClick, target = 'default' }: {
  label: string
  onClick: () => void
  target?: 'default' | 'Auto'
}) {
  const description = `Reset ${label} to ${target}`

  return (
    <Tooltip content={description} className="shrink-0">
      <button
        type="button"
        aria-label={description}
        onClick={onClick}
        className="inline-flex h-4 w-4 shrink-0 cursor-pointer items-center justify-center rounded-sm text-primary-l2/70 transition-colors hover:text-white focus-visible:outline-2 focus-visible:outline-primary-h2"
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5">
          <path d="M9 14 4 9l5-5" />
          <path d="M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5a5.5 5.5 0 0 1-5.5 5.5H11" />
        </svg>
      </button>
    </Tooltip>
  )
}

const HIT_FIELDS: InputField[] = [
  { key: 'n100', label: '100' }, { key: 'n50', label: '50' },
  { key: 'misses', label: 'Misses' },
]

const LAZER_OSU_FIELDS: InputField[] = [
  { key: 'largeTickHits', label: 'Large ticks hit' },
  { key: 'sliderEndHits', label: 'Slider ends hit' },
]
const STABLE_OSU_FIELDS: InputField[] = [{ key: 'legacyTotalScore', label: 'ScoreV1 score' }]
const MAX_SCORE_V1 = 2_147_483_647
// osu-web's named colours: https://github.com/ppy/osu-web/blob/master/resources/css/colors.less
const OSU_HIT_FIELD_COLORS: Partial<Record<InputKey, { background: string; foreground: string; placeholder: string }>> = {
  n100: { background: 'bg-[#88b300]/40', foreground: 'text-[#b3d944]', placeholder: 'placeholder:text-[#b3d944]/60' },
  n50: { background: 'bg-[#ffcc22]/35', foreground: 'text-[#ffdd55]', placeholder: 'placeholder:text-[#ffdd55]/60' },
  misses: { background: 'bg-[#ed1221]/35', foreground: 'text-[#ed7887]', placeholder: 'placeholder:text-[#ed7887]/60' },
}

function getPpSettings(mod: ModDefinition): ModSetting[] {
  const names = PP_MOD_SETTINGS[mod.acronym] ?? []
  return mod.settings.filter(setting => names.includes(setting.name))
}

function parseInputs(values: InputValues, allowedKeys: InputKey[], maxCombo?: number): ScoreInput {
  const input: ScoreInput = {}

  for (const key of allowedKeys) {
    const raw = values[key]
    if (raw === '') continue
    if (raw === undefined) continue
    const value = Number(raw)

    if (key === 'accuracy') {
      if (!Number.isFinite(value) || value < 0 || value > 100) {
        throw new Error('Accuracy must be between 0 and 100%.')
      }
    } else if (!Number.isSafeInteger(value) || value < 0) {
      throw new Error('Score fields must be non-negative whole numbers.')
    }
    if (key === 'combo' && maxCombo !== undefined && value > maxCombo) {
      throw new Error(`Combo cannot exceed ${ppFormatter.format(maxCombo)}.`)
    }

    input[key] = key === 'legacyTotalScore' ? Math.min(value, MAX_SCORE_V1) : value
  }

  return input
}

function parseMods(definitions: ModDefinition[], settings: ModSettings): SelectedMod[] {
  return definitions.map(mod => {
    const configured: NonNullable<SelectedMod['settings']> = {}

    for (const setting of getPpSettings(mod)) {
      const raw = settings[mod.acronym]?.[setting.name]
      if (!raw) continue

      if (setting.type === 'number') {
        const value = Number(raw)
        if (!Number.isFinite(value)) {
          throw new Error(`${mod.name}: ${setting.label} must be a number.`)
        }
        const options = NUMERIC_MOD_SETTING_OPTIONS[mod.acronym]?.[setting.name]
        if (options && (value < options.min || value > options.max)) {
          throw new Error(`${mod.name}: ${setting.label} must be between ${options.min} and ${options.max}.`)
        }
        if (options && Math.abs((value - options.min) / options.step - Math.round((value - options.min) / options.step)) > 1e-6) {
          throw new Error(`${mod.name}: ${setting.label} must use steps of ${options.step}.`)
        }
        configured[setting.name] = value
      } else if (setting.type === 'boolean') {
        configured[setting.name] = raw === 'true'
      } else {
        configured[setting.name] = raw
      }
    }

    return Object.keys(configured).length > 0
      ? { acronym: mod.acronym, settings: configured }
      : { acronym: mod.acronym }
  })
}

const ScoreSimulator = forwardRef<ScoreSimulatorHandle, {
  beatmapId: string
  beatmapText: string
  beatmapDetails: BeatmapDetails
  scoreType: ScoreType
  initialState: SimulatorState
  onBeatmapStatsChange: (stats: ModdedBeatmapStats | null) => void
}>(function ScoreSimulator({ beatmapId, beatmapText, beatmapDetails, scoreType, initialState, onBeatmapStatsChange }, ref) {
  const lazer = scoreType === 'lazer'
  const [selectedMods, setSelectedMods] = useState<string[]>(() => initialState.selectedMods)
  const [modSettings, setModSettings] = useState<ModSettings>(() => initialState.modSettings)
  const [inputValues, setInputValues] = useState<InputValues>(() => initialState.inputValues)
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'failed'>('idle')
  const [imageStatus, setImageStatus] = useState<'idle' | 'working' | 'downloaded' | 'downloaded-no-cover' | 'failed'>('idle')
  const [showModSettings, setShowModSettings] = useState(false)
  const [customizeButtonPhase, setCustomizeButtonPhase] = useState<'hidden' | 'visible' | 'leaving'>('hidden')
  const [settingsSlideVersion, setSettingsSlideVersion] = useState(0)
  const [scrollFog, setScrollFog] = useState({ top: false, bottom: false })
  const [result, setResult] = useState<SimulatedScore | null>(null)
  const [calculatedType, setCalculatedType] = useState<ScoreType | null>(null)
  const [error, setError] = useState<SimulationError | null>(null)
  const [calculating, setCalculating] = useState(true)
  const [retryAttempt, setRetryAttempt] = useState(0)
  const hasRevealedResult = useRef(false)
  const lastSuccessful = useRef<{ scoreType: ScoreType; selectedMods: string[]; modSettings: ModSettings; inputValues: InputValues } | null>(null)
  const debugFailureVersion = useRef(0)
  const pendingSimulationError = useRef<Error | null>(null)
  const settingsScrollRef = useRef<HTMLDivElement>(null)
  const settingsSectionRefs = useRef(new Map<string, HTMLDivElement>())
  const previousSettingsPositions = useRef<Map<string, SettingsPosition> | null>(null)
  const modGridRef = useRef<HTMLDivElement>(null)
  const modExitLayerRef = useRef<HTMLDivElement>(null)
  const modDotExitLayerRef = useRef<HTMLDivElement>(null)
  const previousModGrid = useRef<ModGridSnapshot | null>(null)
  const showCalculationIndicator = useDelayedBusy(calculating && result !== null)
  const hasSavedChanges = selectedMods.length > 0 || Object.keys(modSettings).length > 0 || Object.keys(inputValues).length > 0
  useEffect(() => {
    saveBeatmapState(beatmapId, { simulator: { selectedMods, modSettings, inputValues } })
  }, [beatmapId, selectedMods, modSettings, inputValues])
  useEffect(() => {
    if (copyStatus === 'idle') return
    const timer = window.setTimeout(() => setCopyStatus('idle'), 1600)
    return () => window.clearTimeout(timer)
  }, [copyStatus])
  useEffect(() => {
    if (imageStatus === 'idle' || imageStatus === 'working') return
    const timer = window.setTimeout(() => setImageStatus('idle'), 1600)
    return () => window.clearTimeout(timer)
  }, [imageStatus])
  const availableMods = getAvailableMods(lazer)
  const availableByAcronym = new Map(availableMods.map(mod => [mod.acronym, mod]))
  const preferredColumns = lazer ? LAZER_OSU_MOD_COLUMNS : STABLE_OSU_MOD_COLUMNS
  const preferredAcronyms = new Set<string>(preferredColumns.flat())
  const remainingAcronyms = availableMods.filter(mod => !preferredAcronyms.has(mod.acronym)).map(mod => mod.acronym)
  const modColumns = [
    ...preferredColumns,
    ...Array.from({ length: Math.ceil(remainingAcronyms.length / 2) }, (_, index) => [
      remainingAcronyms[index * 2],
      remainingAcronyms[index * 2 + 1],
    ]),
  ]
  const selectedDefinitions = availableMods.filter(mod => selectedMods.includes(mod.acronym))
  const copyScoreSummary = async () => {
    if (!result || calculatedType !== scoreType || calculating) return
    try {
      await navigator.clipboard.writeText(formatScoreSummary(
        beatmapId, beatmapDetails, scoreType, selectedDefinitions.map(mod => mod.acronym), lazer ? modSettings : {}, result,
      ))
      setCopyStatus('copied')
    } catch {
      setCopyStatus('failed')
    }
  }
  const downloadScoreImage = async () => {
    if (!result || calculatedType !== scoreType || calculating || imageStatus === 'working') return
    setImageStatus('working')
    try {
      let includeCover = false
      if (beatmapDetails.beatmapSetId) {
        try {
          includeCover = await requestBeatmapCoverAccess()
        } catch {
          includeCover = false
        }
      }
      const selectedAcronyms = selectedDefinitions.map(mod => mod.acronym)
      const { blob, hasCover } = await renderScoreImage({
        details: beatmapDetails, scoreType,
        selectedMods: selectedAcronyms,
        modSettings: lazer ? modSettings : {}, result,
        includeCover,
      })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = getScoreImageFilename(beatmapId, scoreType, selectedAcronyms)
      document.body.append(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 30_000)
      setImageStatus(hasCover ? 'downloaded' : 'downloaded-no-cover')
    } catch {
      setImageStatus('failed')
    }
  }
  const customizableMods = lazer ? selectedDefinitions
    .map(mod => ({ ...mod, settings: getPpSettings(mod) }))
    .filter(mod => mod.settings.length > 0) : []
  const canCustomize = customizableMods.length > 0
  const customizeButtonAvailable = canCustomize && result !== null
  const [visibleModSettings, setVisibleModSettings] = useState<VisibleModSettings[]>([])
  const hasSettingsPanel = canCustomize || visibleModSettings.length > 0
  const hitFields = HIT_FIELDS
  const supplementalFields = lazer ? LAZER_OSU_FIELDS : STABLE_OSU_FIELDS

  useImperativeHandle(ref, () => ({
    captureModGrid: () => {
      const grid = modGridRef.current
      if (!grid) return
      const icons = new Map<string, ModIconSnapshot>()
      for (const button of grid.querySelectorAll<HTMLButtonElement>('.mod-toggle[data-mod]')) {
        if (button.dataset.mod) icons.set(button.dataset.mod, {
          rect: button.getBoundingClientRect(),
          dotRect: button.querySelector('.mod-toggle-settings-dot')?.getBoundingClientRect(),
          clone: button.cloneNode(true) as HTMLButtonElement,
        })
      }
      previousModGrid.current = { scoreType, icons }
    },
  }), [scoreType])

  useLayoutEffect(() => {
    const previous = previousModGrid.current
    previousModGrid.current = null
    const grid = modGridRef.current
    const exitLayer = modExitLayerRef.current
    const dotExitLayer = modDotExitLayerRef.current
    exitLayer?.replaceChildren()
    dotExitLayer?.replaceChildren()

    if (previous && previous.scoreType !== scoreType && grid && exitLayer && dotExitLayer && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const direction = scoreType === 'lazer' ? 1 : -1
      const currentIcons = new Map(Array.from(grid.querySelectorAll<HTMLButtonElement>('.mod-toggle[data-mod]'))
        .map(button => [button.dataset.mod!, button]))

      for (const [acronym, button] of currentIcons) {
        button.getAnimations().forEach(animation => animation.cancel())
        const oldIcon = previous.icons.get(acronym)
        if (oldIcon) {
          const rect = button.getBoundingClientRect()
          const x = oldIcon.rect.left - rect.left
          const y = oldIcon.rect.top - rect.top
          const oldDot = oldIcon.clone.querySelector<HTMLElement>('.mod-toggle-settings-dot')
          const newDot = button.querySelector<HTMLElement>('.mod-toggle-settings-dot')
          if (Math.abs(x) >= 1 || Math.abs(y) >= 1) {
            button.animate([
              { translate: `${x}px ${y}px` },
              { translate: '0 0' },
            ], { duration: 300, easing: 'cubic-bezier(.4, 0, .2, 1)' })
          }
          if (newDot && !oldDot) {
            newDot.animate([{ opacity: 0 }, { opacity: 1 }], {
              duration: 360, easing: 'cubic-bezier(.4, 0, .2, 1)',
            })
          } else if (oldDot && !newDot && oldIcon.dotRect) {
            const layerRect = dotExitLayer.getBoundingClientRect()
            const dot = oldDot.cloneNode(true) as HTMLElement
            dot.style.left = `${oldIcon.dotRect.left - layerRect.left}px`
            dot.style.top = `${oldIcon.dotRect.top - layerRect.top}px`
            dot.style.right = 'auto'
            dotExitLayer.appendChild(dot)
            const animation = dot.animate([
              { opacity: 1, translate: '0 0' },
              { opacity: 0, translate: `${-x}px ${-y}px` },
            ], { duration: 300, easing: 'cubic-bezier(.4, 0, .2, 1)' })
            animation.onfinish = () => dot.remove()
          }
        } else {
          button.animate([
            { opacity: 0, translate: `0 ${direction * 8}px`, scale: '.9' },
            { opacity: 1, translate: '0 0', scale: '1' },
          ], { duration: 360, easing: 'cubic-bezier(.4, 0, .2, 1)' })
        }
      }

      const containerRect = exitLayer.getBoundingClientRect()
      for (const [acronym, { rect, clone }] of previous.icons) {
        if (currentIcons.has(acronym)) continue
        clone.tabIndex = -1
        clone.style.position = 'absolute'
        clone.style.left = `${rect.left - containerRect.left}px`
        clone.style.top = `${rect.top - containerRect.top}px`
        clone.style.width = `${rect.width}px`
        clone.style.height = `${rect.height}px`
        exitLayer.appendChild(clone)
        const animation = clone.animate([
          { opacity: 1, translate: '0 0', scale: '1' },
          { opacity: 0, translate: `0 ${-direction * 8}px`, scale: '.9' },
        ], { duration: 240, easing: 'cubic-bezier(.4, 0, 1, 1)' })
        animation.onfinish = () => clone.remove()
      }
    }

  }, [scoreType])

  useEffect(() => {
    if (result && calculatedType === scoreType) hasRevealedResult.current = true
  }, [result, calculatedType, scoreType])

  useEffect(() => {
    if (!canCustomize) setShowModSettings(false)
  }, [canCustomize])

  useLayoutEffect(() => {
    setCustomizeButtonPhase(current => customizeButtonAvailable
      ? 'visible' : current === 'visible' ? 'leaving' : current)
  }, [customizeButtonAvailable])

  useEffect(() => {
    if (customizeButtonPhase !== 'leaving') return
    const timer = window.setTimeout(() => setCustomizeButtonPhase(current =>
      current === 'leaving' ? 'hidden' : current), 180)
    return () => window.clearTimeout(timer)
  }, [customizeButtonPhase])

  useLayoutEffect(() => {
    const container = settingsScrollRef.current
    const containerRect = container?.getBoundingClientRect()
    const modOrder = new Map(availableMods.map((mod, index) => [mod.acronym, index]))
    const positions = new Map<string, SettingsPosition>()
    for (const [acronym, element] of settingsSectionRefs.current) {
      const rect = element.getBoundingClientRect()
      positions.set(acronym, {
        top: rect.top - (containerRect?.top ?? 0) + (container?.scrollTop ?? 0),
        left: rect.left - (containerRect?.left ?? 0) + (container?.scrollLeft ?? 0),
        width: rect.width,
        viewportTop: rect.top,
      })
    }
    previousSettingsPositions.current = positions

    setVisibleModSettings(previous => {
      const active = new Map(customizableMods.map(mod => [mod.acronym, mod]))
      if (previous.length === 0 && active.size === 0) return previous

      const next: VisibleModSettings[] = previous.map(entry => {
        const current = active.get(entry.mod.acronym)
        if (current) active.delete(entry.mod.acronym)
        return current
          ? { mod: current, phase: entry.phase === 'leaving' ? 'entering' : entry.phase }
          : { mod: entry.mod, phase: 'leaving', exitPosition: entry.exitPosition ?? positions.get(entry.mod.acronym) }
      })
      for (const mod of active.values()) next.push({ mod, phase: 'entering' })
      return next.sort((a, b) => (modOrder.get(a.mod.acronym) ?? Infinity) - (modOrder.get(b.mod.acronym) ?? Infinity))
    })
  }, [selectedMods, lazer])

  useLayoutEffect(() => {
    const previous = previousSettingsPositions.current
    if (!previous) return
    previousSettingsPositions.current = null
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    for (const { mod, phase } of visibleModSettings) {
      if (phase === 'leaving') continue
      const oldPosition = previous.get(mod.acronym)
      const element = settingsSectionRefs.current.get(mod.acronym)
      if (!oldPosition || !element) continue

      element.getAnimations().forEach(animation => animation.cancel())
      const offset = oldPosition.viewportTop - element.getBoundingClientRect().top
      if (Math.abs(offset) < 1) continue
      element.animate([
        { transform: `translateY(${offset}px)` },
        { transform: 'translateY(0)' },
      ], { duration: 300, easing: 'cubic-bezier(.4, 0, .2, 1)' })
    }
  }, [visibleModSettings])

  useEffect(() => {
    if (!visibleModSettings.some(entry => entry.phase !== 'idle')) return
    const timer = window.setTimeout(() => {
      setVisibleModSettings(current => current
        .filter(entry => entry.phase !== 'leaving')
        .map(entry => entry.phase === 'entering' ? { ...entry, phase: 'idle' } : entry))
    }, 300)
    return () => window.clearTimeout(timer)
  }, [visibleModSettings])

  const updateScrollFog = (element: HTMLDivElement) => {
    const top = element.scrollTop > 1
    const bottom = element.scrollHeight - element.clientHeight - element.scrollTop > 1
    setScrollFog(current => current.top === top && current.bottom === bottom
      ? current : { top, bottom })
  }

  useEffect(() => {
    if (showModSettings && settingsScrollRef.current) updateScrollFog(settingsScrollRef.current)
  }, [showModSettings, selectedMods])

  useEffect(() => onDebugError(kind => {
    if (kind !== 'combo-too-high' && kind !== 'score-calculation-failed') return
    pendingSimulationError.current = createDebugError(kind, result?.maxCombo)
    debugFailureVersion.current += 1
    setRetryAttempt(current => current + 1)
  }), [result?.maxCombo])

  useEffect(() => {
    let active = true
    const failureVersion = debugFailureVersion.current
    setCalculating(true)

    const timer = window.setTimeout(() => {
      try {
        if (pendingSimulationError.current) {
          const cause = pendingSimulationError.current
          pendingSimulationError.current = null
          throw cause
        }
        const fields = [...HIT_FIELDS, ...(lazer ? LAZER_OSU_FIELDS : STABLE_OSU_FIELDS)]
        const input = parseInputs(inputValues, [
          'combo',
          'accuracy',
          ...fields.map(field => field.key),
        ], result?.maxCombo)
        const mods = parseMods(selectedDefinitions, lazer ? modSettings : {})

        void simulateScore(beatmapText, lazer, mods, input).then(next => {
          if (!active || failureVersion !== debugFailureVersion.current) return
          lastSuccessful.current = { scoreType, selectedMods, modSettings, inputValues }
          setResult(next)
          onBeatmapStatsChange(mods.length > 0 ? next.beatmapStats : null)
          setCalculatedType(scoreType)
          setError(null)
          setCalculating(false)
        }).catch(cause => {
          if (!active || failureVersion !== debugFailureVersion.current) return
          setError(describeSimulationError(cause, lastSuccessful.current?.scoreType === scoreType, hasSavedChanges))
          setCalculating(false)
        })
      } catch (cause) {
        if (!active || failureVersion !== debugFailureVersion.current) return
        setError(describeSimulationError(cause, lastSuccessful.current?.scoreType === scoreType, hasSavedChanges))
        setCalculating(false)
      }
    }, result ? 120 : 0)

    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [beatmapText, scoreType, selectedMods, modSettings, inputValues, hasSavedChanges, onBeatmapStatsChange, retryAttempt])

  const recoverSimulation = () => {
    if (error?.action === 'revert') {
      const previous = lastSuccessful.current
      setSelectedMods(previous?.selectedMods ?? [])
      setModSettings(previous?.modSettings ?? {})
      setInputValues(previous?.inputValues ?? {})
    }
    setError(null)
    setRetryAttempt(current => current + 1)
  }

  const withModEnabled = (current: string[], mod: ModDefinition) => current.includes(mod.acronym) ? current : [
    ...current.filter(selected => {
      const other = availableByAcronym.get(selected)
      return !other || isCompatible(mod, [other])
    }),
    mod.acronym,
  ]

  const enableMod = (acronym: string) => {
    const mod = availableByAcronym.get(acronym)
    if (mod) setSelectedMods(current => withModEnabled(current, mod))
  }

  const toggleMod = (acronym: string) => {
    const mod = availableByAcronym.get(acronym)
    if (!mod) return

    setSelectedMods(current => current.includes(acronym)
      ? current.filter(selected => selected !== acronym)
      : withModEnabled(current, mod))
  }

  const updateSetting = (acronym: string, name: string, value: string) => {
    setModSettings(current => ({
      ...current,
      [acronym]: { ...current[acronym], [name]: value },
    }))
  }

  const beatmapDifficultyDefaults: Record<string, number | null> = {
    circle_size: beatmapDetails.circleSize,
    approach_rate: beatmapDetails.approachRate,
    overall_difficulty: beatmapDetails.overallDifficulty,
  }

  const renderModSetting = (mod: ModDefinition, setting: ModSetting) => {
    const id = `mod-${mod.acronym}-${setting.name}`
    const value = modSettings[mod.acronym]?.[setting.name] ?? ''
    const booleanValue = value || (mod.acronym === 'CL' && setting.name === 'no_slider_head_accuracy' ? 'true' : 'false')
    const resetButton = value !== '' && (
      <ResetValueButton
        label={`${mod.name} ${setting.label}`}
        onClick={() => updateSetting(mod.acronym, setting.name, '')}
      />
    )

    if (setting.type === 'number') {
      const options = NUMERIC_MOD_SETTING_OPTIONS[mod.acronym]?.[setting.name]
      const defaultValue = mod.acronym === 'DA'
        ? beatmapDifficultyDefaults[setting.name] ?? options?.defaultValue
        : options?.defaultValue

      return (
        <NumberStepper
          key={setting.name}
          id={id}
          label={setting.label}
          labelAccessory={resetButton}
          ariaLabel={`${mod.name} ${setting.label}`}
          value={value}
          onChange={next => updateSetting(mod.acronym, setting.name, next)}
          placeholder="Default"
          restrictRange
          {...options}
          defaultValue={defaultValue}
          buttonSteps={setting.name === 'speed_change' && (mod.acronym === 'DT' || mod.acronym === 'HT')
            ? { default: 0.05, alt: 0.01, shift: 0.1 }
            : options?.step === 0.1 ? { default: 0.1, shift: 1 } : undefined}
        />
      )
    }

    return (
      <div key={setting.name} className="block text-xs text-primary-l2">
        <div className="flex items-center gap-1">
          <Tooltip content={setting.label}><label htmlFor={id} className="min-w-0 truncate">{setting.label}</label></Tooltip>
          {resetButton}
        </div>
        {setting.type === 'boolean'
          ? (
            <div className="mt-1 flex h-7 items-center justify-between gap-2 rounded-md bg-primary-b3 px-2 focus-within:ring-1 focus-within:ring-inset focus-within:ring-primary-h2">
              <span className={value === '' ? 'text-primary-l2/60' : 'text-white'}>
                {value === '' ? 'Default' : value === 'true' ? 'On' : 'Off'}
              </span>
              <button
                id={id}
                type="button"
                role="switch"
                aria-checked={booleanValue === 'true'}
                aria-label={`${mod.name} ${setting.label}`}
                aria-description={value === '' ? 'Using the mod default' : undefined}
                onClick={() => updateSetting(mod.acronym, setting.name, booleanValue === 'true' ? 'false' : 'true')}
                className="inline-flex h-7 w-9 shrink-0 cursor-pointer items-center outline-none"
              >
                <span
                  aria-hidden="true"
                  className={`relative inline-flex h-[18px] w-9 items-center rounded-full border p-0.5 transition-colors duration-[240ms] ease-out motion-reduce:transition-none ${value === 'true' ? 'border-primary-h2' : 'border-primary-l2/40'}`}
                >
                  <span
                    className={`absolute inset-0 rounded-full transition-[background-color,opacity] duration-[240ms] ease-out motion-reduce:transition-none ${value === '' ? 'bg-primary-b5 opacity-0' : value === 'true' ? 'bg-primary-h2 opacity-100' : 'bg-primary-b5 opacity-100'}`}
                  />
                  <span
                    className={`relative h-3 w-3 rounded-full transition-[background-color,translate] duration-[240ms] ease-out motion-reduce:transition-none ${value === '' ? 'bg-primary-l2/50' : 'bg-white'} ${booleanValue === 'true' ? 'translate-x-[18px]' : 'translate-x-0'}`}
                  />
                </span>
              </button>
            </div>
          )
          : (
            <input
              id={id}
              type="text"
              value={value}
              onChange={event => updateSetting(mod.acronym, setting.name, event.target.value)}
              placeholder="Default"
              className="mt-1 block w-full rounded-md bg-primary-b3 px-2 py-1 text-sm text-white placeholder:text-primary-l2/60 outline-none focus:ring-1 focus:ring-primary-h2"
            />
          )}
      </div>
    )
  }

  const renderMod = (mod: ModDefinition) => {
    const customizableSettings = lazer ? getPpSettings(mod) : []
    const customized = customizableSettings.some(setting => Boolean(modSettings[mod.acronym]?.[setting.name]))
    const speedOptions = (mod.acronym === 'DT' || mod.acronym === 'HT')
      ? NUMERIC_MOD_SETTING_OPTIONS[mod.acronym]?.speed_change : undefined

    if (lazer && speedOptions?.defaultValue !== undefined && (mod.acronym === 'DT' || mod.acronym === 'HT')) {
      return (
        <QuickModToggle
          key={mod.acronym}
          mod={mod.acronym}
          name={mod.name}
          active={selectedMods.includes(mod.acronym)}
          customized={customized}
          value={modSettings[mod.acronym]?.speed_change ?? ''}
          range={{ min: speedOptions.min, max: speedOptions.max, defaultValue: speedOptions.defaultValue }}
          onToggle={toggleMod}
          onActivate={enableMod}
          onChange={(acronym, value) => updateSetting(acronym, 'speed_change', value)}
        />
      )
    }

    if (lazer && mod.acronym === 'CL' && customizableSettings.length > 0) {
      return (
        <QuickModToggle
          key={mod.acronym}
          mod="CL"
          name={mod.name}
          active={selectedMods.includes(mod.acronym)}
          customized={customized}
          value={modSettings.CL?.no_slider_head_accuracy ?? ''}
          defaultBoolean
          onToggle={toggleMod}
          onActivate={enableMod}
          onChange={(acronym, value) => updateSetting(acronym, 'no_slider_head_accuracy', value)}
        />
      )
    }

    return (
      <ModToggle
        key={mod.acronym}
        mod={mod.acronym}
        name={mod.name}
        active={selectedMods.includes(mod.acronym)}
        customizable={customizableSettings.length > 0}
        customized={customized}
        onToggle={toggleMod}
      />
    )
  }

  const renderModSlot = (acronym: string | undefined, column: number, row: number) => {
    if (acronym === 'NM') {
      return <ModToggle key="NM" mod="NM" name="No Mod" active={selectedDefinitions.length === 0} onToggle={() => setSelectedMods([])} />
    }

    const mod = acronym ? availableByAcronym.get(acronym) : undefined
    return mod ? renderMod(mod) : <span key={`${column}-${row}`} aria-hidden="true" className="h-full w-full" />
  }

  const renderInputReset = (key: InputKey, label: string) => inputValues[key] ? (
    <ResetValueButton
      label={label}
      target="Auto"
      onClick={() => setInputValues(current => {
        const next = { ...current }
        delete next[key]
        return next
      })}
    />
  ) : null

  const renderInputField = (field: InputField) => {
    const tickMaximums: Partial<Record<InputKey, number>> = {
      largeTickHits: result?.perfectState.osuLargeTickHits ?? 0,
      sliderEndHits: result?.perfectState.sliderEndHits ?? 0,
    }
    const max = result && hitFields.some(hit => hit.key === field.key)
      ? Math.max(0, result.maxJudgements - hitFields.reduce((total, hit) =>
        total + (hit.key === field.key ? 0 : Number(inputValues[hit.key] || 0)), 0))
      : field.key === 'legacyTotalScore' ? MAX_SCORE_V1 : tickMaximums[field.key] ?? Number.MAX_SAFE_INTEGER
    const defaultHits = tickMaximums[field.key]

    return (
      <NumberStepper
        key={field.key}
        id={`score-${field.key}`}
        label={field.label}
        labelAccessory={renderInputReset(field.key, field.label)}
        min={0}
        max={max}
        defaultValue={defaultHits}
        buttonSteps={field.key === 'legacyTotalScore'
          ? { default: 1_000, alt: 1, shift: 10_000 }
          : { default: 1, shift: 10 }}
        restrictRange
        value={inputValues[field.key] ?? ''}
        onChange={value => setInputValues(current => ({ ...current, [field.key]: value }))}
        placeholder="Auto"
        backgroundClassName={OSU_HIT_FIELD_COLORS[field.key]?.background}
        foregroundClassName={OSU_HIT_FIELD_COLORS[field.key]?.foreground}
        placeholderClassName={OSU_HIT_FIELD_COLORS[field.key]?.placeholder}
      />
    )
  }

  return (
    <section aria-label="Score simulator" aria-busy={calculating} className="relative flex h-[300px] w-full shrink-0 flex-col rounded-lg bg-primary-b5 p-2 text-left">
      <div className="pointer-events-none absolute inset-2 z-10">
        <LoadingPanel label="Calculating simulated score…" visible={!result && !error} className="h-full" />
      </div>
      {showCalculationIndicator && (
        <span className={`absolute top-2 ${customizeButtonPhase !== 'hidden' ? 'right-12' : 'right-2'}`}>
          <LoadingIndicator label="Calculating simulated score" />
        </span>
      )}
      {customizeButtonPhase !== 'hidden' && (
        <Tooltip content="Customize Mods" disabled={!customizeButtonAvailable} className="absolute top-2 right-2 z-30">
          <button
            type="button"
            aria-label="Customize Mods"
            aria-pressed={showModSettings}
            aria-expanded={showModSettings}
            aria-controls="mod-settings"
            aria-hidden={!customizeButtonAvailable}
            disabled={!customizeButtonAvailable}
            onClick={() => {
              setShowModSettings(current => !current)
              setSettingsSlideVersion(current => current + 1)
            }}
            className={`flex h-7 cursor-pointer items-center rounded-md px-1.5 transition-[background-color,color,filter] duration-200 hover:brightness-110 active:brightness-90 ${customizeButtonPhase === 'leaving' ? 'customize-mods-exit' : 'customize-mods-enter'} ${showModSettings ? 'bg-primary-h2 text-white' : 'bg-primary-b3 text-primary-l2'}`}
          >
            <ModSymbol />
          </button>
        </Tooltip>
      )}
      {result && (
        <>
          <div className="relative flex items-center justify-center">
            <div
              ref={modGridRef}
              role="group"
              aria-label="Score mods"
              className={`score-simulator-mods relative z-10 grid w-max grid-flow-col grid-rows-2 gap-x-1 gap-y-1 pt-0.5 pb-1 ${!lazer ? '-translate-x-px' : ''}`}
              style={{ gridTemplateColumns: `repeat(${modColumns.length}, 34px)` }}
            >
              {modColumns.flatMap((pair, column) => pair[0] && !pair[1]
                ? [<div key={`centered-${pair[0]}`} className={pair[0] === 'NF' ? 'row-span-2 -ml-1.5 self-center' : 'row-span-2 translate-x-0.5 self-center'}>{renderModSlot(pair[0], column, 0)}</div>]
                : pair.map((acronym, row) => renderModSlot(acronym, column, row)))}
            </div>
            <div ref={modExitLayerRef} inert aria-hidden="true" className="score-simulator-mods pointer-events-none absolute inset-0" />
            <div ref={modDotExitLayerRef} inert aria-hidden="true" className="pointer-events-none absolute inset-0 z-20" />
          </div>

          <div className="relative mt-4 overflow-hidden">
            {hasSettingsPanel && (
              <div
                id="mod-settings"
                inert={!showModSettings}
                aria-hidden={!showModSettings}
                className={`absolute inset-0 min-w-0 overflow-hidden motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-out ${showModSettings ? 'translate-x-0' : 'translate-x-full'}`}
              >
                <div ref={settingsScrollRef} onScroll={event => updateScrollFog(event.currentTarget)} className="settings-scroll-content relative flex h-full flex-col gap-2 overflow-y-auto">
                  {visibleModSettings.map(({ mod, phase, exitPosition }) => (
                    <div
                      key={mod.acronym}
                      ref={element => {
                        if (element) settingsSectionRefs.current.set(mod.acronym, element)
                        else settingsSectionRefs.current.delete(mod.acronym)
                      }}
                      className={`settings-section ${phase === 'leaving' ? 'settings-section-leaving' : ''}`}
                      style={phase === 'leaving' ? { top: exitPosition?.top, left: exitPosition?.left, width: exitPosition?.width } : undefined}
                    >
                      <fieldset inert={phase === 'leaving'} className={`min-w-0 ${phase === 'entering' ? 'settings-section-enter' : phase === 'leaving' ? 'settings-section-exit' : ''}`}>
                        <legend className="sr-only">{mod.name} settings</legend>
                        <div className="relative flex items-center gap-2 py-1">
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute top-1/2 right-0 left-[1.0714rem] h-6 -translate-y-1/2"
                            style={{ backgroundImage: `linear-gradient(to right, ${getModColors(mod.acronym).background}30, transparent)` }}
                          />
                          <span aria-hidden="true" className="flex items-center"><ModBadge mod={mod.acronym} className="h-6" /></span>
                          <span className="text-xs font-semibold">{mod.name} settings</span>
                        </div>
                        <div className="grid grid-cols-2 gap-2 py-1.5">
                          {mod.settings.map(setting => renderModSetting(mod, setting))}
                        </div>
                      </fieldset>
                    </div>
                  ))}
                </div>
                <span aria-hidden="true" className={`settings-scroll-fog settings-scroll-fog-top ${scrollFog.top ? 'opacity-100' : 'opacity-0'}`} />
                <span aria-hidden="true" className={`settings-scroll-fog settings-scroll-fog-bottom ${scrollFog.bottom ? 'opacity-100' : 'opacity-0'}`} />
              </div>
            )}
            <div
              inert={showModSettings}
              aria-hidden={showModSettings}
              className={`min-w-0 motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-out ${showModSettings ? '-translate-x-full' : 'translate-x-0'}`}
            >
              <div className="space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <NumberStepper
                    id="score-combo"
                    label="Combo"
                    labelAccessory={renderInputReset('combo', 'Combo')}
                    labelAction={{
                      label: 'Max',
                      title: `Set combo to maximum (${ppFormatter.format(result.maxCombo)})`,
                      onClick: () => setInputValues(current => ({ ...current, combo: String(result.maxCombo) })),
                    }}
                    ariaLabel="combo"
                    min={0}
                    max={result.maxCombo}
                    buttonSteps={{ default: 1, shift: 10 }}
                    restrictRange
                    defaultValue={result.state.maxCombo}
                    value={inputValues.combo ?? ''}
                    onChange={value => setInputValues(current => ({ ...current, combo: value }))}
                    placeholder="Auto"
                  />
                  <NumberStepper
                    id="score-accuracy"
                    label="Accuracy (%)"
                    labelAccessory={renderInputReset('accuracy', 'Accuracy (%)')}
                    ariaLabel="accuracy"
                    min={0}
                    max={100}
                    step={0.1}
                    buttonSteps={{ default: 0.1, alt: 0.01, shift: 1 }}
                    allowAnyStep
                    restrictRange
                    defaultValue={100}
                    value={inputValues.accuracy ?? ''}
                    onChange={value => setInputValues(current => ({ ...current, accuracy: value }))}
                    placeholder="Auto"
                  />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {hitFields.map(renderInputField)}
                </div>
                {supplementalFields.length > 0 && (
                  <div className={`grid gap-2 ${lazer ? 'grid-cols-2' : 'grid-cols-1'}`}>
                    {supplementalFields.map(renderInputField)}
                  </div>
                )}
              </div>
            </div>
            {settingsSlideVersion > 0 && <span key={settingsSlideVersion} aria-hidden="true" className="settings-horizontal-fog" />}
          </div>
        </>
      )}
      <div className="relative mt-auto w-full pt-2">
        <div className={`absolute inset-x-0 bottom-0 z-10 h-11 ${error ? '' : 'pointer-events-none'}`}>
          <ErrorNotice
            visible={Boolean(error)}
            title={error?.title ?? ''}
            description={error?.description ?? ''}
            action={error?.action ? { kind: error.action, onClick: recoverSimulation } : undefined}
          />
        </div>
        {!error && result && calculatedType && (
          <div
            className={`py-1 text-base tabular-nums ${calculatedType === scoreType ? (hasRevealedResult.current ? '' : 'result-reveal') : 'opacity-60'}`}
          >
            <div className="flex items-center justify-center gap-3">
              <StarRatingBadge stars={result.stars} />
              <GradeSprite grade={result.grade} silver={result.silverGrade} scoreType={calculatedType} />
              <strong className="whitespace-nowrap"><AnimatedNumber value={result.accuracy * 100} formatter={accuracyFormatter} suffix="%" highlight /></strong>
              <span className="inline-flex items-center gap-1">
                <strong className="whitespace-nowrap"><AnimatedNumber value={result.pp} formatter={simulatedPpFormatter} suffix="pp" highlight /></strong>
                <Tooltip content={copyStatus === 'copied' ? 'Copied score summary' : copyStatus === 'failed' ? 'Could not copy score summary' : 'Copy score summary'}>
                  <button
                    type="button"
                    aria-label={copyStatus === 'copied' ? 'Score summary copied' : 'Copy score summary'}
                    disabled={calculatedType !== scoreType || calculating}
                    onClick={() => void copyScoreSummary()}
                    className={EXPORT_BUTTON_CLASS}
                  >
                    {copyStatus === 'copied'
                      ? <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4 text-primary-h2"><path d="m5 12 4 4L19 6" /></svg>
                      : <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4"><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" /></svg>}
                  </button>
                </Tooltip>
                <Tooltip content={imageStatus === 'working' ? 'Creating score PNG…' : imageStatus === 'downloaded' ? 'Score PNG download started' : imageStatus === 'downloaded-no-cover' ? 'Score PNG download started (without beatmap cover)' : imageStatus === 'failed' ? 'Could not create the score PNG' : 'Download score PNG'}>
                  <button
                    type="button"
                    aria-label={imageStatus === 'working' ? 'Creating score PNG' : 'Download score PNG'}
                    disabled={calculatedType !== scoreType || calculating || imageStatus === 'working'}
                    onClick={() => void downloadScoreImage()}
                    className={EXPORT_BUTTON_CLASS}
                  >
                    {imageStatus === 'downloaded' || imageStatus === 'downloaded-no-cover'
                      ? <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4 text-primary-h2"><path d="m5 12 4 4L19 6" /></svg>
                      : <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4"><rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="8.5" cy="9" r="1.5" /><path d="m3 17 5-5 4 4 3-3 6 6" /></svg>}
                  </button>
                </Tooltip>
              </span>
              <PpLossBadge
                visible={Math.round(result.ppLoss * 100) > 0}
                loss={result.ppLoss}
                fcPp={result.fcPp}
                formatter={simulatedPpFormatter}
              />
            </div>
          </div>
        )}
      </div>
    </section>
  )
})

export default ScoreSimulator
