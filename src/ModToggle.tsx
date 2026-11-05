import ModBadge, { getModName } from './ModBadge'

export type ToggleMod = 'HD' | 'HR'

interface ModToggleProps<TMod extends string> {
  mod: TMod
  name?: string
  active: boolean
  disabled?: boolean
  onToggle: (mod: TMod) => void
}

function ModToggle<TMod extends string>({ mod, name = getModName(mod), active, disabled, onToggle }: ModToggleProps<TMod>) {

  return (
    <button
      type="button"
      aria-label={name}
      aria-pressed={active}
      title={name}
      disabled={disabled}
      onClick={() => onToggle(mod)}
      className="mod-toggle"
    >
      <span className="mod-toggle-badge" aria-hidden="true">
        <ModBadge mod={mod} name={name} className="h-6" />
      </span>
    </button>
  )
}

export default ModToggle
