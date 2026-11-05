import { useEffect, useMemo, useRef, useState } from 'react'
import { getBeatmapDetailsFromText, getBeatmapIdFromUrl, getBeatmapText } from './beatmap'
import ModBadge from './ModBadge'
import ModToggle from './ModToggle'
import StarRatingBadge from './StarRatingBadge'
import ScoreSimulator from './ScoreSimulator'
import { calculateCommonFc } from './pp'
import type { ToggleMod } from './ModToggle'
import type { FcResult } from './pp'

const DEVELOPMENT_BEATMAP_URL = 'https://osu.ppy.sh/beatmapsets/1117851#osu/2335100'
const ppFormatter = new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 })
const formatDifficultyValue = (value: number | null): string => value === null ? '' : String(Number(value.toFixed(1)))

type BeatmapState =
  | { status: 'checking' | 'unavailable' }
  | { status: 'loading' | 'calculating' | 'error'; beatmapId: string }
  | { status: 'loaded'; beatmapId: string; scoreType: ScoreType; results: Record<string, FcResult> }

type ScoreType = 'stable' | 'lazer'

const MOD_SETS = ['', 'HD', 'HR', 'HDHR', 'DT', 'DTHD', 'DTHR', 'DTHDHR'] as const

const FC_ROWS = [
  { id: 'nm', label: 'NM', baseMods: [], optionalMods: ['HD'] },
  { id: 'hr', label: 'HR', baseMods: ['HR'], optionalMods: ['HD'] },
  { id: 'dt', label: 'DT', baseMods: ['DT'], optionalMods: ['HD', 'HR'] },
] as const

type RowId = (typeof FC_ROWS)[number]['id']
type SelectedMods = Record<RowId, ToggleMod[]>

