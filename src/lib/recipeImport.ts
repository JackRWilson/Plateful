import { emptyDraft, type MealDraft } from '../db/meals'
import { parseIngredientLine, parseIngredientLines } from './ingredients'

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
const startsWithAmount = (l: string) => /^[•·▪*\-–▢☐□\s]*(\d|[¼½¾⅓⅔⅛⅜⅝⅞]|an? (pinch|handful|dash))/i.test(l) && !STEP_NUMBER.test(l)

/** Best-effort split of OCR output or copied text. The user always reviews the result. */
export function recipeFromText(text: string, url: string | null = null): MealDraft | null {
  const lines = text.split(/\r?\n/).map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean)
  if (!lines.length) return null

  const ingredientsAt = lines.findIndex((l) => HEADING.ingredients.test(l))
  const stepsAt = lines.findIndex((l, i) => i > ingredientsAt && HEADING.steps.test(l))
  let name = ''
  let ingredientLines: string[] = []
  let stepLines: string[] = []

  if (ingredientsAt >= 0 || stepsAt >= 0) {
    const first = ingredientsAt >= 0 ? ingredientsAt : stepsAt
    name = lines.slice(0, first).find((l) => /\p{L}{3}/u.test(l)) ?? ''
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
    const [first, ...rest] = lines
    const body = startsWithAmount(first) ? lines : rest
    if (body !== lines) name = first
    ingredientLines = body.filter(startsWithAmount)
    stepLines = body.filter((l) => !startsWithAmount(l))
  }

  const trim = (ls: string[]) => {
    const end = ls.findIndex((l) => HEADING.end.test(l))
    return end >= 0 ? ls.slice(0, end) : ls
  }
  ingredientLines = trim(ingredientLines).filter((l) => l.length < 140 && !/:$/.test(l))
  return {
    ...emptyDraft(),
    name: name.slice(0, 120),
    ingredients: parseIngredientLines(ingredientLines.join('\n')),
    steps: joinWrapped(trim(stepLines)),
    sourceUrl: url,
  }
}

/** Rejoins steps that a page or photo broke across several lines. */
function joinWrapped(lines: string[]): string[] {
  const numbered = lines.filter((l) => STEP_NUMBER.test(l)).length >= 2
  const steps: string[] = []
  for (const line of lines) {
    const previous = steps.at(-1)
    const continues = previous !== undefined && !STEP_NUMBER.test(line) && (numbered || !/[.!?:)]$/.test(previous))
    const text = stripStepNumber(line)
    if (!text) continue
    if (continues) steps[steps.length - 1] = `${previous} ${text}`
    else steps.push(text)
  }
  return steps
}

/**
 * A bookmark that runs on the recipe page itself, where CORS does not apply.
 * It copies only the recipe data, ready to paste into Plateful.
 */
export const BOOKMARKLET = `javascript:(()=>{const f=n=>{if(!n||typeof n!='object')return;if(Array.isArray(n)){for(const x of n){const r=f(x);if(r)return r}return}return [].concat(n['@type']).includes('Recipe')?n:f(n['@graph'])};let r;for(const s of document.querySelectorAll('script[type*="ld+json"]')){try{r=f(JSON.parse(s.textContent))}catch(e){}if(r)break}if(!r)return alert('No recipe data found on this page. Copy the page text instead.');const t=JSON.stringify({'@type':'Recipe',name:r.name,recipeIngredient:r.recipeIngredient,recipeInstructions:r.recipeInstructions,prepTime:r.prepTime,cookTime:r.cookTime,totalTime:r.totalTime,recipeYield:r.recipeYield,recipeCategory:r.recipeCategory,url:location.href});navigator.clipboard.writeText(t).then(()=>alert('Recipe copied. Paste it into Plateful.'),()=>prompt('Copy this, then paste it into Plateful:',t))})()`
