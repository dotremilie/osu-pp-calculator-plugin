import type { Grade } from './scoreRules'

function GradeSprite({ grade, silver, scoreType }: { grade: Grade; silver: boolean; scoreType: 'stable' | 'lazer' }) {
  const isSilver = silver && (grade === 'SS' || grade === 'S')
  const stableRank = grade === 'SS' ? (isSilver ? 'XH' : 'X') : isSilver ? 'SH' : grade
  const lazerRank = `${grade}${isSilver ? '-Silver' : ''}`
  const src = scoreType === 'stable'
    ? `/grades/stable/legacy-ranking-${stableRank}@2x.png`
    : `/grades/lazer/GradeSmall-${lazerRank}.svg`

  return (
    <img
      src={src}
      alt={`${scoreType === 'stable' ? 'Stable' : 'Lazer'} ${isSilver ? 'silver ' : ''}${grade} grade`}
      className="h-6 w-auto"
    />
  )
}

export default GradeSprite
