import { GLYPHS } from './glyphData'
import { PLACES } from './placeData'

export function Glyph({ name, color = 'currentColor', size = 24 }: { name: string; color?: string; size?: number }) {
  return (
    <svg
      className="gl"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      style={{ color }}
      fill="currentColor"
      aria-hidden="true"
      // 앱 안에 적어 둔 도형만 들어간다. 기획 파일의 글은 여기로 오지 않는다.
      dangerouslySetInnerHTML={{ __html: GLYPHS[name] ?? GLYPHS.dot }}
    />
  )
}

export function PlaceArt({ name, palette }: { name: string; palette: readonly string[] }) {
  return (
    <svg className="pa" viewBox="0 0 96 54" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="96" height="54" fill={palette[0]} />
      {(PLACES[name] ?? PLACES._).map(([x, y, width, height, color], index) => (
        <rect key={index} x={x} y={y} width={width} height={height} fill={palette[color]} />
      ))}
    </svg>
  )
}
