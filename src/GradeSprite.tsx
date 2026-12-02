import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import type { Grade } from './scoreRules'

type ScoreType = 'stable' | 'lazer'
type Direction = 'up' | 'down' | 'fade'
const GRADE_HIGHLIGHTS: Record<Grade, string> = {
  SS: '#DE31AE',
  S: '#02B5C3',
  A: '#88DA20',
  B: '#EBBD48',
  C: '#FF8E5D',
  D: '#FF5A5A',
}
const SILVER_HIGHLIGHT = '#AADFF0'
const GOLD_HIGHLIGHT = '#FFE7A8'

interface Sprite {
  src: string
  alt: string
  scoreType: ScoreType
  grade: Grade
  silver: boolean
}

export function getGradeSpritePath(scoreType: ScoreType, grade: Grade, silver: boolean): string {
  const isSilver = silver && (grade === 'SS' || grade === 'S')
  if (scoreType === 'stable') {
    const rank = grade === 'SS' ? (isSilver ? 'XH' : 'X') : isSilver ? 'SH' : grade
    return `/grades/stable/legacy-ranking-${rank}@2x.png`
  }
  return `/grades/lazer/GradeSmall-${grade}${isSilver ? '-Silver' : ''}.svg`
}

function GradeSprite({ grade, silver, scoreType }: { grade: Grade; silver: boolean; scoreType: ScoreType }) {
  const isSilver = silver && (grade === 'SS' || grade === 'S')
  const sprite: Sprite = {
    src: getGradeSpritePath(scoreType, grade, silver),
    alt: `${scoreType === 'stable' ? 'Stable' : 'Lazer'} ${isSilver ? 'silver ' : ''}${grade} grade`,
    scoreType,
    grade,
    silver: isSilver,
  }
  const previousSprite = useRef<Sprite | null>(null)
  const currentImage = useRef<HTMLImageElement>(null)
  const [outgoing, setOutgoing] = useState<{ sprite: Sprite; direction: Direction } | null>(null)
  const [highlight, setHighlight] = useState<{ src: string; color: string } | null>(null)
  const [width, setWidth] = useState<number | null>(null)

  useLayoutEffect(() => {
    const previous = previousSprite.current
    if (previous && previous.src !== sprite.src) {
      const direction = previous.scoreType === sprite.scoreType
        ? 'fade'
        : sprite.scoreType === 'lazer' ? 'up' : 'down'
      setOutgoing({ sprite: previous, direction })
      const color = previous.grade !== grade
        ? GRADE_HIGHLIGHTS[grade]
        : previous.silver !== isSilver ? (isSilver ? SILVER_HIGHLIGHT : GOLD_HIGHLIGHT) : null
      setHighlight(color ? { src: sprite.src, color } : null)
    }
    previousSprite.current = sprite

    const image = currentImage.current
    if (image?.complete && image.naturalHeight > 0) setWidth(image.getBoundingClientRect().width)
  }, [sprite.src])

  useEffect(() => {
    if (outgoing && window.matchMedia('(prefers-reduced-motion: reduce)').matches) setOutgoing(null)
  }, [outgoing])

  return (
    <span className="grade-sprite relative inline-grid h-6 shrink-0 place-items-center align-middle" style={{ width: width ?? undefined }}>
      {outgoing && (
        <span className="absolute inset-0 flex items-center justify-center">
          <img
            key={`outgoing-${outgoing.sprite.src}`}
            src={outgoing.sprite.src}
            alt=""
            aria-hidden="true"
            className={`block h-6 w-auto max-w-none grade-sprite-exit-${outgoing.direction}`}
            onAnimationEnd={event => {
              if (event.animationName.startsWith('grade-sprite-exit')) setOutgoing(null)
            }}
          />
        </span>
      )}
      <span
        className={`relative block w-max ${highlight?.src === sprite.src ? 'grade-sprite-highlight' : ''}`}
        style={highlight?.src === sprite.src ? { '--grade-highlight': highlight.color } as CSSProperties : undefined}
        onAnimationEnd={event => {
          if (event.target === event.currentTarget && event.animationName === 'grade-sprite-highlight') setHighlight(null)
        }}
      >
        <img
          key={sprite.src}
          ref={currentImage}
          src={sprite.src}
          alt={sprite.alt}
          className={`block h-6 w-auto max-w-none ${outgoing ? `grade-sprite-enter-${outgoing.direction}` : ''}`}
          onLoad={event => setWidth(event.currentTarget.getBoundingClientRect().width)}
        />
      </span>
    </span>
  )
}

export default GradeSprite
