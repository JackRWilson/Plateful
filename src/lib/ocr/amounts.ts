import { matchUnit } from '../units'
import { VOCABULARY } from './vocabulary'

/** Ends a line of scanned text that the reader was not certain about. A private character, so it can't occur in a recipe. */
export const UNSURE = '\uE000'

const SMALL_UNIT = String.raw`(?=\s*(?:[tTcC+]|tsp|tbsp|cup|teasp|tablesp)(?![a-z]{3,}(?<!cups?|teaspoons?|tablespoons?))[\s.])`

/** How handwritten fractions come out when the reader has no fraction to match them to. */
const FRACTIONS: [RegExp, string][] = [
  [/^[YyVvh]\s?[2zZ](?![a-z\d])/, '½'],
  [/^[YyVv]\s?4(?!\d)/, '¼'],
  [/^[YyVv]\s?3(?!\d)/, '⅓'],
  [/^3\s?[YyVv]4(?!\d)/, '¾'],
  // Nobody measures 12 teaspoons or 14 cups; the slash of 1/2 or 1/4 went missing.
  [new RegExp(`^12${SMALL_UNIT}`), '½'],
  [new RegExp(`^14${SMALL_UNIT}`), '¼'],
  [new RegExp(`^34${SMALL_UNIT}`), '¾'],
  [new RegExp(`^13${SMALL_UNIT}`), '⅓'],
]
const MIXED: [RegExp, string][] = [
  [new RegExp(`^(\\d)\\s?(?:[YyVv]?[2zZ]|[14]2|h|½)${SMALL_UNIT}`), '$1½'],
  [new RegExp(`^(\\d)\\s?(?:[YyVv]4|14|4|¼)${SMALL_UNIT}`), '$1¼'],
]

/** Repairs the amount at the start of a scanned ingredient: "Y4 t. salt" becomes "¼ tsp salt". */
export function cleanScannedIngredient(line: string): string {
  let s = line
    .replace(/\s+/g, ' ')
    // "1 28 oz" run together.
    .replace(/^[1Il](\d{2})[0oO][z2Z]\b/, '1 $1 oz')
    // "7oz" and "28 oz" come out as "702" and "2802".
    .replace(/(?<![\d/])(\d{1,2})\s?[0oO][z2Z]\b/g, '$1 oz')
    .replace(/\b[1Il][bl]s?\b\.?/g, (m) => (/b/.test(m) ? 'lbs' : m))
    // "garlic - minced"
    .replace(/(\p{L})\s*[-–—]\s+(?=\p{L})/gu, '$1, ')
    .trim()
    // A star or tick in the margin.
    .replace(/^(?:[*•×x+]\s*|t\s+)(?=[\dIl¼½¾⅓⅔YyVvh])/, '')
    // A speck after the unit: "2 T' chili powder".
    .replace(/([tTcC])['’`](?=\s)/, '$1')

  // A faint 1 leaves just the slash: "/2 cup", "/ cup".
  s = s.replace(/^\/\s?([234])(?=\s)/, '1/$1').replace(/^\/\s?(?=[a-zA-Z])/, '1 ')

  for (const [pattern, value] of [...FRACTIONS, ...MIXED]) {
    if (pattern.test(s)) {
      s = s.replace(pattern, `${value} `)
      break
    }
  }
  // A lone stroke is a 1: "I can", "l bay leaf", "IT. oil", and "Ired pepper" but not "Italian".
  s = s.replace(/^[Il|!](?=[\s.]|[TtCc][.\s])\.?\s*/, '1 ')
  const run = s.match(/^[Il|](\p{Ll}{3,})/u)
  if (run && VOCABULARY.has(run[1]) && !VOCABULARY.has(s.split(/\W/)[0].toLowerCase())) s = `1 ${s.slice(1)}`

  // One-letter units. T is a tablespoon and t a teaspoon; a crossed t can read as "+", a T as "F".
  const unit = s.match(/^([\d\s./¼½¾⅓⅔⅛-]*[\d¼½¾⅓⅔⅛])\s*([tTFcC+])(?:\.\s*|\s+)(?=\S)/)
  if (unit) s = `${unit[1]} ${{ t: 'tsp', '+': 'tsp', T: 'tbsp', F: 'tbsp', c: 'cup', C: 'cup' }[unit[2]]} ${s.slice(unit[0].length)}`

  // "28 oz 2 tbsp paste" or "2o p2 2 tbsp paste": whatever is ahead of the last measured amount was crossed out.
  const struck = s.match(/^[^(]*?[a-zA-Z][^(]*?\s?(?=[\d¼½¾⅓⅔⅛]+\s?[tTFcC]\.?\s\p{L}{3})/u)
  if (struck && struck[0].length <= 10 && !struck[0].split(/\W+/).some((w) => w.length > 2 && VOCABULARY.has(w))) {
    return cleanScannedIngredient(s.slice(struck[0].length))
  }

  s = s.replace(/^([\d\s./¼½¾⅓⅔⅛-]+)[fl1i]sp\b/i, '$1tsp')

  // Two measured amounts in a row means the first was crossed out.
  const measured = [...s.matchAll(/([\d¼½¾⅓⅔⅛][\d\s./¼½¾⅓⅔⅛]*)\s?([a-zA-Z]+)\.?(?=\s)/g)].filter((m) => matchUnit(m[2]))
  if (measured.length > 1 && measured[1].index <= measured[0].index + measured[0][0].length + 2) s = s.slice(measured[1].index)
  return (
    s
      // Specks read as full stops, and stray capitals on everyday words.
      .replace(/(\p{L}{3,})\.(?=\s)/gu, '$1')
      .replace(/\p{Lu}\p{Ll}{2,}/gu, (w) => (VOCABULARY.has(w.toLowerCase()) ? w.toLowerCase() : w))
      .replace(/\bpepper fl\w{0,4}$/, 'pepper flakes')
      .replace(/ [Il|] /g, ' 1 ')
      .replace(/,(?=\S)/g, ', ')
      .replace(/\s+/g, ' ')
      .trim()
  )
}
