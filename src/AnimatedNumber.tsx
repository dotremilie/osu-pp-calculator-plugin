import useAnimatedValue from './useAnimatedValue'

interface AnimatedNumberProps {
  value: number
  formatter: { format(value: number): string }
  highlight?: boolean
  prefix?: string
  suffix?: string
}

function AnimatedNumber({ value, formatter, highlight = false, prefix = '', suffix = '' }: AnimatedNumberProps) {
  const { displayed, animationTarget } = useAnimatedValue(value, formatter)

  return (
    <span className="tabular-nums">
      <span key={animationTarget ?? 'initial'} className={highlight && animationTarget !== null ? 'value-update' : ''}>
        {prefix}{formatter.format(displayed)}{suffix}
      </span>
    </span>
  )
}

export default AnimatedNumber
