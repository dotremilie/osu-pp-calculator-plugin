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

// Supported osu!standard mods from https://github.com/ppy/osu-web/blob/master/database/mods.json
const STANDARD_MODS = catalog.osu as ModDefinition[]

const STABLE_MODS: ReadonlySet<string> = new Set(['EZ', 'NF', 'HT', 'HR', 'SD', 'PF', 'DT', 'NC', 'HD', 'FL', 'RX', 'AP', 'SO'])

export function getAvailableMods(lazer: boolean): ModDefinition[] {
  return STANDARD_MODS.filter(mod => lazer || STABLE_MODS.has(mod.acronym))
}

export function isCompatible(mod: ModDefinition, selected: ModDefinition[]): boolean {
  return selected.every(other =>
    other.acronym === mod.acronym
    || (!mod.incompatible.includes(other.acronym) && !other.incompatible.includes(mod.acronym)),
  )
}
