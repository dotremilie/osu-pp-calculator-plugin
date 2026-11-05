import { useEffect, useMemo, useRef, useState } from 'react'
import { getBeatmapDetailsFromText, getBeatmapIdFromUrl, getBeatmapText } from './beatmap'
import BeatmapMetrics from './BeatmapMetrics'
import MetricValue from './MetricValue'
import ModBadge from './ModBadge'
import ModToggle from './ModToggle'
import LoadingIndicator from './LoadingIndicator'
import LoadingPanel from './LoadingPanel'
import AnimatedNumber from './AnimatedNumber'
import ErrorNotice from './ErrorNotice'
import StarRatingBadge from './StarRatingBadge'
import ScoreSimulator from './ScoreSimulator'
import Tooltip from './Tooltip'
import { createPpFormatter } from './ppFormat'
import type { ScoreSimulatorHandle } from './ScoreSimulator'
import { createDebugError, installDebugErrorCommands, onDebugError } from './debugErrors'
import { calculateCommonFc } from './pp'
import useDelayedBusy from './useDelayedBusy'
import type { ToggleMod } from './ModToggle'
import type { FcResult, ModdedBeatmapStats } from './pp'
import { readBeatmapState, readSavedState, saveBeatmapState, saveScoreType } from './savedState'
import type { ScoreType, TopMods } from './savedState'

const DEVELOPMENT_BEATMAP_URL = 'https://osu.ppy.sh/beatmapsets/357466#osu/787430'
const ppFormatter = createPpFormatter(0)
const formatDifficultyValue = (value: number | null): string => value === null ? '' : String(Number(value.toFixed(1)))
const difficultyFormatter = { format: formatDifficultyValue }

type BeatmapState =
  | { status: 'checking' | 'unavailable' }
  | { status: 'loading' | 'calculating'; beatmapId: string }
  | { status: 'error'; beatmapId?: string; source: 'tab' | 'loading' | 'calculation'; retryable: boolean; message?: string }
  | { status: 'loaded'; beatmapId: string; scoreType: ScoreType; results: Record<string, FcResult> }

const MOD_SETS = ['', 'HD', 'HR', 'HDHR', 'DT', 'DTHD', 'DTHR', 'DTHDHR'] as const
const MOD_ORDER = ['DT', 'HD', 'HR'] as const

const FC_ROWS = [
  { id: 'nm', label: 'NM', baseMods: [], optionalMods: ['HD'] },
  { id: 'hr', label: 'HR', baseMods: ['HR'], optionalMods: ['HD'] },
  { id: 'dt', label: 'DT', baseMods: ['DT'], optionalMods: ['HD', 'HR'] },
] as const

type RowId = (typeof FC_ROWS)[number]['id']
type SelectedMods = TopMods

function isRetryableOverallError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : ''
  const status = /Beatmap request failed with (\d+)/.exec(message)
  if (status) return Number(status[1]) >= 500 || status[1] === '408' || status[1] === '429'
  return !/too suspicious|could not determine the maximum score state|only osu!standard/i.test(message)
}

function BeatmapStatValue({ label, original, modded }: { label: string; original: number | null; modded?: number }) {
  const value = modded ?? original
  const change = original === null || value === null
    ? 0 : Math.sign(Number(value.toFixed(1)) - Number(original.toFixed(1)))

  return (
    <>
      <span>{label}</span>
      <MetricValue change={change} original={formatDifficultyValue(original)} className="justify-end">
        {value === null ? '' : <AnimatedNumber value={value} formatter={difficultyFormatter} />}
      </MetricValue>
    </>
  )
}

