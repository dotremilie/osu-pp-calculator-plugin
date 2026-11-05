import { useEffect, useRef, useState, type ReactNode } from 'react'
import Kbd from './Kbd'
import Tooltip from './Tooltip'
import { normalizePastedNumber } from './pastedNumber'

interface NumberStepperProps {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  placeholder: string
  min?: number
  max?: number
  step?: number
  buttonSteps?: { default: number; alt?: number; shift?: number }
  defaultValue?: number
  allowAnyStep?: boolean
  restrictRange?: boolean
  backgroundClassName?: string
  foregroundClassName?: string
  placeholderClassName?: string
  ariaLabel?: string
  labelAccessory?: ReactNode
  labelAction?: { label: string; title: string; onClick: () => void }
}

type StepModifiers = { altKey: boolean; shiftKey: boolean }
const isMac = typeof navigator !== 'undefined' && /Mac/i.test(navigator.platform)
const altKeyName = isMac ? 'Option' : 'Alt'

function StepIcon({ direction }: { direction: -1 | 1 }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className="h-3 w-3">
      <path d="M3 8h10" />
      {direction === 1 && <path d="M8 3v10" />}
    </svg>
  )
}

function ChevronKbd({ direction }: { direction: 'up' | 'down' }) {
  return (
    <Kbd>
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-3 w-3">
        <path d={direction === 'up' ? 'm6 15 6-6 6 6' : 'm6 9 6 6 6-6'} />
      </svg>
      <span className="sr-only">{direction === 'up' ? 'Up' : 'Down'}</span>
    </Kbd>
  )
}

