import { useEffect, useState } from 'react'
import GradeSprite from './GradeSprite'
import ModToggle from './ModToggle'
import NumberStepper from './NumberStepper'
import StarRatingBadge from './StarRatingBadge'
import { getAvailableMods, isCompatible } from './mods'
import type { ModDefinition, ModSetting, SelectedMod } from './mods'
import { simulateScore } from './pp'
import type { ScoreInput, SimulatedScore } from './pp'

type ScoreType = 'stable' | 'lazer'
type InputKey = keyof ScoreInput
type InputValues = Partial<Record<InputKey, string>>
type ModSettings = Record<string, Record<string, string>>

interface InputField {
  key: InputKey
  label: string
}

const INTEGER_MOD_SETTINGS = new Set(['retries', 'seed', 'hidden_combo_count', 'max_size_combo_count', 'mute_combo_count'])
const SPEED_INCREASE_RANGE = { min: 1.01, max: 2, step: 0.01, defaultValue: 1.5 }
const OSU_MOD_COLUMNS = [
  ['NM', 'DA'], ['EZ', 'HR'], ['HT', 'DT'], ['TC', 'HD'], ['FL', 'BL'],
  ['RX', 'AP'], ['MR', 'SO'], ['CL', 'TD'],
] as const
const ORDERED_OSU_MODS = new Set<string>(OSU_MOD_COLUMNS.flat())
const ppFormatter = new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 })
const accuracyFormatter = new Intl.NumberFormat(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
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

const HIT_FIELDS: Record<number, InputField[]> = {
  0: [
    { key: 'n100', label: '100' }, { key: 'n50', label: '50' },
    { key: 'misses', label: 'Misses' },
  ],
  1: [
    { key: 'n300', label: 'Great (300)' }, { key: 'n100', label: 'Good (100)' },
    { key: 'misses', label: 'Misses' },
  ],
  2: [
    { key: 'n300', label: 'Fruits' }, { key: 'n100', label: 'Droplets' },
    { key: 'n50', label: 'Tiny droplets' }, { key: 'nKatu', label: 'Tiny misses' },
    { key: 'misses', label: 'Misses' },
  ],
  3: [
    { key: 'nGeki', label: '320' }, { key: 'n300', label: '300' },
    { key: 'nKatu', label: '200' }, { key: 'n100', label: '100' },
    { key: 'n50', label: '50' }, { key: 'misses', label: 'Misses' },
  ],
}

const LAZER_OSU_FIELDS: InputField[] = [
  { key: 'largeTickHits', label: 'Large ticks hit' },
  { key: 'smallTickHits', label: 'Small ticks hit' },
  { key: 'sliderEndHits', label: 'Slider ends hit' },
]
const STABLE_OSU_FIELDS: InputField[] = [{ key: 'legacyTotalScore', label: 'ScoreV1 score' }]

function isSpeedIncreaseSetting(mod: ModDefinition, setting: ModSetting): boolean {
  return (mod.acronym === 'DT' || mod.acronym === 'NC') && setting.name === 'speed_change'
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

    input[key] = value
  }

  return input
}

