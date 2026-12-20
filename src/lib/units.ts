export type UnitKind = 'volume' | 'weight' | 'count'

interface Unit {
  id: string
  plural?: string
  kind: UnitKind
  /** Size in millilitres or grams. Counts only ever add to the same unit. */
  base: number
  aliases: string[]
}

const count = (id: string, plural: string, ...aliases: string[]): Unit => ({ id, plural, kind: 'count', base: 1, aliases: [plural, ...aliases] })

export const UNITS: Unit[] = [
  { id: 'tsp', kind: 'volume', base: 4.92892, aliases: ['teaspoon', 'teaspoons', 'tsps', 'tsp.'] },
  { id: 'tbsp', kind: 'volume', base: 14.78676, aliases: ['tablespoon', 'tablespoons', 'tbsps', 'tbs', 'tbsp.', 'tblsp'] },
  { id: 'fl oz', kind: 'volume', base: 29.57353, aliases: [] },
  { id: 'cup', plural: 'cups', kind: 'volume', base: 236.588, aliases: ['cups', 'c.', 'c'] },
  { id: 'pint', plural: 'pints', kind: 'volume', base: 473.176, aliases: ['pints', 'pt'] },
  { id: 'quart', plural: 'quarts', kind: 'volume', base: 946.353, aliases: ['quarts', 'qt'] },
  { id: 'gallon', plural: 'gallons', kind: 'volume', base: 3785.41, aliases: ['gallons', 'gal'] },
  { id: 'ml', kind: 'volume', base: 1, aliases: ['milliliter', 'milliliters', 'millilitre', 'millilitres'] },
  { id: 'l', kind: 'volume', base: 1000, aliases: ['liter', 'liters', 'litre', 'litres'] },
  { id: 'oz', kind: 'weight', base: 28.3495, aliases: ['ounce', 'ounces', 'oz.'] },
  { id: 'lb', plural: 'lbs', kind: 'weight', base: 453.592, aliases: ['pound', 'pounds', 'lbs', 'lb.', 'lbs.'] },
  { id: 'g', kind: 'weight', base: 1, aliases: ['gram', 'grams', 'gr', 'g.'] },
  { id: 'kg', kind: 'weight', base: 1000, aliases: ['kilogram', 'kilograms', 'kilo', 'kilos'] },
  count('clove', 'cloves'),
  count('can', 'cans', 'tin', 'tins'),
  count('jar', 'jars'),
  count('bottle', 'bottles'),
  count('package', 'packages', 'pkg', 'pack', 'packs', 'packet', 'packets'),
  count('bag', 'bags'),
  count('box', 'boxes'),
  count('bunch', 'bunches'),
  count('handful', 'handfuls'),
  count('head', 'heads'),
  count('slice', 'slices'),
  count('stick', 'sticks'),
  count('sprig', 'sprigs'),
  count('stalk', 'stalks', 'rib', 'ribs'),
  count('loaf', 'loaves'),
  count('dozen', 'dozen'),
  count('pinch', 'pinches', 'dash', 'dashes'),
]

const byId = new Map(UNITS.map((u) => [u.id, u]))
const byAlias = new Map(UNITS.flatMap((u) => [u.id, ...u.aliases].map((a) => [a, u.id] as const)))

/** Units sold as packaged goods, where "diced tomatoes" is a product and not a prep step. */
export const PACKAGED_UNITS = new Set(['can', 'jar', 'bottle', 'package', 'bag', 'box'])

/** Resolves "Tablespoons", "tbsp." or "T" to a unit id, or null if it is not a unit. */
export function matchUnit(word: string): string | null {
  // Recipe shorthand where case is the only difference between the two.
  if (/^T\.?$/.test(word)) return 'tbsp'
  if (/^t\.?$/.test(word)) return 'tsp'
  return byAlias.get(word.toLowerCase()) ?? null
}

