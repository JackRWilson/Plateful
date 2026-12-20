import { UNSURE } from './amounts'
import { CHARACTERS, CLASSES, type Reading } from './engine'
import { PAIRS, VOCABULARY } from './vocabulary'

const indexOf = new Map(CHARACTERS.map((c, i) => [c, i]))

const addLogs = (a: number, b: number) => {
  const high = Math.max(a, b)
  return high === -Infinity ? high : high + Math.log1p(Math.exp(Math.min(a, b) - high))
}

/**
 * How well a word fits what the model saw between two time steps: the total
 * probability of every way to line its letters up with the image (CTC scoring).
 */
export function fit({ logits }: Reading, from: number, to: number, word: string): number {
  const letters = [...word].map((c) => indexOf.get(c) ?? -1)
  if (letters.includes(-1)) return -Infinity
  // Blanks go between letters: _ w _ o _ r _ d _
  const states = letters.flatMap((l) => [0, l]).concat(0)
  let row = new Float64Array(states.length).fill(-Infinity)
  row[0] = logits[from * CLASSES]
  row[1] = logits[from * CLASSES + states[1]]
  for (let t = from + 1; t < to; t++) {
    const next = new Float64Array(states.length).fill(-Infinity)
    for (let s = 0; s < states.length; s++) {
      let sum = row[s]
      if (s > 0) sum = addLogs(sum, row[s - 1])
      if (s > 1 && states[s] !== 0 && states[s] !== states[s - 2]) sum = addLogs(sum, row[s - 2])
      next[s] = sum + logits[t * CLASSES + states[s]]
    }
    row = next
  }
  return addLogs(row[row.length - 1], row[row.length - 2])
}

function editDistance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const next = [i]
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    row = next
  }
  return row[b.length]
}

/**
 * For words misread with confidence, where the image is no help: the one recipe
 * word a letter away, or two letters away if it completes a familiar pair.
 */
export function nearestWord(word: string, inPair: (w: string) => boolean): string | null {
  const within = (limit: number, test: (w: string) => boolean) =>
    [...VOCABULARY].filter((w) => Math.abs(w.length - word.length) <= limit && test(w) && editDistance(word, w) <= limit)
  if (word.length >= 6 && !/(ed|ing|er|ly|s)$/.test(word)) {
    const close = within(1, () => true)
    if (close.length === 1) return close[0]
  }
  const paired = word.length >= 5 ? within(2, inPair) : []
  return paired.length === 1 ? paired[0] : null
}

/** Rejoins words that were detected in two pieces: "mo lasses". */
export const mergeSplitWords = (text: string) =>
  text.replace(new RegExp(`(\\p{L}{2,})(${UNSURE}?) (\\p{L}{3,})`, 'gu'), (all, a: string, mark: string, b: string) => {
    const known = (w: string) => VOCABULARY.has(w.toLowerCase())
    return known(a + b) && !known(b) ? a + b + mark : all
  })

const matchCase = (word: string, like: string) =>
  like.length > 1 && like === like.toUpperCase() ? word.toUpperCase() : /^\p{Lu}/u.test(like) ? word[0].toUpperCase() + word.slice(1) : word

interface Word {
  text: string
  from: number
  to: number
}

function splitWords(reading: Reading): (Word | string)[] {
  const { text, steps, length } = reading
  return [...text.matchAll(/\p{L}[\p{L}.]*|[^\p{L}]+/gu)].map((m) => {
    const start = m.index
    const end = start + m[0].length
    if (!/\p{L}/u.test(m[0])) return m[0]
    // Include the gap up to the neighbouring characters: a missed letter hides there.
    return {
      text: m[0],
      from: start ? steps[start - 1] + 1 : 0,
      to: end < text.length ? Math.max(steps[end], steps[end - 1] + 1) : Math.max(length, steps[end - 1] + 1),
    }
  })
}

/**
 * How far below the literal reading a recipe word may score and still replace it.
 * On real cards, right answers landed within 3 and wrong ones beyond 6.
 */
const SLACK = 5
const PAIR_BONUS = 4

