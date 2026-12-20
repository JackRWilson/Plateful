import { UNSURE } from './amounts'
import type { Box, Reading } from './engine'

export interface Line {
  box: Box
  reading: Reading
}

/** Position along the text direction, and down the page, with the photo's tilt removed. */
interface Placed extends Line {
  left: number
  right: number
  y: number
}

const AMOUNT_START = /^[*+•]?\s*(\d|[¼½¾⅓⅔⅛]|[YyVv][\dz]|[Il|]\s?([a-z]{3}|[TtCc]\b))/

/** Starts like an ingredient, even if its amount was missed. */
const SIDE_ITEM = /^([\d¼½¾⅓⅔⅛]+[\d/\s]*[a-z]|[ctT]\.? [a-z]{3})/
const HEADING = /^(ingredients|directions|instructions|method)\W*$/i

function place(lines: Line[]): Placed[] {
  const angles = lines.map((l) => l.box.angle).sort((a, b) => a - b)
  const tilt = angles[angles.length >> 1] ?? 0
  const cos = Math.cos(tilt)
  const sin = Math.sin(tilt)
  return lines.map((l) => {
    const x = l.box.cx * cos + l.box.cy * sin
    return { ...l, left: x - l.box.width / 2, right: x + l.box.width / 2, y: l.box.cy * cos - l.box.cx * sin }
  })
}

function toRows(lines: Placed[]): Placed[][] {
  const heights = lines.map((l) => l.box.height).sort((a, b) => a - b)
  const tolerance = (heights[heights.length >> 1] ?? 0) * 0.5
  const rows: Placed[][] = []
  for (const line of [...lines].sort((a, b) => a.y - b.y)) {
    const row = rows.at(-1)
    const rowY = row ? row.reduce((sum, l) => sum + l.y, 0) / row.length : 0
    if (row && line.y - rowY < tolerance) row.push(line)
    else rows.push([line])
  }
  return rows.map((r) => r.sort((a, b) => a.left - b.left))
}

/** The left edge of a second column: a place where several rows start a new line of text. */
function findColumn(rows: Placed[][]): { x: number; tolerance: number; first: number; last: number } | null {
  const all = rows.flat()
  const width = Math.max(...all.map((l) => l.right)) - Math.min(...all.map((l) => l.left))
  const tolerance = width * 0.05
  const starts = rows.flatMap((row, index) => row.slice(1).map((l) => ({ x: l.left, index })))
  let best: typeof starts = []
  for (const s of starts) {
    const near = starts.filter((o) => Math.abs(o.x - s.x) <= tolerance)
    if (near.length > best.length) best = near
  }
  if (new Set(best.map((s) => s.index)).size < 3) return null
  const indexes = best.map((s) => s.index)
  return { x: best.reduce((sum, s) => sum + s.x, 0) / best.length, tolerance, first: Math.min(...indexes), last: Math.max(...indexes) }
}

const charX = (l: Placed, i: number) => l.left + (l.reading.steps[i] / l.reading.length) * (l.right - l.left)

/** Index in the text where a second column begins, if this line runs across both. */
function columnBreak(line: Placed, x: number, tolerance: number): number | null {
  const { text } = line.reading
  if (line.left > x - tolerance * 2 || line.right < x + tolerance * 2) return null
  let best: number | null = null
  for (let i = 3; i < text.length - 2; i++) {
    const distance = Math.abs(charX(line, i) - x)
    if (distance > tolerance * 2 || text[i] === ' ' || /[\d/(]/.test(text[i - 1]) || !AMOUNT_START.test(text.slice(i))) continue
    if (best === null || distance < Math.abs(charX(line, best) - x)) best = i
  }
  return best
}

function cut(line: Placed, index: number): [Box, Box] {
  const { box } = line
  const x = (charX(line, index - 1) + charX(line, index)) / 2
  const at = Math.min(Math.max((x - line.left) / box.width, 0.02), 0.98)
  const part = (from: number, to: number): Box => {
    const shift = ((from + to) / 2 - 0.5) * box.width
    return { ...box, cx: box.cx + shift * Math.cos(box.angle), cy: box.cy + shift * Math.sin(box.angle), width: (to - from) * box.width }
  }
  return [part(0, at), part(at, 1)]
}

/** Lines that were detected as one but hold two things, as the boxes to read again. */
export function linesToSplit(lines: Line[]): Map<Line, [Box, Box]> {
  const placed = place(lines)
  const original = new Map(placed.map((p, i) => [p, lines[i]]))
  const rows = toRows(placed)
  const splits = new Map<Line, [Box, Box]>()
  for (const p of placed) {
    // "INGREDIENTS" printed on a card, with the first ingredient written beside it.
    const label = p.reading.text.match(/^(ingredients|directions|instructions)[.:]?\s*(?=\S)/i)
    if (label && label[0].length < p.reading.text.length - 2) splits.set(original.get(p)!, cut(p, label[0].length))
  }
  const column = findColumn(rows)
  if (!column) return splits
  // The row just above may hold a heading with the first line of both columns beside it.
  const nearby = new Set(rows.slice(Math.max(0, column.first - 1), column.last + 2).flat())
  for (const p of placed) {
    if (!nearby.has(p) || /^(serves|prep|cook|total|yield)/i.test(p.reading.text)) continue
    const index = splits.has(original.get(p)!) ? null : columnBreak(p, column.x, column.tolerance)
    if (index !== null) splits.set(original.get(p)!, cut(p, index))
  }
  return splits
}

/** Joins lines in reading order: across each row, except side-by-side columns go one after the other. */
export function readingOrder(lines: (Line & { text: string; unsure?: boolean })[]): string {
  const texts = new Map<Box, string>(lines.map((l) => [l.box, l.text]))
  const unsure = new Set(lines.filter((l) => l.unsure).map((l) => l.box))
  const rows = toRows(place(lines))
  if (!rows.length) return ''
  // Two ingredients can share a row without there being enough rows to call it a column.
  const join = (row: Placed[]) =>
    row.reduce((line, l, i) => {
      const text = texts.get(l.box)!.trim() + (unsure.has(l.box) ? UNSURE : '')
      const apart = i > 0 && l.left - row[i - 1].right > l.box.height * 1.5 && SIDE_ITEM.test(text)
      return line && text ? `${line}${apart ? '\n' : ' '}${text}` : line || text
    }, '')
  const column = findColumn(rows)
  if (!column) return rows.map(join).filter(Boolean).join('\n')

  const isRight = (l: Placed) => l.left >= column.x - column.tolerance * 2
  // Either column can run on below the other, until something spans both.
  let end = column.last + 1
  while (end < rows.length && rows[end].every((l) => !HEADING.test(texts.get(l.box)!) && (isRight(l) || l.right < column.x + column.tolerance))) end++
  const region = rows.slice(column.first, end)
  return [
    ...rows.slice(0, column.first).map(join),
    ...region.flatMap((row) => {
      const left = row.filter((l) => !isRight(l))
      // A heading beside the first ingredient still gets its own line.
      const heading = left.length > 1 && HEADING.test(texts.get(left[0].box)!) ? [left.shift()!] : []
      return [join(heading), join(left)]
    }),
    ...region.map((row) => join(row.filter(isRight))),
    ...rows.slice(end).map(join),
  ]
    .filter(Boolean)
    .join('\n')
}