function parseMods(definitions: ModDefinition[], settings: ModSettings): SelectedMod[] {
  return definitions.map(mod => {
    const configured: NonNullable<SelectedMod['settings']> = {}

    for (const setting of mod.settings) {
      const raw = settings[mod.acronym]?.[setting.name]
      if (!raw) continue

      if (setting.type === 'number') {
        const value = Number(raw)
        if (!Number.isFinite(value)) {
          throw new Error(`${mod.name}: ${setting.label} must be a number.`)
        }
        if (isSpeedIncreaseSetting(mod, setting)
          && (value < SPEED_INCREASE_RANGE.min || value > SPEED_INCREASE_RANGE.max)) {
          throw new Error(`${mod.name}: ${setting.label} must be between 1.01 and 2.00.`)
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

function ScoreSimulator({ beatmapText, scoreType }: { beatmapText: string; scoreType: ScoreType }) {
  const lazer = scoreType === 'lazer'
  const [selectedMods, setSelectedMods] = useState<string[]>([])
  const [modSettings, setModSettings] = useState<ModSettings>({})
  const [inputValues, setInputValues] = useState<InputValues>({})
  const [showModSettings, setShowModSettings] = useState(false)
  const [result, setResult] = useState<SimulatedScore | null>(null)
  const [calculatedType, setCalculatedType] = useState<ScoreType | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [calculating, setCalculating] = useState(true)
  const availableMods = getAvailableMods(result?.mode ?? 0, lazer)
  const availableByAcronym = new Map(availableMods.map(mod => [mod.acronym, mod]))
  const preferredColumns = result?.mode === 0 ? OSU_MOD_COLUMNS : []
  const remainingAcronyms = result?.mode === 0
    ? availableMods.filter(mod => !ORDERED_OSU_MODS.has(mod.acronym)).map(mod => mod.acronym)
    : ['NM', ...availableMods.map(mod => mod.acronym)]
  const modColumns = [
    ...preferredColumns,
    ...Array.from({ length: Math.ceil(remainingAcronyms.length / 2) }, (_, index) => [
      remainingAcronyms[index * 2],
      remainingAcronyms[index * 2 + 1],
    ]),
  ]
  const selectedDefinitions = availableMods.filter(mod => selectedMods.includes(mod.acronym))
  const customizableMods = lazer ? selectedDefinitions.filter(mod => mod.settings.length > 0) : []
  const canCustomize = customizableMods.length > 0
  const hitFields = HIT_FIELDS[result?.mode ?? 0] ?? []
  const supplementalFields = result?.mode === 0 ? (lazer ? LAZER_OSU_FIELDS : STABLE_OSU_FIELDS) : []

  useEffect(() => {
    if (!canCustomize) setShowModSettings(false)
  }, [canCustomize])

  useEffect(() => {
    let active = true
    setCalculating(true)

    const timer = window.setTimeout(() => {
      try {
        const mode = result?.mode ?? 0
        const fields = [
          ...(HIT_FIELDS[mode] ?? []),
          ...(mode === 0 ? (lazer ? LAZER_OSU_FIELDS : STABLE_OSU_FIELDS) : []),
        ]
        const input = parseInputs(inputValues, [
          ...(mode === 3 ? [] : ['combo' as const]),
          'accuracy',
          ...fields.map(field => field.key),
        ], result?.maxCombo)
        const mods = parseMods(selectedDefinitions, lazer ? modSettings : {})

        void simulateScore(beatmapText, lazer, mods, input).then(next => {
          if (!active) return
          setResult(next)
          setCalculatedType(scoreType)
          setError(null)
          setCalculating(false)
        }).catch(cause => {
          if (!active) return
          setError(cause instanceof Error ? cause.message : 'Could not calculate this score.')
          setCalculating(false)
        })
      } catch (cause) {
        if (!active) return
        setError(cause instanceof Error ? cause.message : 'Invalid score input.')
        setCalculating(false)
      }
    }, result ? 120 : 0)

    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [beatmapText, scoreType, selectedMods, modSettings, inputValues])

  const toggleMod = (acronym: string) => {
    setSelectedMods(current => current.includes(acronym)
      ? current.filter(mod => mod !== acronym)
      : [...current, acronym])
  }

  const updateSetting = (acronym: string, name: string, value: string) => {
    setModSettings(current => ({
      ...current,
      [acronym]: { ...current[acronym], [name]: value },
    }))
  }

  const renderMod = (mod: ModDefinition) => (
    <ModToggle
      key={mod.acronym}
      mod={mod.acronym}
      name={mod.name}
      active={selectedMods.includes(mod.acronym)}
      disabled={!isCompatible(mod, selectedDefinitions)}
      onToggle={toggleMod}
    />
  )

  const renderModSlot = (acronym: string | undefined, column: number, row: number) => {
    if (acronym === 'NM') {
      return <ModToggle key="NM" mod="NM" name="No Mod" active={selectedDefinitions.length === 0} onToggle={() => setSelectedMods([])} />
    }

    const mod = acronym ? availableByAcronym.get(acronym) : undefined
    return mod ? renderMod(mod) : <span key={`${column}-${row}`} aria-hidden="true" className="h-full w-full" />
  }

  const renderInputField = (field: InputField) => (
    <NumberStepper
      key={field.key}
      id={`score-${field.key}`}
      label={field.label}
      min={0}
      value={inputValues[field.key] ?? ''}
      onChange={value => setInputValues(current => ({ ...current, [field.key]: value }))}
      placeholder="Auto"
    />
  )

  return (
    <section aria-label="Score simulator" aria-busy={calculating} className="relative w-full rounded-lg bg-primary-b5 p-2 text-left">
      {result && (
        <>
          <div className="flex items-center justify-center gap-3">
            <div
              role="group"
              aria-label="Score mods"
              className="score-simulator-mods grid w-max grid-flow-col grid-rows-2 gap-x-3 gap-y-2.5 pt-0.5 pb-1"
              style={{ gridTemplateColumns: `repeat(${modColumns.length}, 28px)` }}
            >
              {modColumns.flatMap((pair, column) => pair[0] === 'NF' && !pair[1] && result.mode === 0
                ? [<div key="centered-nf" className="row-span-2 -ml-1.5 self-center">{renderModSlot('NF', column, 0)}</div>]
                : pair.map((acronym, row) => renderModSlot(acronym, column, row)))}
            </div>
            {canCustomize && (
              <button
                type="button"
                aria-label="Customize mods"
                aria-expanded={showModSettings}
                aria-controls="mod-settings"
                onClick={() => setShowModSettings(current => !current)}
                className="flex h-7 shrink-0 cursor-pointer items-center rounded-md bg-primary-h2 px-1.5 text-white transition-[filter] duration-200 hover:brightness-110 active:brightness-90"
              >
                <ModSymbol />
              </button>
            )}
          </div>

          {canCustomize && (
            <div id="mod-settings" hidden={!showModSettings} className="absolute top-16 right-2 z-10 max-h-56 w-[min(28rem,calc(100%-1rem))] space-y-2 overflow-y-auto rounded-md border border-white/10 bg-primary-b3 p-2 shadow-xl">
                {customizableMods.map(mod => (
                  <fieldset key={mod.acronym} className="rounded-md bg-primary-b3/50 p-1.5">
                    <legend className="px-1 text-xs font-semibold">{mod.name} settings</legend>
                    <div className="grid grid-cols-2 gap-2">
                      {mod.settings.map(setting => setting.type === 'number'
                        ? (
                          <NumberStepper
                            key={setting.name}
                            id={`mod-${mod.acronym}-${setting.name}`}
                            label={setting.label}
                            ariaLabel={`${mod.name} ${setting.label}`}
                            value={modSettings[mod.acronym]?.[setting.name] ?? ''}
                            onChange={value => updateSetting(mod.acronym, setting.name, value)}
                            placeholder="Default"
                            min={isSpeedIncreaseSetting(mod, setting) ? SPEED_INCREASE_RANGE.min : undefined}
                            max={isSpeedIncreaseSetting(mod, setting) ? SPEED_INCREASE_RANGE.max : undefined}
                            step={isSpeedIncreaseSetting(mod, setting) ? SPEED_INCREASE_RANGE.step : INTEGER_MOD_SETTINGS.has(setting.name) ? 1 : 0.1}
                            defaultValue={isSpeedIncreaseSetting(mod, setting) ? SPEED_INCREASE_RANGE.defaultValue : undefined}
                            allowAnyStep={!isSpeedIncreaseSetting(mod, setting)}
                            backgroundClassName="bg-primary-b5"
                          />
                        )
                        : (
                          <label key={setting.name} className="block text-xs text-primary-l2">
                            {setting.label}
                            {setting.type === 'boolean'
                              ? (
                                <select
                                  value={modSettings[mod.acronym]?.[setting.name] ?? ''}
                                  onChange={event => updateSetting(mod.acronym, setting.name, event.target.value)}
                                  className="mt-1 block w-full rounded-md bg-primary-b5 px-2 py-1 text-sm text-white"
                                >
                                  <option value="">Default</option>
                                  <option value="true">On</option>
                                  <option value="false">Off</option>
                                </select>
                              )
                              : (
                                <input
                                  type="text"
                                  value={modSettings[mod.acronym]?.[setting.name] ?? ''}
                                  onChange={event => updateSetting(mod.acronym, setting.name, event.target.value)}
                                  placeholder="Default"
                                  className="mt-1 block w-full rounded-md bg-primary-b5 px-2 py-1 text-sm text-white"
                                />
                              )}
                          </label>
                        ))}
                    </div>
                  </fieldset>
                ))}
            </div>
          )}
          <div className="mt-4">
            <div className="space-y-2">
              <div className={`grid gap-2 ${result.mode === 3 ? 'grid-cols-1' : 'grid-cols-2'}`}>
                {result.mode !== 3 && (
                  <NumberStepper
                    id="score-combo"
                    label="Combo"
                    labelAction={{
                      label: 'Max',
                      title: `Set combo to maximum (${ppFormatter.format(result.maxCombo)})`,
                      onClick: () => setInputValues(current => ({ ...current, combo: String(result.maxCombo) })),
                    }}
                    ariaLabel="combo"
                    min={0}
                    max={result.maxCombo}
                    defaultValue={result.state.maxCombo}
                    value={inputValues.combo ?? ''}
                    onChange={value => setInputValues(current => ({ ...current, combo: value }))}
                    placeholder="Auto"
                  />
                )}
                <NumberStepper
                  id="score-accuracy"
                  label="Accuracy (%)"
                  ariaLabel="accuracy"
                  min={0}
                  max={100}
                  step={0.1}
                  allowAnyStep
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
                <div className={`grid gap-2 ${lazer ? 'grid-cols-3' : 'grid-cols-1'}`}>
                  {supplementalFields.map(renderInputField)}
                </div>
              )}
            </div>
          </div>

          {error && <p role="alert" className="mt-3 text-sm text-red-300">{error}</p>}
          {!error && calculatedType === scoreType && (
            <div className="mt-4 py-1 text-sm tabular-nums">
              <div className="flex items-center justify-center gap-3">
                <StarRatingBadge stars={result.stars} />
                <GradeSprite grade={result.grade} silver={result.silverGrade} scoreType={scoreType} />
                <strong className="whitespace-nowrap">{accuracyFormatter.format(result.accuracy * 100)}%</strong>
                <strong className="whitespace-nowrap">{ppFormatter.format(result.pp)}pp</strong>
              </div>
              {!result.isFc && (
                <div className="mt-1 border-t border-white/10 pt-1 text-center text-xs">
                  <span className="text-primary-l2">FC at same accuracy </span>
                  <strong>{ppFormatter.format(result.fcPp)}pp</strong>
                  <span className="ml-2 text-rose-300">−{ppFormatter.format(result.ppLoss)}pp</span>
                </div>
              )}
            </div>
          )}
        </>
      )}
      {!result && error && <p role="alert" className="mt-3 text-sm text-red-300">{error}</p>}
    </section>
  )
}

export default ScoreSimulator