function App() {
  const [beatmap, setBeatmap] = useState<BeatmapState>({ status: 'checking' })
  const [beatmapData, setBeatmapData] = useState<{ beatmapId: string; text: string } | null>(null)
  const [scoreType, setScoreType] = useState<ScoreType>(() => readSavedState().scoreType)
  const [selectedMods, setSelectedMods] = useState<SelectedMods>({ nm: [], hr: [], dt: [] })
  const [moddedStats, setModdedStats] = useState<ModdedBeatmapStats | null>(null)
  const [loadAttempt, setLoadAttempt] = useState(0)
  const [calculationAttempt, setCalculationAttempt] = useState(0)
  const hasRevealedResults = useRef(false)
  const pendingLoadError = useRef<Error | null>(null)
  const pendingCalculationError = useRef<Error | null>(null)
  const resultCache = useRef<{ text: string; byScoreType: Partial<Record<ScoreType, Record<string, FcResult>>> } | null>(null)
  const scoreSimulatorRef = useRef<ScoreSimulatorHandle>(null)
  const beatmapDetails = useMemo(() => beatmapData ? getBeatmapDetailsFromText(beatmapData.text) : null, [beatmapData])
  const titleIsShorter = beatmapDetails ? beatmapDetails.title.length <= beatmapDetails.artist.length : true
  const compactAttribution = beatmapDetails ? beatmapDetails.version.length > 24 && beatmapDetails.creator.length > 10 : false
  const initialLoading = beatmap.status === 'checking' || beatmap.status === 'loading'
  const showCalculationIndicator = useDelayedBusy(beatmap.status === 'calculating')
  const cache = resultCache.current
  const cachedResults = cache && cache.text === beatmapData?.text ? cache.byScoreType : null
  const currentResults = cachedResults?.[scoreType]
  const previousResults = cachedResults?.[scoreType === 'lazer' ? 'stable' : 'lazer']
  const resultsPending = beatmap.status === 'calculating' || (beatmap.status === 'loaded' && beatmap.scoreType !== scoreType)
  const displayedResults = beatmap.status === 'loaded' && beatmap.scoreType === scoreType
    ? beatmap.results
    : resultsPending ? currentResults ?? previousResults : null
  const displayingPreviousResults = resultsPending && !currentResults && Boolean(previousResults)

  useEffect(() => {
    if (beatmap.status === 'loaded' && beatmap.scoreType === scoreType) hasRevealedResults.current = true
  }, [beatmap, scoreType])

  useEffect(() => {
    setModdedStats(null)
  }, [beatmapData, scoreType])

  useEffect(() => { saveScoreType(scoreType) }, [scoreType])
  useEffect(() => {
    if (beatmapData) saveBeatmapState(beatmapData.beatmapId, { topMods: selectedMods })
  }, [beatmapData, selectedMods])

  useEffect(installDebugErrorCommands, [])

  useEffect(() => onDebugError(kind => {
    if (kind === 'beatmap-not-found' || kind === 'beatmap-server-error') {
      pendingLoadError.current = createDebugError(kind)
      setBeatmap({ status: 'checking' })
      setLoadAttempt(current => current + 1)
    } else if ((kind === 'invalid-beatmap' || kind === 'pp-calculation-failed') && beatmapData) {
      pendingCalculationError.current = createDebugError(kind)
      setCalculationAttempt(current => current + 1)
    }
  }), [beatmapData])

  const toggleMod = (rowId: RowId, mod: ToggleMod) => {
    setSelectedMods(current => ({
      ...current,
      [rowId]: current[rowId].includes(mod)
        ? current[rowId].filter(selected => selected !== mod)
        : [...current[rowId], mod],
    }))
  }

  useEffect(() => {
    let active = true

    const loadActiveBeatmap = async () => {
      const beatmapId = import.meta.env.VITE_USE_SAMPLE_BEATMAP === 'true'
        ? getBeatmapIdFromUrl(DEVELOPMENT_BEATMAP_URL)
        : await getActiveTabBeatmapId()

      if (!active) {
        return
      }

      if (!beatmapId) {
        setBeatmap({ status: 'unavailable' })
        return
      }

      setBeatmap({ status: 'loading', beatmapId })

      try {
        if (pendingLoadError.current) {
          const error = pendingLoadError.current
          pendingLoadError.current = null
          throw error
        }
        const text = await getBeatmapText(beatmapId)

        if (!active) {
          return
        }

        setSelectedMods(readBeatmapState(beatmapId).topMods)
        setBeatmapData({ beatmapId, text })
      } catch (error) {
        console.error('Failed to load beatmap', error)

        if (active) {
          setBeatmap({ status: 'error', beatmapId, source: 'loading', retryable: isRetryableOverallError(error) })
        }
      }
    }

    void loadActiveBeatmap().catch(error => {
      console.error('Failed to check active tab', error)

      if (active) {
        setBeatmap({ status: 'error', source: 'tab', retryable: true })
      }
    })

    return () => {
      active = false
    }
  }, [loadAttempt])

  useEffect(() => {
    if (!beatmapData) {
      return
    }

    let active = true
    const { beatmapId, text } = beatmapData

    if (resultCache.current?.text !== text) {
      resultCache.current = { text, byScoreType: {} }
    }

    const cachedResults = resultCache.current.byScoreType[scoreType]

    if (cachedResults && !pendingCalculationError.current) {
      setBeatmap({ status: 'loaded', beatmapId, scoreType, results: cachedResults })
      return
    }

    setBeatmap({ status: 'calculating', beatmapId })

    const calculate = async () => {
      try {
        if (!active) {
          return
        }

        if (pendingCalculationError.current) {
          const error = pendingCalculationError.current
          pendingCalculationError.current = null
          throw error
        }
        const calculated = await calculateCommonFc(text, scoreType === 'lazer', [...MOD_SETS])
        const results = Object.fromEntries(MOD_SETS.map((mods, index) => [mods, calculated[index]])) as Record<string, FcResult>

        if (resultCache.current?.text === text) {
          resultCache.current.byScoreType[scoreType] = results
        }

        if (active) {
          setBeatmap({ status: 'loaded', beatmapId, scoreType, results })
        }
      } catch (error) {
        console.error('Failed to calculate beatmap', error)

        if (active) {
          setBeatmap({ status: 'error', beatmapId, source: 'calculation', retryable: isRetryableOverallError(error), message: error instanceof Error ? error.message : undefined })
        }
      }
    }

    void calculate()

    return () => {
      active = false
    }
  }, [beatmapData, scoreType, calculationAttempt])

  const retryOverall = () => {
    if (beatmap.status === 'error' && beatmap.source === 'calculation') {
      setBeatmap({ status: 'calculating', beatmapId: beatmap.beatmapId ?? beatmapData?.beatmapId ?? '' })
      setCalculationAttempt(current => current + 1)
    } else {
      setBeatmap({ status: 'checking' })
      setLoadAttempt(current => current + 1)
    }
  }

  const showLoadingPanel = initialLoading || (beatmap.status === 'calculating' && !displayedResults)
  const loadingLabel = beatmap.status === 'checking' ? 'Finding beatmap…'
    : beatmap.status === 'loading' ? 'Loading beatmap…' : 'Calculating PP…'
  const overallError = beatmap.status === 'error'
  const showOverallError = overallError || beatmap.status === 'unavailable'
  const overallTitle = beatmap.status === 'unavailable' ? 'No beatmap open'
    : overallError && beatmap.source === 'tab' ? "Couldn't check the current tab"
      : overallError && beatmap.source === 'loading' ? "Couldn't load the beatmap"
        : overallError && !beatmap.retryable ? 'Beatmap cannot be calculated' : "Couldn't calculate PP"
  const overallDescription = beatmap.status === 'unavailable' ? 'Open an osu! beatmap page, then try again.'
    : overallError && beatmap.source === 'tab' ? 'The current tab could not be read. Please try again.'
      : overallError && beatmap.source === 'loading' && !beatmap.retryable ? 'This beatmap file could not be found or is unavailable.'
        : overallError && beatmap.source === 'loading' ? 'The beatmap file could not be loaded right now. Check your connection and try again.'
          : overallError && /only osu!standard/i.test(beatmap.message ?? '') ? 'osu-pp-standard currently supports osu!standard beatmaps only.'
            : overallError && !beatmap.retryable ? 'This beatmap could not be calculated reliably.'
            : 'The beatmap loaded, but PP could not be calculated right now. Please try again.'

  return (
    <main className="relative flex h-[600px] w-[520px] flex-col items-center justify-start gap-2 overflow-y-auto p-2 text-center">
      <div className="pointer-events-none absolute inset-2 z-20">
        <LoadingPanel label={loadingLabel} visible={showLoadingPanel} className="h-full" />
      </div>
      <div className={`absolute inset-2 z-20 ${showOverallError ? '' : 'pointer-events-none'}`}>
        <ErrorNotice
          visible={showOverallError}
          panel
          neutral={beatmap.status === 'unavailable'}
          title={overallTitle}
          description={overallDescription}
          action={beatmap.status === 'unavailable' || (overallError && beatmap.retryable)
            ? { kind: 'retry', onClick: retryOverall } : undefined}
        />
      </div>
      {!showLoadingPanel && !overallError && beatmap.status !== 'unavailable' && <>
      <header className="relative flex h-[100px] w-full shrink-0 items-center overflow-hidden rounded-lg bg-primary-b5 px-2">
        {beatmapDetails?.beatmapSetId && (
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-cover bg-center"
            style={{ backgroundImage: `url('https://assets.ppy.sh/beatmaps/${beatmapDetails.beatmapSetId}/covers/cover@2x.jpg')` }}
          />
        )}
        <div aria-hidden="true" className="absolute inset-0 bg-black/50" />
        <div className="relative flex h-full w-full items-center justify-between gap-3 text-left drop-shadow-md">
          {beatmapDetails && (
            <div className="flex h-full min-w-0 flex-1 flex-col py-2">
              <div className="flex min-w-0 items-baseline gap-1.5 overflow-hidden">
                <Tooltip content={beatmapDetails.title} className={titleIsShorter ? 'max-w-1/2 shrink-0' : ''}>
                  <h1 className="min-w-0 truncate text-xl font-bold">{beatmapDetails.title}</h1>
                </Tooltip>
                <Tooltip content={beatmapDetails.artist} className={titleIsShorter ? '' : 'max-w-1/2 shrink-0'}>
                  <span className="min-w-0 truncate text-base">{beatmapDetails.artist}</span>
                </Tooltip>
              </div>
              <div className="flex min-w-0 items-baseline gap-1.5 overflow-hidden text-sm">
                <Tooltip content={beatmapDetails.version}>
                  <span className="min-w-0 truncate font-bold">{beatmapDetails.version}</span>
                </Tooltip>
                <span className="shrink-0 text-primary-l2">{compactAttribution ? 'by' : 'mapped by'}</span>
                <span className="shrink-0 whitespace-nowrap">{beatmapDetails.creator}</span>
              </div>
              <BeatmapMetrics details={beatmapDetails} clockRate={moddedStats?.clockRate ?? 1} />
            </div>
          )}
          <div className="ml-auto flex h-full w-[136px] shrink-0 flex-col gap-2 py-2">
            {beatmapDetails && (
              <div className="grid flex-1 grid-cols-[auto_minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-x-1.5 rounded-md bg-primary-b5/80 px-2 py-2 text-xs leading-[14px]">
                <BeatmapStatValue label="CS" original={beatmapDetails.circleSize} modded={moddedStats?.circleSize} />
                <BeatmapStatValue label="AR" original={beatmapDetails.approachRate} modded={moddedStats?.approachRate} />
                <BeatmapStatValue label="OD" original={beatmapDetails.overallDifficulty} modded={moddedStats?.overallDifficulty} />
                <BeatmapStatValue label="HP" original={beatmapDetails.drainRate} modded={moddedStats?.drainRate} />
              </div>
            )}
            <button
              type="button"
              role="switch"
              aria-label="Lazer score mode"
              aria-checked={scoreType === 'lazer'}
              onClick={() => {
                scoreSimulatorRef.current?.captureModGrid()
                setScoreType(current => current === 'lazer' ? 'stable' : 'lazer')
              }}
              className="group relative grid w-full cursor-pointer grid-cols-2 gap-0.5 rounded-md bg-primary-b5/80 p-1 text-sm leading-4 font-bold"
            >
              <span
                aria-hidden="true"
                className="pointer-events-none col-start-1 row-start-1 rounded-md bg-primary-h2 transition-[transform,scale] duration-200 ease-out group-active:scale-95 motion-reduce:transition-none"
                style={{ transform: scoreType === 'lazer' ? 'translateX(calc(100% + 2px))' : 'translateX(0)' }}
              />
              {(['stable', 'lazer'] as const).map(type => (
                <span
                  key={type}
                  aria-hidden="true"
                  className={`relative z-10 row-start-1 min-w-0 rounded-sm px-1 py-1 ${type === 'stable' ? 'col-start-1' : 'col-start-2'} ${scoreType === type ? 'text-white' : 'text-primary-l2'}`}
                >
                  {type === 'stable' ? 'Stable' : 'Lazer'}
                </span>
              ))}
            </button>
          </div>
        </div>
      </header>
      {displayedResults && (
        <section aria-label="Common full combo PP" aria-busy={beatmap.status === 'calculating'} className="w-full rounded-lg bg-primary-b5 p-2">
          <div className="grid grid-cols-[9.5rem_4.5rem_repeat(3,minmax(0,1fr))] items-center gap-x-2 gap-y-1 text-right tabular-nums">
            <span className="flex items-center pl-2">{showCalculationIndicator && <LoadingIndicator label="Calculating full combo PP" />}</span>
            <span />
            <div className="col-span-3 grid grid-cols-3 gap-x-2 pb-1 pr-2 text-sm text-primary-l2">
              <span>100%</span>
              <span>99%</span>
              <span>98%</span>
            </div>
            {FC_ROWS.map(row => {
              const mods = [...row.baseMods, ...row.optionalMods.filter(mod => selectedMods[row.id].includes(mod))]
                .sort((left, right) => MOD_ORDER.indexOf(left) - MOD_ORDER.indexOf(right))
                .join('')
              const result = displayedResults[mods]
              if (!result) throw new Error(`Missing full combo PP result for ${mods || 'NM'}`)

              return (
                <div key={row.id} className="col-span-5 grid grid-cols-subgrid items-center rounded-lg bg-primary-b3/50 py-0.5">
                  <div role="group" aria-label={`${row.label} mods`} className="flex items-center gap-0.5 pl-2 text-left">
                    <ModBadge
                      mod={row.label}
                      className={`h-6 transition-[filter,opacity,scale] duration-200 ease-out motion-reduce:transition-none ${row.id === 'nm' && selectedMods.nm.includes('HD') ? 'scale-[.94] grayscale brightness-[.7] opacity-80' : ''}`}
                    />
                    {row.optionalMods.map(mod => (
                      <ModToggle
                        key={mod}
                        mod={mod}
                        active={selectedMods[row.id].includes(mod)}
                        onToggle={selectedMod => toggleMod(row.id, selectedMod)}
                      />
                    ))}
                  </div>
                  <span className={`flex justify-end ${displayingPreviousResults ? 'opacity-60' : ''}`}><StarRatingBadge stars={result.stars} /></span>
                  <div
                    className={`col-span-3 grid grid-cols-3 gap-x-2 pr-2 text-sm font-semibold ${!displayingPreviousResults && !hasRevealedResults.current ? 'result-reveal' : ''} ${displayingPreviousResults ? 'opacity-60' : ''}`}
                  >
                    {[result.pp100, result.pp99, result.pp98].map((pp, index) => (
                      <Tooltip key={index} className="justify-end" content={`${ppFormatter.formatFull(pp)}pp`}>
                        <AnimatedNumber value={pp} formatter={ppFormatter} />
                      </Tooltip>
                    ))}
                  </div>
                </div>
              )
            })}
          </div>
        </section>
      )}
      {displayedResults && beatmapData && beatmapDetails && <ScoreSimulator ref={scoreSimulatorRef} key={beatmapData.beatmapId} beatmapId={beatmapData.beatmapId} initialState={readBeatmapState(beatmapData.beatmapId).simulator} beatmapText={beatmapData.text} beatmapDetails={beatmapDetails} scoreType={scoreType} onBeatmapStatsChange={setModdedStats} />}
      </>}
    </main>
  )
}

async function getActiveTabBeatmapId(): Promise<string | null> {
  const { default: browser } = await import('webextension-polyfill')
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true })
  return getBeatmapIdFromUrl(tab?.url)
}

export default App
