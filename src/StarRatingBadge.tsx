import useAnimatedValue from './useAnimatedValue'

type ColorStop = readonly [rating: number, color: string]

const STAR_FORMATTER = { format: (stars: number) => stars.toFixed(2) }

const STAR_COLORS: readonly ColorStop[] = [
  [0, '#aaaaaa'],
  [0.1, '#aaaaaa'],
  [0.1, '#4290fb'],
  [1.25, '#4fc0ff'],
  [2, '#4fffd5'],
  [2.5, '#7cff4f'],
  [3.3, '#f6f05c'],
  [4.2, '#ff8068'],
  [4.9, '#ff4e6f'],
  [5.8, '#c645b8'],
  [6.7, '#6563de'],
  [7.7, '#18158e'],
  [9, '#000000'],
]

const HIGH_STAR_TEXT_COLORS: readonly ColorStop[] = [
  [9, '#f6f05c'],
  [9.9, '#ff8068'],
  [10.6, '#ff4e6f'],
  [11.5, '#c645b8'],
  [12.4, '#6563de'],
]

function interpolateColor(stars: number, stops: readonly ColorStop[]): string {
  const rating = Math.round(stars * 100) / 100

  for (let index = 1; index < stops.length; index++) {
    const [startRating, startColor] = stops[index - 1]
    const [endRating, endColor] = stops[index]

    if (rating <= endRating) {
      const progress = (rating - startRating) / (endRating - startRating)
      const start = [1, 3, 5].map(offset => parseInt(startColor.slice(offset, offset + 2), 16))
      const end = [1, 3, 5].map(offset => parseInt(endColor.slice(offset, offset + 2), 16))
      const [red, green, blue] = start.map((channel, channelIndex) =>
        Math.round(channel + (end[channelIndex] - channel) * progress),
      )

      return `rgb(${red} ${green} ${blue})`
    }
  }

  return stops[stops.length - 1][1]
}

export function getStarRatingColors(stars: number): { background: string; text: string } {
  return {
    background: interpolateColor(stars, STAR_COLORS),
    text: stars < 6.5 ? '#000000bf' : stars < 9 ? '#ffd966' : interpolateColor(stars, HIGH_STAR_TEXT_COLORS),
  }
}

function StarRatingBadge({ stars }: { stars: number }) {
  const { displayed: displayedStars } = useAnimatedValue(stars, STAR_FORMATTER)
  const colors = getStarRatingColors(displayedStars)

  return (
    <span
      aria-label={`${stars.toFixed(2)} stars`}
      className="star-rating-badge whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold select-none"
      style={{ backgroundColor: colors.background, color: colors.text }}
    >
      ★ {displayedStars.toFixed(2)}
    </span>
  )
}

export default StarRatingBadge
