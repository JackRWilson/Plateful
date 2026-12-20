import { emptyDraft, type MealDraft } from '../db/meals'
import type { Ingredient } from '../db/types'
import { parseIngredientLine, parseIngredientLines } from './ingredients'
import { cleanScannedIngredient, UNSURE } from './ocr/amounts'

export class BlockedError extends Error {}

/**
 * Tries to read a recipe straight from its page. Most sites do not send CORS
 * headers, so the browser will usually refuse; callers fall back to pasting.
 */
export async function importFromUrl(url: string): Promise<MealDraft | null> {
  let html: string
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(12000), credentials: 'omit' })
    if (!res.ok) throw new Error(String(res.status))
    html = await res.text()
  } catch {
    throw new BlockedError()
  }
  return recipeFromHtml(html, url)
}

/** Accepts whatever the user managed to copy: recipe data, page source, or plain text. */
export function recipeFromPaste(text: string, url: string | null = null): MealDraft | null {
  const s = text.trim()
  if (!s) return null
  if (/^[[{]/.test(s)) {
    const recipe = findRecipe(parseJson(s))
    if (recipe) return fromStructured(recipe, url)
  }
  if (/<(html|head|body|script|div|li|p)\b/i.test(s)) return recipeFromHtml(s, url)
  return recipeFromText(s, url)
}

export function recipeFromHtml(html: string, url: string | null = null): MealDraft | null {
  // DOMParser never runs scripts or loads images, so untrusted pages are inert.
  const doc = new DOMParser().parseFromString(html, 'text/html')
  for (const script of doc.querySelectorAll('script[type*="ld+json"]')) {
    const recipe = findRecipe(parseJson(script.textContent ?? ''))
    if (recipe) return fromStructured(recipe, url)
  }
  return fromMicrodata(doc, url)
}

type Json = Record<string, unknown>

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    try {
      // Some sites emit raw line breaks inside strings, which strict JSON rejects.
      return JSON.parse(text.replace(/[\u0000-\u001f]+/g, ' '))
    } catch {
      return null
    }
  }
}

function findRecipe(node: unknown, depth = 0): Json | null {
  if (!node || typeof node !== 'object' || depth > 6) return null
  if (Array.isArray(node)) {
    for (const n of node) {
      const hit = findRecipe(n, depth + 1)
      if (hit) return hit
    }
    return null
  }
  const obj = node as Json
  if (asArray(obj['@type']).some((t) => typeof t === 'string' && /(^|\/)Recipe$/i.test(t))) return obj
  return findRecipe(obj['@graph'] ?? obj.mainEntity ?? obj.mainEntityOfPage, depth + 1)
}

const asArray = (v: unknown): unknown[] => (Array.isArray(v) ? v : v === undefined || v === null ? [] : [v])

function cleanText(v: unknown): string {
  if (typeof v !== 'string' && typeof v !== 'number') return ''
  const s = String(v)
  if (!/[<&]/.test(s)) return s.replace(/\s+/g, ' ').trim()
  // Decode twice: many sites double-escape, e.g. "&amp;frac12;".
  const decode = (x: string) => new DOMParser().parseFromString(x, 'text/html').body.textContent ?? ''
  return decode(decode(s)).replace(/\s+/g, ' ').trim()
}

function instructionSteps(v: unknown): string[] {
  return asArray(v).flatMap((step): string[] => {
    if (typeof step === 'string') {
      return step
        .replace(/<\/(p|li|div)>|<br\s*\/?>/gi, '\n')
        .split(/\r?\n+/)
        .map(cleanText)
        .map(stripStepNumber)
        .filter(Boolean)
    }
    if (!step || typeof step !== 'object') return []
    const s = step as Json
    if (s.itemListElement) return instructionSteps(s.itemListElement)
    const text = stripStepNumber(cleanText(s.text ?? s.name))
    return text ? [text] : []
  })
}

/** ISO 8601 durations, e.g. PT1H30M. */
export function durationMinutes(v: unknown): number | null {
  const m = typeof v === 'string' && v.match(/^P(?:(\d+)D)?(?:T(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:\d+(?:\.\d+)?S)?)?$/i)
  if (!m) return null
  return Math.round(Number(m[1] ?? 0) * 1440 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0)) || null
}

