import { CLASSES, type Reading } from './engine'
import { VOCABULARY } from './vocabulary'

// Thresholds come from comparing readings of real cards with what the cards say.
/** Below this, the reader was close to picking a different number or unit. */
const UNSURE_CHARACTER = 0.55
/** Between characters, a low score means there was a mark the reader could not name, often a small fraction. */
const UNSURE_GAP = 0.45
/** A line read this clearly is trusted even when it holds words we don't know. */
const CRISP = 0.95

const isKnown = (word: string) => {
  const w = word.toLowerCase()
  return [w, w.replace(/s$/, ''), w.replace(/es$/, '')].some((x) => VOCABULARY.has(x))
}

/** Whether a person should check this line: the reader hesitated over the amount, lost part of the line, or made up a word. */
export function isDoubtful({ text, steps, logits, length }: Reading, corrected: string): boolean {
  const certainty = Array.from({ length }, (_, t) => {
    let best = -Infinity
    for (let c = 0; c < CLASSES; c++) best = Math.max(best, logits[t * CLASSES + c])
    return Math.exp(best)
  })
  const read = new Set(steps)
  const gapsBelow = (limit: number, from = 0, to = length) => certainty.filter((p, t) => t >= from && t < to && !read.has(t) && p < limit).length

  // The amount: everything up to the first whole word, ignoring ticks and stars in the margin.
  const start = text.match(/^[\s*+•×]*/)![0].length
  const amount = text.slice(start).match(/^(?:[^\p{L}]|\p{L}(?!\p{L}))*/u)![0].trimEnd()
  for (let i = start; i < start + amount.length; i++) {
    if (/[\p{L}\d/+]/u.test(text[i]) && certainty[steps[i]] < UNSURE_CHARACTER) return true
  }
  if (amount) {
    // Up to the unit, where a fraction squeezed in beside the number would be.
    const unit = text.slice(start).search(/\p{L}/u)
    if (gapsBelow(UNSURE_GAP, steps[start], steps[unit > 0 ? start + unit : start + amount.length - 1])) return true
  }

  // Faint writing that came out as nothing.
  if (/\s$/.test(text) || gapsBelow(0.4) > 1) return true

  const crisp = [...text].every((c, i) => c === ' ' || certainty[steps[i]] >= CRISP)
  return !crisp && (corrected.match(/\p{L}{3,}/gu) ?? []).some((w) => !isKnown(w))
}
