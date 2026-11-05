import type { MouseEventHandler, PointerEventHandler } from 'react'
import ModBadge, { getModColors, getModName } from './ModBadge'
import Tooltip from './Tooltip'

export type ToggleMod = 'HD' | 'HR'

interface ModToggleProps<TMod extends string> {
  mod: TMod
  name?: string
  active: boolean
  customizable?: boolean
  customized?: boolean
  disabled?: boolean
  onToggle: (mod: TMod) => void
  onClick?: MouseEventHandler<HTMLButtonElement>
  onPointerDown?: PointerEventHandler<HTMLButtonElement>
  onPointerMove?: PointerEventHandler<HTMLButtonElement>
  onPointerUp?: PointerEventHandler<HTMLButtonElement>
  onPointerCancel?: PointerEventHandler<HTMLButtonElement>
  className?: string
  ariaDescription?: string
}

function ModToggle<TMod extends string>({ mod, name = getModName(mod), active, customizable = false, customized = false, disabled, onToggle, onClick, onPointerDown, onPointerMove, onPointerUp, onPointerCancel, className = '', ariaDescription }: ModToggleProps<TMod>) {
  const settingsDescription = customizable ? (customized ? 'Custom settings' : 'Settings available') : null

  return (
    <Tooltip content={
      <span className="flex flex-col gap-0.5">
        <strong>{name}</strong>
        {ariaDescription && <span className="text-primary-l2">{ariaDescription}</span>}
        {settingsDescription && <span className="text-primary-l2">{settingsDescription}</span>}
      </span>
    } className="shrink-0" inline={false}>
    <button
      type="button"
      data-mod={mod}
      aria-label={name}
      aria-description={[ariaDescription, settingsDescription].filter(Boolean).join('. ') || undefined}
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick ?? (() => onToggle(mod))}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      className={`mod-toggle ${className}`}
    >
      <span className="mod-toggle-icon-group" aria-hidden="true">
        <span className="mod-toggle-badge">
          <ModBadge mod={mod} name={name} className="h-6" />
        </span>
        {customizable && (
          <span className="mod-toggle-settings-dot">
            <span
              className={`mod-toggle-settings-dot-fill ${customized ? 'mod-toggle-settings-dot-colored' : ''}`}
              style={{ backgroundColor: getModColors(mod).background }}
            />
          </span>
        )}
      </span>
    </button>
    </Tooltip>
  )
}

export default ModToggle