const firstNumber = (v: unknown) => {
  const n = Number(asArray(v).map(String).join(' ').match(/\d+/)?.[0])
  return n > 0 ? n : null
}

const safeUrl = (u: unknown) => (typeof u === 'string' && /^https?:\/\//i.test(u) ? u : null)

function fromStructured(r: Json, url: string | null): MealDraft | null {
  const ingredients = asArray(r.recipeIngredient ?? r.ingredients).map(cleanText).filter(Boolean).map(parseIngredientLine)
  const steps = instructionSteps(r.recipeInstructions)
  const name = cleanText(r.name)
  if (!name && !ingredients.length) return null
  return {
    ...emptyDraft(),
    name,
    ingredients,
    steps,
    prepMinutes: durationMinutes(r.prepTime),
    cookMinutes: durationMinutes(r.cookTime) ?? (r.prepTime ? null : durationMinutes(r.totalTime)),
    servings: firstNumber(r.recipeYield),
    tags: asArray(r.recipeCategory).flatMap((c) => cleanText(c).split(',')).map((t) => t.trim()).filter(Boolean).slice(0, 3),
    sourceUrl: url ?? safeUrl(r.url),
  }
}

function fromMicrodata(doc: Document, url: string | null): MealDraft | null {
  const root = doc.querySelector('[itemtype*="schema.org/Recipe" i]')
  if (!root) return null
  const texts = (prop: string) => [...root.querySelectorAll(`[itemprop="${prop}"]`)].map((el) => cleanText(el.textContent)).filter(Boolean)
  const ingredients = [...texts('recipeIngredient'), ...texts('ingredients')].map(parseIngredientLine)
  if (!ingredients.length) return null
  const items = [...root.querySelectorAll('[itemprop="recipeInstructions"] li')].map((el) => cleanText(el.textContent)).filter(Boolean)
  return {
    ...emptyDraft(),
    name: texts('name')[0] ?? '',
    ingredients,
    steps: (items.length ? items : texts('recipeInstructions')).map(stripStepNumber),
    sourceUrl: url,
  }
}

const HEADING = {
  ingredients: /^(ingredients?|what you('|’)?ll need|you will need)\b.{0,12}$/i,
  steps: /^(directions?|instructions?|methods?|preparation|steps?|how to make.{0,40})\s*:?$/i,
  // Where the recipe ends on a page pasted whole.
  end: /^(notes?|nutrition.{0,24}|comments?|reviews?|equipment|video|did you make this.*|tips?|more recipes|related.{0,20}|leave a .*|share this.*|tags?)\s*:?$/i,
}
const STEP_NUMBER = /^(?:step\s*)?\d{1,2}\s*[.):]\s+|^step\s+\d{1,2}\s+/i
const stripStepNumber = (s: string) => s.replace(STEP_NUMBER, '').replace(/^[•·▪*]\s*/, '').trim()
const startsWithAmount = (l: string) => /^[•·▪*\-–▢☐□\s]*(\d|[¼½¾⅓⅔⅛⅜⅝⅞]|an? (pinch|handful|dash)|(tsp|tbsp|[ct])\.? [a-z]{3})/i.test(l) && !STEP_NUMBER.test(l)

/** Blanks printed on recipe cards. Longer labels first, so "cook time" is not read as a title. */
const CARD_LABEL = /\b(from the kitchen of|from|recipe(?: for)?|serves|servings|yield|makes|oven temp(?:erature)?|prep(?:aration)? time|cook(?:ing)? time|total time)\b\s*[:.]*\s*/gi

interface CardFields {
  name?: string
  servings?: number | null
  prep?: number | null
  cook?: number | null
}

const spokenMinutes = (s: string) => {
  const hours = Number(s.match(/(\d+(?:\.\d+)?)\s*h/i)?.[1] ?? 0)
  const minutes = Number(s.match(/(\d+)\s*m/i)?.[1] ?? (hours ? 0 : s.match(/\d+/)?.[0] ?? 0))
  return Math.round(hours * 60 + minutes) || null
}

/** "4-6" often loses its dash, and nobody serves 46. */
const cardServings = (s: string) => {
  const digits = s.match(/\d+/)?.[0]
  if (!digits) return null
  return Number(/^[1-9]{2}$/.test(digits) && digits[0] < digits[1] && Number(digits) > 24 && Number(digits) % 12 ? digits[0] : digits) || null
}

/** Takes the filled-in blanks of a recipe card out of the lines above the ingredients. */
function takeCardFields(lines: string[]): { fields: CardFields; rest: string[] } {
  const fields: CardFields = {}
  const rest: string[] = []
  for (const line of lines) {
    const labels = [...line.matchAll(CARD_LABEL)]
    // A label opens the line and is either in capitals or followed by a colon or number; "From-scratch rolls" is a title.
    const first = labels[0]
    if (!first || first.index > 0 || !(first[1] === first[1].toUpperCase() || /[:.]/.test(first[0]) || /^(serves|servings|makes|yield|prep|cook|total)\b.*\d/i.test(line))) {
      rest.push(line)
      continue
    }
    labels.forEach((m, i) => {
      const value = line.slice(m.index + m[0].length, labels[i + 1]?.index).trim()
      const label = m[1].toLowerCase()
      if (!value) return
      if (label.startsWith('recipe')) fields.name = value
      else if (/^(serv|yield|makes)/.test(label)) fields.servings = cardServings(value)
      else if (label.startsWith('prep')) fields.prep = spokenMinutes(value)
      else if (label.startsWith('cook')) fields.cook = spokenMinutes(value)
      else if (label.startsWith('oven')) rest.push(`Oven temperature: ${value}`)
    })
  }
  return { fields, rest }
}

/**
 * Best-effort split of copied or scanned text. The user always reviews the result.
 * `scanned` also repairs the ways handwriting gets misread.
 */
export function recipeFromText(text: string, url: string | null = null, scanned = false): MealDraft | null {
  const unsure = new Set<string>()
  const all = text
    .split(/\r?\n/)
    .map((l) => {
      const line = l.replaceAll(UNSURE, '').replace(/\s+/g, ' ').trim()
      if (l.includes(UNSURE)) unsure.add(line)
      return line
    })
    .filter(Boolean)
  if (!all.length) return null
  const { fields, rest: lines } = takeCardFields(all)

  const isIngredient = (l: string) => startsWithAmount(scanned ? cleanScannedIngredient(l) : l)
  const ingredientsAt = lines.findIndex((l) => HEADING.ingredients.test(l))
  const stepsAt = lines.findIndex((l, i) => i > ingredientsAt && HEADING.steps.test(l))
  let name = ''
  let ingredientLines: string[] = []
  let stepLines: string[] = []

  if (ingredientsAt >= 0 || stepsAt >= 0) {
    const first = ingredientsAt >= 0 ? ingredientsAt : stepsAt
    const title = lines.slice(0, first).findIndex((l) => /\p{L}{3}/u.test(l) && !isIngredient(l))
    name = lines[title] ?? ''
    // Only the directions are labelled: everything between the title and them is the list.
    if (ingredientsAt < 0) ingredientLines = lines.slice(title + 1, stepsAt)
    if (ingredientsAt >= 0) ingredientLines = lines.slice(ingredientsAt + 1, stepsAt >= 0 ? stepsAt : undefined)
    if (stepsAt >= 0) stepLines = lines.slice(stepsAt + 1)
    else {
      // No directions heading: the ingredient list stops at the first sentence-like line.
      const split = ingredientLines.findIndex((l) => !startsWithAmount(l) && (STEP_NUMBER.test(l) || l.length > 45))
      if (split >= 0) {
        stepLines = ingredientLines.slice(split)
        ingredientLines = ingredientLines.slice(0, split)
      }
    }
  } else {
    const [first = '', ...rest] = lines
    const body = isIngredient(first) ? lines : rest
    if (body !== lines) name = first
    // Short lines in among the measured ones, like "Salt and pepper", belong to the list too.
    // A full sentence ends the list, so "1 cup, mix well" inside the method stays there.
    const sentence = body.findIndex((l, i) => i > 0 && !isIngredient(l) && (l.length > 40 || /^(mix|add|bake|heat|preheat|combine|stir|cream|beat|cook|place|put)\b/i.test(l)))
    const items = sentence < 0 ? body : body.slice(0, sentence)
    const last = items.findLastIndex(isIngredient)
    const listed = (l: string, i: number) => i <= last && (isIngredient(l) || (l.length < 32 && !/[.!]$/.test(l) && i > body.findIndex(isIngredient)))
    ingredientLines = body.filter(listed)
    stepLines = body.filter((l, i) => !listed(l, i))
  }

  const trim = (ls: string[]) => {
    const end = ls.findIndex((l) => HEADING.end.test(l))
    return end >= 0 ? ls.slice(0, end) : ls
  }
  const review: string[] = []
  const ingredients = trim(ingredientLines).flatMap((line) => {
    const clean = scanned ? cleanScannedIngredient(line) : line
    if (clean.length >= 140 || /:$/.test(clean)) return []
    const parsed = parseIngredientLines(clean)
    if (scanned) review.push(...parsed.filter((i) => unsure.has(line) || looksIncomplete(i)).map((i) => i.id))
    return parsed
  })
  return {
    ...emptyDraft(),
    name: (fields.name ?? name).slice(0, 120),
    servings: fields.servings ?? null,
    prepMinutes: fields.prep ?? null,
    cookMinutes: fields.cook ?? null,
    ingredients,
    review,
    steps: joinWrapped(trim(stepLines)).map((s) => (scanned ? s.replace(/(\d)[oO]\b/g, '$10') : s)),
    sourceUrl: url,
  }
}

/** Foods people list without an amount. */
const NO_AMOUNT = /\b(salt|pepper|to taste|juice|zest|rind|optional|for (the|serving|garnish|frying|greasing)|spray|garnish|toppings?)\b/i

/** Whether an amount or word seems to have gone missing in a scan. */
const looksIncomplete = (i: Ingredient) =>
  (i.quantity === null && (i.unit !== '' || !NO_AMOUNT.test(i.name))) || !/\p{L}{3}/u.test(i.name) || /["“”/#{}=]/.test(i.name)

/** Rejoins steps that a page or photo broke across several lines. */
function joinWrapped(lines: string[]): string[] {
  const numbered = lines.filter((l) => STEP_NUMBER.test(l)).length >= 2
  const steps: string[] = []
  for (const line of lines) {
    const previous = steps.at(-1)
    const continues = previous !== undefined && !STEP_NUMBER.test(line) && (numbered || !/[.!?:)]$/.test(previous))
    const text = stripStepNumber(line)
    if (!text) continue
    // A hyphen at the end of a line splits one word.
    if (continues) steps[steps.length - 1] = /\p{L}-$/u.test(previous) ? previous.slice(0, -1) + text : `${previous} ${text}`
    else steps.push(text)
  }
  return steps
}

/**
 * A bookmark that runs on the recipe page itself, where CORS does not apply.
 * It copies only the recipe data, ready to paste into Plateful.
 */
export const BOOKMARKLET = `javascript:(()=>{const f=n=>{if(!n||typeof n!='object')return;if(Array.isArray(n)){for(const x of n){const r=f(x);if(r)return r}return}return [].concat(n['@type']).includes('Recipe')?n:f(n['@graph'])};let r;for(const s of document.querySelectorAll('script[type*="ld+json"]')){try{r=f(JSON.parse(s.textContent))}catch(e){}if(r)break}if(!r)return alert('No recipe data found on this page. Copy the page text instead.');const t=JSON.stringify({'@type':'Recipe',name:r.name,recipeIngredient:r.recipeIngredient,recipeInstructions:r.recipeInstructions,prepTime:r.prepTime,cookTime:r.cookTime,totalTime:r.totalTime,recipeYield:r.recipeYield,recipeCategory:r.recipeCategory,url:location.href});navigator.clipboard.writeText(t).then(()=>alert('Recipe copied. Paste it into Plateful.'),()=>prompt('Copy this, then paste it into Plateful:',t))})()`
