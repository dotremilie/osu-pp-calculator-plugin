import type { ReactNode } from 'react'

const tones = {
  default: 'border-white/20 bg-white/10 text-white',
  loss: 'border-rose-300/25 bg-rose-300/10 text-rose-300',
  pfc: 'border-[#ffdd55]/25 bg-[#ffdd55]/10 text-[#ffdd55]',
}

function Kbd({ children, tone = 'default' }: { children: ReactNode; tone?: keyof typeof tones }) {
  return (
    <kbd className={`inline-flex h-4 min-w-4 box-border items-center justify-center rounded border px-1 font-[inherit] text-[10px] leading-none ${tones[tone]}`}>
      {children}
    </kbd>
  )
}

export default Kbd
