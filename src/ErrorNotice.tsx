import { useEffect, useRef, useState } from 'react'

type ErrorAction = { kind: 'retry' | 'revert'; onClick: () => void }

function ActionIcon({ kind }: { kind: ErrorAction['kind'] }) {
  return kind === 'retry' ? (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
      <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
      <path d="M3 3v5h5" />
    </svg>
  ) : (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
      <path d="M9 14 4 9l5-5" />
      <path d="M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5a5.5 5.5 0 0 1-5.5 5.5H11" />
    </svg>
  )
}

function ErrorNotice({ visible, title, description, action, panel = false, neutral = false }: {
  visible: boolean
  title: string
  description: string
  action?: ErrorAction
  panel?: boolean
  neutral?: boolean
}) {
  const [rendered, setRendered] = useState(visible)
  const lastContent = useRef({ title, description, action, neutral })
  if (visible) lastContent.current = { title, description, action, neutral }

  useEffect(() => {
    if (visible) setRendered(true)
    else if (rendered && window.matchMedia('(prefers-reduced-motion: reduce)').matches) setRendered(false)
  }, [visible, rendered])

  if (!visible && !rendered) return null
  const content = visible ? { title, description, action, neutral } : lastContent.current

  return (
    <section
      role={content.neutral ? 'status' : 'alert'}
      inert={!visible}
      className={`${panel ? 'flex h-full w-full flex-col items-center justify-center gap-3 px-8 py-6 text-center' : 'flex h-full w-full items-center justify-between gap-2 px-2 py-1.5 text-left'} rounded-lg border ${content.neutral ? 'border-primary-l2/20 bg-primary-b5 text-primary-l2' : 'border-[#ed7887]/30 bg-[#ed1221]/15 text-[#ffd2d8]'} ${visible ? 'error-notice-enter' : 'error-notice-exit'}`}
      onAnimationEnd={event => {
        if (!visible && event.target === event.currentTarget && event.animationName === 'error-notice-exit') setRendered(false)
      }}
    >
      <div className="min-w-0">
        <h2 className={`${panel ? 'text-lg' : 'text-xs'} font-bold text-inherit`}>{content.title}</h2>
        <p className={`${panel ? 'mt-1 text-sm' : 'text-[11px] leading-tight'} opacity-80`}>{content.description}</p>
      </div>
      {content.action && (
        <button
          type="button"
          onClick={event => {
            event.currentTarget.blur()
            content.action?.onClick()
          }}
          className={`inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-bold transition-colors focus-visible:outline-2 focus-visible:outline-white ${content.neutral ? 'border-primary-l2/40 bg-primary-b3 text-white hover:bg-primary-b3/70' : 'border-[#ed7887]/40 bg-[#ed1221]/20 text-[#ffe4e8] hover:bg-[#ed1221]/35 active:bg-[#ed1221]/45'}`}
        >
          <ActionIcon kind={content.action.kind} />
          {content.action.kind === 'retry' ? 'Retry' : 'Revert'}
        </button>
      )}
    </section>
  )
}

export default ErrorNotice
