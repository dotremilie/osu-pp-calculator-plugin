import { useEffect, useRef, useState } from 'react'
import type { PointerEvent } from 'react'
import { createPortal } from 'react-dom'
import { getModColors } from './ModBadge'
import ModToggle from './ModToggle'

const POPUP_WIDTH = 216
const TRACK_INSET = 16
const TRACK_WIDTH = POPUP_WIDTH - TRACK_INSET * 2
const SWITCH_THUMB_OFF_X = POPUP_WIDTH / 2 - 12
const SWITCH_THUMB_ON_X = POPUP_WIDTH / 2 + 12
const HOLD_SHAKE_DELAY = 160
const HOLD_OPEN_DELAY = 380
const POPUP_EXIT_DURATION = 180
const QUICK_STEP = 0.05

type Popup = { left: number; top: number; anchorX: number; value: number | string }
type Hold = {
  pointerId: number
  startX: number
  startY: number
  lastX: number
  opened: boolean
  cancelled: boolean
  popupLeft: number
  value: number | string
}

type QuickModProps = {
  mod: 'DT' | 'HT' | 'CL'
  name: string
  active: boolean
  customized: boolean
  value: string
  range?: { min: number; max: number; defaultValue: number }
  defaultBoolean?: boolean
  onToggle: (mod: string) => void
  onActivate: (mod: string) => void
  onChange: (mod: string, value: string) => void
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function QuickModToggle({ mod, name, active, customized, value, range, defaultBoolean = false, onToggle, onActivate, onChange }: QuickModProps) {
  const hold = useRef<Hold | null>(null)
  const shakeTimer = useRef<number | null>(null)
  const openTimer = useRef<number | null>(null)
  const exitTimer = useRef<number | null>(null)
  const [shaking, setShaking] = useState(false)
  const [popup, setPopup] = useState<Popup | null>(null)
  const [popupExiting, setPopupExiting] = useState(false)
  const accent = getModColors(mod).background
  const booleanDefaultValue = String(defaultBoolean)
  const fractionFor = (current: number | string) => range
    ? (Number(current) - range.min) / (range.max - range.min)
    : current === 'true' ? 1 : 0

  const clearTimers = () => {
    if (shakeTimer.current !== null) window.clearTimeout(shakeTimer.current)
    if (openTimer.current !== null) window.clearTimeout(openTimer.current)
    shakeTimer.current = null
    openTimer.current = null
  }

  useEffect(() => () => {
    if (shakeTimer.current !== null) window.clearTimeout(shakeTimer.current)
    if (openTimer.current !== null) window.clearTimeout(openTimer.current)
    if (exitTimer.current !== null) window.clearTimeout(exitTimer.current)
  }, [])

  const finishHold = (event: PointerEvent<HTMLButtonElement>, cancelled: boolean) => {
    const current = hold.current
    if (!current || current.pointerId !== event.pointerId) return

    clearTimers()
    setShaking(false)
    hold.current = null

    if (current.opened) {
      setPopupExiting(true)
      exitTimer.current = window.setTimeout(() => {
        setPopup(null)
        setPopupExiting(false)
        exitTimer.current = null
      }, POPUP_EXIT_DURATION)
    }

    if (!cancelled && !current.opened && !current.cancelled) onToggle(mod)
  }

  const startHold = (event: PointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0) return

    if (exitTimer.current !== null) window.clearTimeout(exitTimer.current)
    exitTimer.current = null
    setPopup(null)
    setPopupExiting(false)

    const button = event.currentTarget
    const initial = Number(value)
    const currentValue = range
      ? value !== '' && Number.isFinite(initial) ? clamp(initial, range.min, range.max) : range.defaultValue
      : value || booleanDefaultValue
    button.setPointerCapture(event.pointerId)
    hold.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      lastX: event.clientX,
      opened: false,
      cancelled: false,
      popupLeft: 0,
      value: currentValue,
    }

    clearTimers()
    shakeTimer.current = window.setTimeout(() => {
      if (hold.current?.pointerId === event.pointerId && !hold.current.cancelled) setShaking(true)
    }, HOLD_SHAKE_DELAY)
    openTimer.current = window.setTimeout(() => {
      const current = hold.current
      if (!current || current.pointerId !== event.pointerId || current.cancelled) return

      const buttonRect = button.getBoundingClientRect()
      const panelRect = button.closest('section[aria-label="Score simulator"]')?.getBoundingClientRect()
      const fraction = fractionFor(current.value)
      const thumbX = range ? TRACK_INSET + fraction * TRACK_WIDTH : fraction ? SWITCH_THUMB_ON_X : SWITCH_THUMB_OFF_X
      const left = clamp(
        current.lastX - thumbX,
        (panelRect?.left ?? 0) + 8,
        (panelRect?.right ?? window.innerWidth) - POPUP_WIDTH - 8,
      )
      current.opened = true
      current.popupLeft = left
      if (!active) onActivate(mod)
      if (value !== '' && current.value === (range ? range.defaultValue : booleanDefaultValue)) onChange(mod, '')
      setShaking(false)
      setPopup({
        left,
        top: buttonRect.bottom + 8,
        anchorX: clamp(buttonRect.left + buttonRect.width / 2 - left, 12, POPUP_WIDTH - 12),
        value: current.value,
      })
    }, HOLD_OPEN_DELAY)
  }

  const moveHold = (event: PointerEvent<HTMLButtonElement>) => {
    const current = hold.current
    if (!current || current.pointerId !== event.pointerId) return

    if (!current.opened) {
      if (Math.hypot(event.clientX - current.startX, event.clientY - current.startY) > 10) {
        current.cancelled = true
        clearTimers()
        setShaking(false)
      }
      current.lastX = event.clientX
      return
    }

    if (event.clientX === current.lastX) return
    current.lastX = event.clientX
    const fraction = clamp((event.clientX - current.popupLeft - TRACK_INSET) / TRACK_WIDTH, 0, 1)
    const raw = range ? range.min + fraction * (range.max - range.min) : 0
    const stepBase = mod === 'DT' ? 1 : 0.5
    const next = range
      ? Number(clamp(Math.round((raw - stepBase) / QUICK_STEP) * QUICK_STEP + stepBase, range.min, range.max).toFixed(2))
      : event.clientX < current.popupLeft + POPUP_WIDTH / 2 ? 'false' : 'true'
    if (next === current.value) return

    current.value = next
    setPopup(previous => previous ? { ...previous, value: next } : null)
    onChange(mod, range
      ? next === range.defaultValue ? '' : Number(next).toFixed(2)
      : next === booleanDefaultValue ? '' : String(next))
  }

  const fraction = popup ? fractionFor(popup.value) : 0
  const popupIsDefault = popup?.value === (range ? range.defaultValue : booleanDefaultValue)

  return (
    <>
      <ModToggle
        mod={mod}
        name={name}
        active={active}
        customizable
        customized={customized}
        onToggle={onToggle}
        onClick={event => { if (event.detail === 0) onToggle(mod) }}
        onPointerDown={startHold}
        onPointerMove={moveHold}
        onPointerUp={event => finishHold(event, false)}
        onPointerCancel={event => finishHold(event, true)}
        className={shaking ? 'quick-mod-shake' : ''}
        ariaDescription={range ? 'Hold to adjust speed' : 'Hold to change slider head accuracy'}
      />
      {popup && createPortal(
        <div
          aria-hidden="true"
          className={`quick-mod-popup pointer-events-none fixed z-50 w-[216px] rounded-lg border border-white/15 bg-primary-b3 px-4 pt-2 pb-3 text-xs text-white shadow-xl ${popupExiting ? 'quick-mod-popup-exit' : ''}`}
          style={{ left: popup.left, top: popup.top, transformOrigin: `${popup.anchorX}px top` }}
        >
          <span className="absolute -top-1 h-2 w-2 -translate-x-1/2 rotate-45 border-t border-l border-white/15 bg-primary-b3" style={{ left: popup.anchorX }} />
          <div className="mb-2 flex items-center justify-between gap-2 font-bold">
            <span>{range ? `${name} speed` : name}</span>
            <span className="tabular-nums" style={{ color: range || !popupIsDefault ? accent : undefined }}>
              {range ? `${Number(popup.value).toFixed(2)}×` : popupIsDefault ? 'Default' : popup.value === 'true' ? 'On' : 'Off'}
            </span>
          </div>
          {!range && <div className="mb-2 text-[10px] text-primary-l2">No slider head accuracy requirement</div>}
          {range ? (
            <>
              <div className="relative h-2 rounded-full bg-primary-b5">
                <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${fraction * 100}%`, backgroundColor: accent }} />
                <span className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-primary-b3 shadow" style={{ left: `${fraction * 100}%`, backgroundColor: accent }} />
              </div>
              <div className="mt-1.5 flex justify-between text-[10px] tabular-nums text-primary-l2">
                <span>{range.min.toFixed(2)}×</span><span>{range.max.toFixed(2)}×</span>
              </div>
            </>
          ) : (
            <div className="flex items-center justify-center gap-3 text-[10px] font-semibold">
              <span className={popup.value === 'false' ? 'text-white' : 'text-primary-l2'}>Off</span>
              <span className={`relative flex h-6 w-12 items-center rounded-full border p-[3px] transition-[background-color,border-color] duration-200 motion-reduce:transition-none ${popupIsDefault ? 'border-primary-l2/40 bg-transparent' : 'border-primary-l2/40 bg-primary-b5'}`}>
                <span className={`h-4 w-4 rounded-full transition-[background-color,translate] duration-200 ease-out motion-reduce:transition-none ${popupIsDefault ? 'bg-primary-l2/50' : 'bg-white'} ${popup.value === 'true' ? 'translate-x-6' : 'translate-x-0'}`} />
              </span>
              <span className={popup.value === 'true' ? 'text-white' : 'text-primary-l2'}>On</span>
            </div>
          )}
        </div>,
        document.body,
      )}
    </>
  )
}

export default QuickModToggle