/** Quantities in units with the same group can be added together. */
export function unitGroup(unit: string): string {
  const u = byId.get(unit)
  if (!u) return unit || 'each'
  return u.kind === 'count' ? u.id : u.kind
}

export const unitBase = (unit: string) => byId.get(unit)?.base ?? 1

const VULGAR: Record<string, number> = {
  '¼': 1 / 4, '½': 1 / 2, '¾': 3 / 4, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': 1 / 8, '⅜': 3 / 8, '⅝': 5 / 8, '⅞': 7 / 8, '⅕': 1 / 5, '⅙': 1 / 6,
}
const VULGAR_CHARS = Object.keys(VULGAR).join('')
const START = `(?=[\\d.${VULGAR_CHARS}])`
const NUMBER = `(?:\\d+\\s+\\d+\\s*[/⁄]\\s*\\d+|\\d+\\s*[/⁄]\\s*\\d+|\\d+,\\d{3}(?!\\d)|\\d*\\.\\d+|\\d+)?\\s*[${VULGAR_CHARS}]?`

/** Matches a leading amount, including ranges such as "2-3" or "2 to 3". */
export const QUANTITY_PREFIX = new RegExp(`^${START}(${NUMBER})(?:\\s*(?:-|–|—|to\\b)\\s*${START}(${NUMBER}))?`)

function parseSingle(text: string): number | null {
  let s = text.trim().replace(/⁄/g, '/').replace(/(\d),(\d{3})/g, '$1$2')
  let extra = 0
  const last = s.slice(-1)
  if (last in VULGAR) {
    extra = VULGAR[last]
    s = s.slice(0, -1).trim()
    if (!s) return extra
  }
  const mixed = s.match(/^(?:(\d+)\s+)?(\d+)\s*\/\s*(\d+)$/)
  if (mixed) {
    if (Number(mixed[3]) === 0) return null
    return extra + Number(mixed[1] ?? 0) + Number(mixed[2]) / Number(mixed[3])
  }
  return /^(\d+\.?\d*|\.\d+)$/.test(s) ? extra + Number(s) : null
}

/** Parses "1 1/2", "1½", "0.75" or "2-3". Ranges use the larger number so nobody runs short. */
export function parseQuantity(text: string): number | null {
  const s = text.trim()
  const m = s.match(QUANTITY_PREFIX)
  if (!m || m[0].trim().length !== s.length) return null
  return parseSingle(m[2] ?? m[1])
}

const FRACTIONS: [number, string][] = [
  [1 / 8, '⅛'], [1 / 4, '¼'], [1 / 3, '⅓'], [3 / 8, '⅜'], [1 / 2, '½'], [5 / 8, '⅝'], [2 / 3, '⅔'], [3 / 4, '¾'], [7 / 8, '⅞'],
]
const METRIC = new Set(['g', 'kg', 'ml', 'l'])

export function formatQuantity(n: number, unit = ''): string {
  if (!METRIC.has(unit)) {
    const whole = Math.floor(n + 0.005)
    const rest = n - whole
    if (whole > 0 && rest < 0.005) return String(whole)
    const hit = FRACTIONS.find(([v]) => Math.abs(v - rest) < 0.01)
    if (hit) return whole ? `${whole}${hit[1]}` : hit[1]
  } else if (n >= 10) {
    // Round up past a tolerance: a list should never tell you to buy too little.
    return String(Math.ceil(n - 0.05))
  }
  return String(n < 0.01 ? Number(n.toPrecision(1)) : Number(n.toFixed(2)))
}

export function unitLabel(unit: string, quantity: number | null): string {
  const u = byId.get(unit)
  if (!u) return unit
  return quantity !== null && quantity > 1.001 && u.plural ? u.plural : u.id
}

export function formatAmount(quantity: number | null, unit: string): string {
  if (quantity === null) return unitLabel(unit, null)
  return [formatQuantity(quantity, unit), unitLabel(unit, quantity)].filter(Boolean).join(' ')
}