function App() {
  const [beatmap, setBeatmap] = useState<BeatmapState>({ status: 'checking' })
  const [beatmapData, setBeatmapData] = useState<{ beatmapId: string; text: string } | null>(null)
  const [scoreType, setScoreType] = useState<ScoreType>('lazer')
  const [selectedMods, setSelectedMods] = useState<SelectedMods>({ nm: [], hr: [], dt: [] })
  const resultCache = useRef<{ text: string; byScoreType: Partial<Record<ScoreType, Record<string, FcResult>>> } | null>(null)
  const beatmapDetails = useMemo(() => beatmapData ? getBeatmapDetailsFromText(beatmapData.text) : null, [beatmapData])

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
        const text = await getBeatmapText(beatmapId)

        if (!active) {
          return
        }

        setBeatmapData({ beatmapId, text })
      } catch (error) {
        console.error('Failed to load beatmap', error)

        if (active) {
          setBeatmap({ status: 'error', beatmapId })
        }
      }
    }

    void loadActiveBeatmap().catch(error => {
      console.error('Failed to check active tab', error)

      if (active) {
        setBeatmap({ status: 'unavailable' })
      }
    })

    return () => {
      active = false
    }
  }, [])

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

    if (cachedResults) {
      setBeatmap({ status: 'loaded', beatmapId, scoreType, results: cachedResults })
      return
    }

    setBeatmap({ status: 'calculating', beatmapId })

    const calculate = async () => {
      try {
        if (!active) {
          return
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
          setBeatmap({ status: 'error', beatmapId })
        }
      }
    }

    void calculate()

    return () => {
      active = false
    }
  }, [beatmapData, scoreType])

  return (
    <main className="flex h-[600px] w-[520px] flex-col items-center justify-start gap-2 overflow-y-auto p-3 text-center">
      <header className="relative flex h-20 w-full shrink-0 items-center overflow-hidden rounded-lg bg-primary-b5 px-2">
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
            <div className="flex min-w-0 flex-1 flex-col">
              <div className="flex min-w-0 items-baseline gap-1.5 overflow-hidden">
                <h1 className="min-w-0 truncate text-lg font-bold">{beatmapDetails.title}</h1>
                <span className="min-w-0 truncate text-sm">{beatmapDetails.artist}</span>
              </div>
              <div className="flex min-w-0 items-baseline gap-1.5 overflow-hidden text-xs">
                <span className="min-w-0 truncate font-bold">{beatmapDetails.version}</span>
                <span className="shrink-0 text-primary-l2">mapped by</span>
                <span className="min-w-0 truncate">{beatmapDetails.creator}</span>
              </div>
            </div>
          )}
          <div className="ml-auto flex h-full w-32 shrink-0 flex-col gap-1 py-1">
            {beatmapDetails && (
              <div className="grid flex-1 grid-cols-[auto_minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-x-1.5 rounded-md bg-primary-b5/80 px-2 py-1 text-xs leading-4">
                <span>CS</span><span className="text-right font-bold">{formatDifficultyValue(beatmapDetails.circleSize)}</span>
                <span>AR</span><span className="text-right font-bold">{formatDifficultyValue(beatmapDetails.approachRate)}</span>
                <span>OD</span><span className="text-right font-bold">{formatDifficultyValue(beatmapDetails.overallDifficulty)}</span>
                <span>HP</span><span className="text-right font-bold">{formatDifficultyValue(beatmapDetails.drainRate)}</span>
              </div>
            )}
            <div role="group" aria-label="Score type" className="flex w-full gap-0.5 rounded-sm bg-primary-b5/80 p-0.5">
              {(['stable', 'lazer'] as const).map(type => (
                <button
                  key={type}
                  type="button"
                  aria-pressed={scoreType === type}
                  onClick={() => setScoreType(type)}
                  className={`min-w-0 flex-1 cursor-pointer rounded-sm px-1 py-0.5 text-xs font-bold transition-colors duration-200 active:scale-95 ${scoreType === type ? 'bg-primary-h2 text-white' : 'text-primary-l2 hover:bg-primary-b3 hover:text-white'}`}
                >
                  {type === 'stable' ? 'Stable' : 'Lazer'}
                </button>
              ))}
            </div>
          </div>
        </div>
      </header>
      {beatmap.status === 'checking' && <p>Checking this page...</p>}
      {beatmap.status === 'unavailable' && <p>Open an osu! beatmap page.</p>}
      {beatmap.status === 'loading' && <p>Loading beatmap #{beatmap.beatmapId}...</p>}
      {beatmap.status === 'error' && <p>Couldn't load or calculate beatmap #{beatmap.beatmapId}.</p>}
      {beatmapData && (
        <section aria-label="Common full combo PP" aria-busy={beatmap.status === 'calculating'} className="w-full rounded-lg bg-primary-b5 p-2">
          <div className="grid grid-cols-[9.5rem_4.5rem_repeat(3,minmax(0,1fr))] items-center gap-x-2 gap-y-1 text-right tabular-nums">
            <span />
            <span />
            <div className="col-span-3 grid grid-cols-3 gap-x-2 pr-2 text-xs text-primary-l2">
              <span>100%</span>
              <span>99%</span>
              <span>98%</span>
            </div>
            {FC_ROWS.map(row => {
              const mods = [...row.baseMods, ...row.optionalMods.filter(mod => selectedMods[row.id].includes(mod))].join('')
              const result = beatmap.status === 'loaded' && beatmap.scoreType === scoreType
                ? beatmap.results[mods]
                : null

              return (
                <div key={row.id} className="col-span-5 grid grid-cols-subgrid items-center rounded-lg bg-primary-b3/50 py-0.5">
                  <div role="group" aria-label={`${row.label} mods`} className="flex items-center gap-0.5 pl-2 text-left">
                    <ModBadge mod={row.label} className="h-6" />
                    {row.optionalMods.map(mod => (
                      <ModToggle
                        key={mod}
                        mod={mod}
                        active={selectedMods[row.id].includes(mod)}
                        onToggle={selectedMod => toggleMod(row.id, selectedMod)}
                      />
                    ))}
                  </div>
                  <span className="flex justify-end">{result ? <StarRatingBadge stars={result.stars} /> : '—'}</span>
                  <div className="col-span-3 grid grid-cols-3 gap-x-2 pr-2 text-sm font-semibold">
                    <span>{result ? ppFormatter.format(result.pp100) : '—'}</span>
                    <span>{result ? ppFormatter.format(result.pp99) : '—'}</span>
                    <span>{result ? ppFormatter.format(result.pp98) : '—'}</span>
                  </div>
                </div>
              )
            })}
          </div>
        </section>
      )}
      {beatmapData && <ScoreSimulator key={beatmapData.beatmapId} beatmapText={beatmapData.text} scoreType={scoreType} />}
    </main>
  )
}

async function getActiveTabBeatmapId(): Promise<string | null> {
  const { default: browser } = await import('webextension-polyfill')
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true })
  return getBeatmapIdFromUrl(tab?.url)
}

export default App
