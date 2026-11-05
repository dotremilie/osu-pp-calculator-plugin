import { useEffect, useRef, useState } from 'react'
import AnimatedNumber from './AnimatedNumber'
import Kbd from './Kbd'
import Tooltip from './Tooltip'
import type { PpFormatter } from './ppFormat'

interface PpLossBadgeProps {
  visible: boolean
  loss: number
  fcPp: number
  formatter: PpFormatter
}

function PpLossBadge({ visible, loss, fcPp, formatter }: PpLossBadgeProps) {
  const [mounted, setMounted] = useState(visible)
  const [width, setWidth] = useState(0)
  const [flashVersion, setFlashVersion] = useState(0)
  const badgeRef = useRef<HTMLSpanElement>(null)
  const lastVisible = useRef({ loss, fcPp })
  const previousVisibleLoss = useRef<number | null>(null)
  const badgeValue = visible ? { loss, fcPp } : lastVisible.current

  useEffect(() => {
    if (!visible) {
      previousVisibleLoss.current = null
      return
    }

    if (previousVisibleLoss.current !== null && formatter.format(previousVisibleLoss.current) !== formatter.format(loss)) {
      setFlashVersion(current => current + 1)
    }
    previousVisibleLoss.current = loss
    lastVisible.current = { loss, fcPp }
    setMounted(true)
  }, [visible, loss, fcPp, formatter])

  useEffect(() => {
    if (!mounted || !badgeRef.current) return

    const observer = new ResizeObserver(entries => setWidth(entries[0].borderBoxSize[0].inlineSize))
    observer.observe(badgeRef.current)
    return () => observer.disconnect()
  }, [mounted, visible])

  useEffect(() => {
    if (!visible && mounted && window.matchMedia('(prefers-reduced-motion: reduce)').matches) setMounted(false)
  }, [visible, mounted])

  return (
    <span
      className="pp-loss-slot relative h-6 shrink-0 self-center"
      style={{ width: visible ? width : 0, marginLeft: visible ? 0 : -12 }}
      aria-hidden={!visible}
    >
      {(visible || mounted) && (
        <span
          ref={badgeRef}
          className={`pp-loss-badge absolute top-0 left-0 inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-rose-300/25 bg-rose-300/10 px-2 py-1 text-xs leading-none text-rose-300 ${visible ? 'result-reveal' : 'pp-loss-exit'}`}
          onAnimationEnd={event => {
            if (!visible && event.animationName === 'pp-loss-exit') setMounted(false)
          }}
        >
          {flashVersion > 0 && <span key={flashVersion} aria-hidden="true" className="pp-loss-flash pointer-events-none absolute inset-0 rounded-full" />}
          <Tooltip
            disabled={!visible}
            content={
              <span className="flex flex-col gap-1.5 whitespace-nowrap">
                <span className="flex items-center gap-1.5">
                  <Kbd tone="pfc">PFC</Kbd>
                  <strong className="tabular-nums">{formatter.formatFull(badgeValue.fcPp)}pp</strong>
                </span>
                <span className="flex items-center gap-1.5">
                  <Kbd tone="loss">
                    <span className="inline-flex items-center gap-1">
                      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-3 w-3">
                        <path d="M16 17h6v-6" />
                        <path d="m22 17-8.5-8.5-5 5L2 7" />
                      </svg>
                      Loss
                    </span>
                  </Kbd>
                  <strong className="tabular-nums text-rose-300">−{formatter.formatFull(badgeValue.loss)}pp</strong>
                </span>
              </span>
            }
          >
            <span className="relative inline-flex items-center gap-1">
              <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5">
                <path d="M16 17h6v-6" />
                <path d="m22 17-8.5-8.5-5 5L2 7" />
              </svg>
              <AnimatedNumber value={badgeValue.loss} formatter={formatter} prefix="−" suffix="pp" highlight />
            </span>
          </Tooltip>
        </span>
      )}
    </span>
  )
}

export default PpLossBadge