function NumberStepper({
  id, label, value, onChange, placeholder, min, max, step = 1, buttonSteps, defaultValue = 0,
  allowAnyStep = false, restrictRange = false, backgroundClassName = 'bg-primary-b3', foregroundClassName = 'text-primary-l2',
  placeholderClassName = 'placeholder:text-primary-l2/60', ariaLabel = label, labelAccessory, labelAction,
}: NumberStepperProps) {
  const [draft, setDraft] = useState<string | null>(null)
  const enteredValue = draft ?? value
  const parsed = enteredValue === '' ? null : Number(enteredValue)
  const current = parsed !== null && Number.isFinite(parsed) ? parsed : defaultValue
  const canDecrease = min === undefined || current > min
  const canIncrease = max === undefined || current < max
  const fractionDigits = allowAnyStep ? Infinity : step.toString().split('.')[1]?.length ?? 0
  const defaultButtonStep = buttonSteps?.default ?? step
  const stepHint = (direction: -1 | 1) => [
    `${direction === 1 ? 'Increase' : 'Decrease'} by ${defaultButtonStep}`,
    ...(buttonSteps?.alt !== undefined && buttonSteps.alt !== defaultButtonStep ? [`${altKeyName}: ${buttonSteps.alt}`] : []),
    ...(buttonSteps?.shift !== undefined && buttonSteps.shift !== defaultButtonStep ? [`Shift: ${buttonSteps.shift}`] : []),
  ].join(' · ')
  const stepTooltip = (direction: -1 | 1) => (
    <span className="flex flex-col gap-1.5">
      <span>{direction === 1 ? 'Increase' : 'Decrease'} by <strong>{defaultButtonStep}</strong></span>
      {buttonSteps?.alt !== undefined && buttonSteps.alt !== defaultButtonStep && (
        <span className="flex h-4 items-center gap-1.5 leading-4">
          <Kbd>{isMac ? <><span aria-hidden="true">⌥</span><span className="sr-only">Option</span></> : 'Alt'}</Kbd>
          <span>{direction === 1 ? '+' : '−'}{buttonSteps.alt}</span>
        </span>
      )}
      {buttonSteps?.shift !== undefined && buttonSteps.shift !== defaultButtonStep && (
        <span className="flex h-4 items-center gap-1.5 leading-4"><Kbd>Shift</Kbd><span>{direction === 1 ? '+' : '−'}{buttonSteps.shift}</span></span>
      )}
      <span className="flex h-4 items-center gap-1 leading-4 text-primary-l2"><ChevronKbd direction="up" /><span>or</span><ChevronKbd direction="down" /><span>in field</span></span>
    </span>
  )
  const currentRef = useRef(current)
  const emptyRef = useRef(enteredValue === '')
  const changeByRef = useRef<(direction: -1 | 1, multiplier?: number, modifiers?: StepModifiers) => boolean>(() => false)
  const holdTimeout = useRef<number | null>(null)
  const holdInterval = useRef<number | null>(null)
  const holdModifiers = useRef({ altKey: false, shiftKey: false })
  const modifierListener = useRef<((event: KeyboardEvent) => void) | null>(null)
  currentRef.current = current
  emptyRef.current = enteredValue === ''

  const changeBy = (direction: -1 | 1, multiplier = 1, modifiers: StepModifiers = { altKey: false, shiftKey: false }) => {
    const previous = currentRef.current
    const buttonStep = modifiers.shiftKey ? buttonSteps?.shift ?? buttonSteps?.default ?? step
      : modifiers.altKey ? buttonSteps?.alt ?? buttonSteps?.default ?? step
        : buttonSteps?.default ?? step
    let next = previous + direction * buttonStep * multiplier
    if (emptyRef.current && min !== undefined && !allowAnyStep && !buttonSteps) {
      const stepsFromMin = (previous - min) / buttonStep
      const nextStep = direction === 1
        ? Math.floor(stepsFromMin + 1e-8) + 1
        : Math.ceil(stepsFromMin - 1e-8) - 1
      next = min + nextStep * buttonStep
    }
    next = Number(Math.min(max ?? Infinity, Math.max(min ?? -Infinity, next)).toFixed(10))
    if (next === previous) return false
    currentRef.current = next
    emptyRef.current = false
    setDraft(null)
    onChange(String(next))
    return true
  }
  changeByRef.current = changeBy

  const stopHold = () => {
    if (holdTimeout.current !== null) window.clearTimeout(holdTimeout.current)
    if (holdInterval.current !== null) window.clearInterval(holdInterval.current)
    if (modifierListener.current) {
      window.removeEventListener('keydown', modifierListener.current)
      window.removeEventListener('keyup', modifierListener.current)
      modifierListener.current = null
    }
    holdTimeout.current = null
    holdInterval.current = null
  }

  const startHold = (direction: -1 | 1, modifiers: StepModifiers) => {
    stopHold()
    const startedAt = performance.now()
    holdModifiers.current = modifiers
    if (!changeByRef.current(direction, 1, modifiers)) return

    const updateModifiers = (event: KeyboardEvent) => {
      holdModifiers.current = { altKey: event.altKey, shiftKey: event.shiftKey }
    }
    modifierListener.current = updateModifiers
    window.addEventListener('keydown', updateModifiers)
    window.addEventListener('keyup', updateModifiers)

    const repeat = () => {
      const elapsed = performance.now() - startedAt
      const range = (max ?? Infinity) - (min ?? 0)
      let multiplier = 1
      if (!holdModifiers.current.altKey && !holdModifiers.current.shiftKey) {
        if (elapsed >= 2800) multiplier = range > 10_000 ? 100 : 4
        else if (elapsed >= 1200) multiplier = range > 10_000 ? 10 : 2
      }
      if (changeByRef.current(direction, multiplier, holdModifiers.current)) return true
      stopHold()
      return false
    }

    holdTimeout.current = window.setTimeout(() => {
      holdTimeout.current = null
      if (repeat()) holdInterval.current = window.setInterval(repeat, 70)
    }, 330)
  }

  useEffect(() => stopHold, [])

  const changeInput = (next: string) => {
    if (!restrictRange) {
      setDraft(null)
      onChange(next)
      return
    }

    if (next === '') {
      setDraft('')
      return
    }

    if (next === '.') {
      if (fractionDigits > 0) setDraft(next)
      return
    }

    if (!/^-?(?:\d+\.?\d*|\.\d+)$/.test(next)) return
    const numeric = Number(next)
    if (!Number.isFinite(numeric)) return
    if (max !== undefined && numeric > max) {
      setDraft(null)
      onChange(String(max))
      return
    }
    if (min !== undefined && numeric < Math.min(min, 0)) {
      setDraft(null)
      onChange(String(min))
      return
    }

    const decimalPart = next.split('.')[1]
    if (decimalPart !== undefined && (fractionDigits === 0 || decimalPart.length > fractionDigits)) return

    if (min !== undefined && numeric < min) {
      setDraft(next)
      return
    }

    if (next.endsWith('.') || (value !== '' && numeric === Number(value))) {
      setDraft(next)
      return
    }

    setDraft(null)
    onChange(next)
  }

  const finishInput = () => {
    if (draft === null) return
    setDraft(null)
    if (draft === '') onChange('')
    else if (draft !== '.') {
      const numeric = Number(draft)
      const completed = min !== undefined && numeric < min ? String(min) : draft.replace(/\.$/, '')
      if (completed !== value) onChange(completed)
    }
  }

  return (
    <div className={`min-w-0 text-xs ${foregroundClassName}`}>
      <div className="flex items-center justify-between gap-1">
        <div className="flex min-w-0 items-center gap-1">
          <label htmlFor={id} className="min-w-0 truncate">{label}</label>
          {labelAccessory}
        </div>
        {labelAction && (
          <Tooltip content={labelAction.title} className="shrink-0">
            <button
              type="button"
              aria-label={labelAction.title}
              onClick={labelAction.onClick}
              className="inline-flex h-4 min-w-9 shrink-0 items-center justify-center rounded bg-primary-h2 px-1.5 text-[10px] font-semibold leading-none text-white transition-[filter] hover:brightness-110 active:brightness-90 focus-visible:outline-2 focus-visible:outline-white"
            >{labelAction.label}</button>
          </Tooltip>
        )}
      </div>
      <div className={`number-stepper mt-1 flex h-7 min-w-0 items-center gap-1 rounded-md px-1 focus-within:ring-1 focus-within:ring-inset focus-within:ring-primary-h2 ${backgroundClassName}`}>
        <Tooltip content={stepTooltip(-1)} className="shrink-0">
        <button
          type="button"
          aria-label={`Decrease ${ariaLabel}`}
          aria-description={stepHint(-1)}
          disabled={!canDecrease}
          onPointerDown={event => { if (event.button === 0) startHold(-1, { altKey: event.altKey, shiftKey: event.shiftKey }) }}
          onPointerUp={stopHold}
          onPointerCancel={stopHold}
          onPointerLeave={stopHold}
          onClick={event => { if (event.detail === 0) changeByRef.current(-1, 1, { altKey: event.altKey, shiftKey: event.shiftKey }) }}
          className="flex h-5 w-5 shrink-0 items-center justify-center rounded-sm bg-black/40 transition-colors hover:bg-black/60 hover:text-white focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-white disabled:cursor-not-allowed disabled:opacity-35"
        ><StepIcon direction={-1} /></button>
        </Tooltip>
        <input
          id={id}
          type={restrictRange ? 'text' : 'number'}
          inputMode={restrictRange ? (fractionDigits > 0 ? 'decimal' : 'numeric') : undefined}
          role={restrictRange ? 'spinbutton' : undefined}
          aria-valuemin={restrictRange ? min : undefined}
          aria-valuemax={restrictRange ? max : undefined}
          aria-valuenow={restrictRange && parsed !== null && Number.isFinite(parsed)
            && (min === undefined || parsed >= min) && (max === undefined || parsed <= max) ? parsed : undefined}
          min={min}
          max={max}
          step={allowAnyStep ? 'any' : step}
          value={enteredValue}
          onChange={event => changeInput(event.currentTarget.value)}
          onPaste={event => {
            if (!restrictRange) return
            const normalized = normalizePastedNumber(event.clipboardData.getData('text'), fractionDigits > 0)
            if (normalized === null) return
            event.preventDefault()
            changeInput(normalized)
          }}
          onKeyDown={event => {
            if (!restrictRange || (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')) return
            event.preventDefault()
            changeByRef.current(event.key === 'ArrowUp' ? 1 : -1, 1, { altKey: event.altKey, shiftKey: event.shiftKey })
          }}
          onBlur={finishInput}
          placeholder={placeholder}
          className={`min-w-0 flex-1 bg-transparent px-0.5 text-center text-xs text-white tabular-nums outline-none ${placeholderClassName}`}
        />
        <Tooltip content={stepTooltip(1)} className="shrink-0">
        <button
          type="button"
          aria-label={`Increase ${ariaLabel}`}
          aria-description={stepHint(1)}
          disabled={!canIncrease}
          onPointerDown={event => { if (event.button === 0) startHold(1, { altKey: event.altKey, shiftKey: event.shiftKey }) }}
          onPointerUp={stopHold}
          onPointerCancel={stopHold}
          onPointerLeave={stopHold}
          onClick={event => { if (event.detail === 0) changeByRef.current(1, 1, { altKey: event.altKey, shiftKey: event.shiftKey }) }}
          className="flex h-5 w-5 shrink-0 items-center justify-center rounded-sm bg-black/40 transition-colors hover:bg-black/60 hover:text-white focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-white disabled:cursor-not-allowed disabled:opacity-35"
        ><StepIcon direction={1} /></button>
        </Tooltip>
      </div>
    </div>
  )
}

export default NumberStepper