/** Replaces misread words with recipe words, but only where the image supports it. */
export function correctReading(reading: Reading): string {
  const parts = splitWords(reading)
  const known = (w: string) => VOCABULARY.has(w.toLowerCase())

  // "avo cado": a gap in the handwriting split one word in two.
  for (let i = 0; i + 2 < parts.length; i++) {
    const [a, gap, b] = [parts[i], parts[i + 1], parts[i + 2]]
    if (typeof a === 'string' || typeof b === 'string' || gap !== ' ') continue
    if (known(a.text + b.text) && !(known(a.text) && known(b.text))) parts.splice(i, 3, { text: a.text + b.text, from: a.from, to: b.to })
  }

  const words = parts.filter((p): p is Word => typeof p !== 'string')
  const result = new Map<Word, string>()
  const textAt = (i: number) => words[i] && (result.get(words[i]) ?? words[i].text).replace(/\./g, '').toLowerCase()
  const inPair = (i: number, w: string) => PAIRS.has(`${textAt(i - 1)} ${w}`) || PAIRS.has(`${w} ${textAt(i + 1)}`)

  /** The recipe word that best matches a stretch of the line, allowing for capitals. */
  const bestWord = (i: number, from: number, to: number, like: string, only?: (w: string) => boolean) => {
    let best = { word: '', score: -Infinity }
    for (const candidate of VOCABULARY) {
      if (Math.abs(candidate.length - like.length) > 2 || (only && !only(candidate))) continue
      const cased = matchCase(candidate, like)
      let score = fit(reading, from, to, cased)
      if (cased !== candidate) score = Math.max(score, fit(reading, from, to, candidate))
      if (i >= 0 && inPair(i, candidate)) score += PAIR_BONUS
      if (score > best.score) best = { word: cased, score }
    }
    return best
  }

  // Twice, so a word fixed on the first pass can help its neighbour on the second.
  for (let pass = 0; pass < 2; pass++) {
    words.forEach((word, i) => {
      const plain = word.text.replace(/\./g, '').toLowerCase()
      if (plain.length < 3 || result.has(word) || inPair(i, plain)) return
      const asRead = fit(reading, word.from, word.to, word.text)
      // Never trade one real word for another without a familiar pair to justify it.
      if (known(plain)) {
        const { word: swap, score } = bestWord(i, word.from, word.to, plain, (w) => inPair(i, w))
        if (score > asRead) result.set(word, matchCase(swap, word.text))
        return
      }
      const single = bestWord(i, word.from, word.to, word.text)
      if (single.score > asRead - SLACK) result.set(word, single.word)
      else if (plain.length >= 8) {
        const pair = splitInTwo(word)
        if (pair && pair.score > asRead - SLACK) result.set(word, pair.text)
      }
      // Leave crisp, confident readings alone: they are usually real words missing from the list.
      if (!result.has(word) && asRead < -0.2) {
        const near = nearestWord(plain, (w) => inPair(i, w))
        if (near) result.set(word, matchCase(near, word.text))
      }
    })
  }

  /** "tomatoes+juice": two words written without a gap, perhaps around a plus sign. */
  function splitInTwo(word: Word): { text: string; score: number } | null {
    const start = reading.steps.findIndex((s) => s >= word.from)
    let best: { text: string; score: number } | null = null
    for (let k = 3; k < word.text.length - 2; k++) {
      for (const plus of [false, true]) {
        if (plus && !/[t+f]/.test(word.text[k])) continue
        const middle = reading.steps[start + k]
        const resume = plus ? reading.steps[start + k + 1] : middle
        if (resume === undefined || middle - word.from < 4 || word.to - resume < 4) continue
        const left = bestWord(-1, word.from, middle, word.text.slice(0, k))
        const right = bestWord(-1, resume, word.to, word.text.slice(plus ? k + 1 : k))
        const score = left.score + right.score
        if (!best || score > best.score) best = { text: `${left.word}${plus ? ' + ' : ' '}${right.word}`, score }
      }
    }
    return best
  }

  return parts.map((p) => (typeof p === 'string' ? p : (result.get(p) ?? p.text))).join('')
}
