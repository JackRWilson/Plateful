import type { Ingredient } from '../db/types'
import { matchUnit, PACKAGED_UNITS, parseQuantity, QUANTITY_PREFIX, unitGroup } from './units'
import { uid } from './uid'

const FLUID_OUNCE = /^(fl\.?\s*oz\.?|fluid\s+ounces?)(?=\s|$)/i

/** Splits a line such as "1 ½ cups flour, sifted" into quantity, unit and name. */
export function parseIngredientLine(line: string): Ingredient {
  let rest = line
    .replace(/^[\s•·▪◦‣*\-–—▢☐□]+/, '')
    .replace(/\s+/g, ' ')
    .trim()
  let quantity: number | null = null
  let unit = ''
  let note = ''

  const m = rest.match(QUANTITY_PREFIX)
  // "2% milk" and "1-inch piece of ginger" start with a number that is not an amount.
  if (m && !/^\s*(%|-\p{L})/u.test(rest.slice(m[0].length))) {
    quantity = parseQuantity(m[0])
    if (quantity !== null) rest = rest.slice(m[0].length).trim()
  } else if (/^an? (pinch|dash|handful|bunch|can|jar|head|dozen) /i.test(rest)) {
    quantity = 1
    rest = rest.replace(/^an? /i, '')
  }

  if (quantity !== null) {
    // "1 28 oz chopped tomatoes": one package of that size.
    const pack = rest.match(/^(\d+(?:\.\d+)?)[\s-]?(oz|ounces?|g|ml|lbs?)\.? (?!can|jar|bag|box|pack|bottle)(.+)$/i)
    if (pack) {
      unit = /tomato|bean|broth|stock|milk|corn|chickpea|pumpkin|chil|sauce/i.test(pack[3]) ? 'can' : 'package'
      return { id: uid(), quantity, unit, name: `${pack[3]} (${pack[1]} ${pack[2]})` }
    }
    // "1 (14 oz) can tomatoes": keep the pack size, but after the name.
    const paren = rest.match(/^(\([^)]*\))\s*(.+)$/)
    if (paren) {
      note = ` ${paren[1]}`
      rest = paren[2]
    }
    const fluid = rest.match(FLUID_OUNCE)
    if (fluid) {
      unit = 'fl oz'
      rest = rest.slice(fluid[0].length).trim()
    } else {
      const [word, ...others] = rest.split(' ')
      const matched = matchUnit(word)
      // Require something after the unit, so "2 cloves" the spice stays a name.
      if (matched && others.length) {
        unit = matched
        rest = others.join(' ')
      }
    }
    // "400g can tomatoes" or "125g ball mozzarella": the weight is the amount, the container adds nothing.
    if (unitGroup(unit) === 'weight') rest = rest.replace(/^(pack|packet|ball|can|tin|jar|bag|tub)s? (?=\S)/i, '')
    rest = rest.replace(/^of /i, '')
  }
  // "tsp nutmeg": the amount is missing, but the unit still says what it measures.
  const bare = quantity === null && rest.match(/^(tsp|tbsp|cups?|cans?|cloves?|[ctT])\.? (?=\p{L}{3})/u)
  if (bare) {
    unit = matchUnit(bare[1]) ?? ''
    rest = rest.slice(bare[0].length)
  }
  return { id: uid(), quantity, unit, name: rest + note }
}

export const parseIngredientLines = (text: string): Ingredient[] =>
  text
    .split(/\r?\n/)
    .filter((l) => /\p{L}/u.test(l))
    .map(parseIngredientLine)

const PREP =
  /\b(finely|roughly|thinly|coarsely|lightly|freshly|chopped|diced|minced|sliced|halved|quartered|cubed|peeled|fresh|large|medium|small|lg|med|sm|ripe|optional)\b/gi
/** Segments with nothing but these describe the food that follows the comma. */
const ONLY_DESCRIPTORS = /^(\s|-|and|boneless|skinless|bone-in|skin-on|extra|firm|dry|unsalted|salted)*$/i

const ALIASES: Record<string, string> = {
  'ground black pepper': 'black pepper',
  'extra virgin olive oil': 'olive oil',
  'extra-virgin olive oil': 'olive oil',
  scallion: 'green onion',
  'spring onion': 'green onion',
  'garbanzo bean': 'chickpea',
}

const IRREGULAR: Record<string, string> = {
  leaves: 'leaf', loaves: 'loaf', halves: 'half', cookies: 'cookie', brownies: 'brownie', smoothies: 'smoothie',
  molasses: 'molasses', hummus: 'hummus', asparagus: 'asparagus', couscous: 'couscous', citrus: 'citrus',
}

function singularize(word: string): string {
  if (word in IRREGULAR) return IRREGULAR[word]
  if (word.length < 4 || /(ss|us|is)$/.test(word)) return word
  if (word.endsWith('ies')) return word.slice(0, -3) + 'y'
  if (/(oes|xes|ches|shes)$/.test(word)) return word.slice(0, -2)
  return word.replace(/s$/, '')
}

/** The part of an ingredient name you would look for in a shop, without prep notes. */
export function shoppingName(name: string, unit = ''): string {
  // In a can or bag, "diced tomatoes" is the product. Loose, it is a prep step.
  const strip = (s: string) => (PACKAGED_UNITS.has(unit) ? s : s.replace(PREP, ' '))
  const picked: string[] = []
  for (const segment of name.replace(/\([^)]*\)/g, ' ').split(',')) {
    const bare = strip(segment).replace(/\s+/g, ' ').trim()
    if (bare) picked.push(bare)
    if (!ONLY_DESCRIPTORS.test(bare)) break
  }
  const result =
    picked
      .join(', ')
      .replace(/\s*\b(to taste|for (serving|garnish|frying|drizzling)|as needed|plus (more|extra).*)$/i, '')
      .replace(/^(garlic cloves?|cloves? (of )?garlic)$/i, 'garlic') || name.trim()
  return result.charAt(0).toUpperCase() + result.slice(1)
}

/** Key under which the same food from different recipes is matched. */
export function ingredientKey(name: string, unit = ''): string {
  const words = shoppingName(name, unit)
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}%\s-]/gu, '')
    .split(/\s+/)
    .filter(Boolean)
  if (words.length) words.push(singularize(words.pop()!))
  const key = words.join(' ')
  return ALIASES[key] ?? key
}

/** "3 garlic cloves" and "3 cloves garlic" are the same thing. */
export const normalizeUnit = (ing: Pick<Ingredient, 'name' | 'unit'>): string =>
  !ing.unit && /\bgarlic cloves?\b|\bcloves? (of )?garlic\b/i.test(ing.name) ? 'clove' : ing.unit
