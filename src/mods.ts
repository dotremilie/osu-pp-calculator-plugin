import catalog from './modCatalog.json'

export interface ModSetting {
  name: string
  type: 'boolean' | 'number' | 'string'
  label: string
}

export interface ModDefinition {
  acronym: string
  name: string
  type: string
  incompatible: string[]
  settings: ModSetting[]
}

export interface SelectedMod {
  acronym: string
  settings?: Record<string, boolean | number | string>
}

// Source: https://github.com/ppy/osu-web/blob/master/database/mods.json
const MODS_BY_MODE: Record<number, ModDefinition[]> = {
  0: catalog.osu as ModDefinition[],
  1: catalog.taiko as ModDefinition[],
  2: catalog.fruits as ModDefinition[],
  3: catalog.mania as ModDefinition[],
}

const STABLE_MODS: Record<number, ReadonlySet<string>> = {
  0: new Set(['EZ', 'NF', 'HT', 'HR', 'SD', 'PF', 'DT', 'NC', 'HD', 'FL', 'RX', 'AP', 'SO']),
  1: new Set(['EZ', 'NF', 'HT', 'HR', 'SD', 'PF', 'DT', 'NC', 'HD', 'FL', 'RX']),
  2: new Set(['EZ', 'NF', 'HT', 'HR', 'SD', 'PF', 'DT', 'NC', 'HD', 'FL', 'RX']),
  3: new Set(['EZ', 'NF', 'HT', 'HR', 'SD', 'PF', 'DT', 'NC', 'HD', 'FI', 'FL', 'MR',
    '1K', '2K', '3K', '4K', '5K', '6K', '7K', '8K', '9K', '10K']),
}

// Mods that can change rosu-pp-js v4.0.1 performance for the given mode.
// Include DA where its custom difficulty settings affect PP, even though its defaults do not.
const PP_MODS: Record<number, ReadonlySet<string>> = {
  0: new Set(['EZ', 'NF', 'HT', 'HR', 'DT', 'HD', 'TC', 'FL', 'BL',
    'DA', 'CL', 'MR', 'RX', 'AP', 'SO', 'TD']),
  1: new Set(['EZ', 'HT', 'HR', 'DT', 'HD', 'FL', 'DA', 'RX']),
  2: new Set(['EZ', 'NF', 'HT', 'HR', 'DT', 'HD', 'FL', 'DA', 'MR']),
  3: new Set(['EZ', 'NF', 'HT', 'DT', 'CL', 'IN', 'HO']),
}

export function getAvailableMods(mode: number, lazer: boolean): ModDefinition[] {
  const mods = MODS_BY_MODE[mode] ?? []
  return mods.filter(mod => PP_MODS[mode]?.has(mod.acronym)
    && (lazer || STABLE_MODS[mode]?.has(mod.acronym))
    && (lazer || mod.acronym !== 'CL'))
}

export function isCompatible(mod: ModDefinition, selected: ModDefinition[]): boolean {
  return selected.every(other =>
    other.acronym === mod.acronym
    || (!mod.incompatible.includes(other.acronym) && !other.incompatible.includes(mod.acronym)),
  )
}
