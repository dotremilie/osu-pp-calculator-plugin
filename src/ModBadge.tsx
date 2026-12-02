import type { CSSProperties } from 'react'
import catalog from './modCatalog.json'

const TYPE_COLORS: Record<string, { background: string; foreground: string }> = {
  Automation: { background: '#00b5ff', foreground: '#0b2936' },
  Conversion: { background: '#8866ff', foreground: '#1d1638' },
  DifficultyIncrease: { background: '#ff5c7a', foreground: '#3a1320' },
  DifficultyReduction: { background: '#8adc20', foreground: '#20330a' },
  Fun: { background: '#ff66aa', foreground: '#3b1428' },
  System: { background: '#ffcc22', foreground: '#3a2a08' },
}

const MODS = Object.fromEntries([
  { acronym: 'NM', name: 'No Mod', type: 'System' },
  ...catalog.osu,
].map(({ acronym, name, type }) => [
  acronym,
  {
    name,
    icon: `mod-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/-$/, '')}.svg`,
    colors: TYPE_COLORS[type],
  },
]))

const maskStyle = (url: string, backgroundColor: string): CSSProperties => ({
  backgroundColor,
  maskImage: `url('${url}')`,
  maskPosition: 'center',
  maskRepeat: 'no-repeat',
  maskSize: 'contain',
  WebkitMaskImage: `url('${url}')`,
  WebkitMaskPosition: 'center',
  WebkitMaskRepeat: 'no-repeat',
  WebkitMaskSize: 'contain',
})

export function getModName(mod: string): string {
  return MODS[mod]?.name ?? mod
}

export function getModColors(mod: string) {
  return MODS[mod]?.colors ?? TYPE_COLORS.DifficultyIncrease
}

export function getModIconPath(mod: string): string | null {
  return MODS[mod] ? `/icons/mods/${MODS[mod].icon}` : null
}

function ModBadge({ mod, name = getModName(mod), className = 'h-8' }: { mod: string; name?: string; className?: string }) {
  const iconPath = getModIconPath(mod)
  const { background, foreground } = getModColors(mod)

  return (
    <span role="img" aria-label={name} className={`relative inline-block aspect-[10/7] shrink-0 ${className}`}>
      <span className="absolute inset-0" style={maskStyle('/icons/mods/mod-icon.svg', background)} />
      {iconPath
        ? <span className="absolute inset-px" style={maskStyle(iconPath, foreground)} />
        : <span className="absolute inset-0 flex items-center justify-center text-[10px] font-black tracking-tight" style={{ color: foreground }}>{mod}</span>}
    </span>
  )
}

export default ModBadge
