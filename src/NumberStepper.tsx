interface NumberStepperProps {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  placeholder: string
  min?: number
  max?: number
  step?: number
  defaultValue?: number
  allowAnyStep?: boolean
  backgroundClassName?: string
  ariaLabel?: string
  labelAction?: { label: string; title: string; onClick: () => void }
}

function StepIcon({ direction }: { direction: -1 | 1 }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className="h-3 w-3">
      <path d="M3 8h10" />
      {direction === 1 && <path d="M8 3v10" />}
    </svg>
  )
}

function NumberStepper({
  id, label, value, onChange, placeholder, min, max, step = 1, defaultValue = 0,
  allowAnyStep = false, backgroundClassName = 'bg-primary-b3', ariaLabel = label, labelAction,
}: NumberStepperProps) {
  const parsed = value === '' ? null : Number(value)
  const current = parsed !== null && Number.isFinite(parsed) ? parsed : defaultValue
  const canDecrease = min === undefined || current > min
  const canIncrease = max === undefined || current < max

  const changeBy = (direction: -1 | 1) => {
    const next = Number((current + direction * step).toFixed(10))
    onChange(String(Math.min(max ?? Infinity, Math.max(min ?? -Infinity, next))))
  }

  return (
    <div className="min-w-0 text-xs text-primary-l2">
      <div className="flex items-center justify-between gap-1">
        <label htmlFor={id} className="min-w-0 truncate">{label}</label>
        {labelAction && (
          <button
            type="button"
            aria-label={labelAction.title}
            title={labelAction.title}
            onClick={labelAction.onClick}
            className="inline-flex h-4 min-w-9 shrink-0 items-center justify-center rounded bg-primary-h2 px-1.5 text-[10px] font-semibold leading-none text-white transition-[filter] hover:brightness-110 active:brightness-90 focus-visible:outline-2 focus-visible:outline-white"
          >{labelAction.label}</button>
        )}
      </div>
      <div className={`number-stepper mt-1 flex h-7 min-w-0 items-center gap-1 overflow-hidden rounded-md px-1 focus-within:ring-1 focus-within:ring-primary-h2 ${backgroundClassName}`}>
        <button
          type="button"
          aria-label={`Decrease ${ariaLabel}`}
          disabled={!canDecrease}
          onClick={() => changeBy(-1)}
          className="flex h-5 w-5 shrink-0 items-center justify-center rounded-sm bg-black/40 text-primary-l2 transition-colors hover:bg-black/60 hover:text-white disabled:cursor-not-allowed disabled:opacity-35"
        ><StepIcon direction={-1} /></button>
        <input
          id={id}
          type="number"
          min={min}
          max={max}
          step={allowAnyStep ? 'any' : step}
          value={value}
          onChange={event => onChange(event.target.value)}
          placeholder={placeholder}
          className="min-w-0 flex-1 bg-transparent px-0.5 text-center text-xs text-white tabular-nums outline-none placeholder:text-primary-l2/60"
        />
        <button
          type="button"
          aria-label={`Increase ${ariaLabel}`}
          disabled={!canIncrease}
          onClick={() => changeBy(1)}
          className="flex h-5 w-5 shrink-0 items-center justify-center rounded-sm bg-black/40 text-primary-l2 transition-colors hover:bg-black/60 hover:text-white disabled:cursor-not-allowed disabled:opacity-35"
        ><StepIcon direction={1} /></button>
      </div>
    </div>
  )
}

export default NumberStepper
