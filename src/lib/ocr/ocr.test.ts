import { describe, expect, it } from 'vitest'
import { parseIngredientLine } from '../ingredients'
import { recipeFromText } from '../recipeImport'
import { cleanScannedIngredient, UNSURE } from './amounts'
import { correctReading, mergeSplitWords, nearestWord } from './correct'
import { isDoubtful } from './doubt'
import { CHARACTERS, CLASSES, type Box, type Reading } from './engine'
import { linesToSplit, readingOrder } from './layout'

/** Builds what the model would return for `text`, optionally unsure between letters at some positions. */
function reading(text: string, unsure: Record<number, string> = {}): Reading {
  const length = text.length * 2 + 1
  const logits = new Float32Array(length * CLASSES).fill(-12)
  for (let t = 0; t < length; t++) logits[t * CLASSES] = t % 2 ? -8 : -0.01
  const steps = [...text].map((c, i) => {
    const t = i * 2 + 1
    logits[t * CLASSES + CHARACTERS.indexOf(c)] = -0.4
    if (unsure[i]) logits[t * CLASSES + CHARACTERS.indexOf(unsure[i])] = -1.2
    return t
  })
  return { text, steps, logits, length }
}

describe('scanned amounts', () => {
  it.each([
    ['Y4 t. cayenne Pepper', '¼ tsp cayenne pepper'],
    ['* Y2 +. mild curry. powder', '½ tsp mild curry powder'],
    ['Yz+ Sweet paprika', '½ tsp sweet paprika'],
    ['*12 t ground cinnamon', '½ tsp ground cinnamon'],
    ['242T chili powder', '2½ tbsp chili powder'],
    ['IT. avocado oil', '1 tbsp avocado oil'],
    ['I C. beef broth', '1 cup beef broth'],
    ['I bay leaf', '1 bay leaf'],
    ['Ired pepper, diced', '1 red pepper, diced'],
    ['3 1bs ground beef', '3 lbs ground beef'],
    ['2 cloves garlic- minced', '2 cloves garlic, minced'],
    ['I can green chilis (702)', '1 can green chilis (7 oz)'],
    ['20 p2 2F tomato paste', '2 tbsp tomato paste'],
    ['12802 chopped tomatoes', '1 28 oz chopped tomatoes'],
    ['+Y2 +. mild curry powder', '½ tsp mild curry powder'],
    ["242 T' chili powder", '2½ tbsp chili powder'],
    ['/2 cup sour cream', '1/2 cup sour cream'],
  ])('repairs %s', (raw, fixed) => expect(cleanScannedIngredient(raw)).toBe(fixed))

  it.each(['12 eggs', '14 oz pasta', '1/2 cup milk', '12 corn tortillas', 'Italian seasoning', '1 can (14 oz) tomatoes', 'Salt and pepper', '24 crackers', '3 large eggs'])(
    'leaves %s alone',
    (line) => expect(cleanScannedIngredient(line).toLowerCase()).toBe(line.toLowerCase()),
  )

  it('reads a size without a container as one can', () =>
    expect(parseIngredientLine(cleanScannedIngredient('1 2802 chopped tomatoes'))).toMatchObject({ quantity: 1, unit: 'can', name: 'chopped tomatoes (28 oz)' }))
})

describe('word correction', () => {
  it('uses the image to pick between letters', () => expect(correctReading(reading('yellaw onion', { 4: 'o' }))).toBe('yellow onion'))
  it('lets a familiar pair settle two real words', () => {
    expect(correctReading(reading('beet broth', { 3: 'f' }))).toBe('beef broth')
    expect(correctReading(reading('beet salad', { 3: 'f' }))).toBe('beet salad')
  })
  it('leaves unfamiliar words it can read', () => expect(correctReading(reading('gochujang'))).toBe('gochujang'))
  it('finds near misses', () => {
    expect(nearestWord('vanill', () => false)).toBe('vanilla')
    expect(nearestWord('ganic', (w) => w === 'garlic')).toBe('garlic')
    expect(nearestWord('halver', () => false)).toBeNull()
  })
  it('rejoins split words', () => expect(mergeSplitWords('sugar, mo lasses and red pepper')).toBe('sugar, molasses and red pepper'))
})

describe('page layout', () => {
  const line = (text: string, left: number, y: number, width = text.length * 10) => ({
    box: { cx: left + width / 2, cy: y, width, height: 30, angle: 0 } as Box,
    reading: reading(text),
    text,
  })

  it('reads side-by-side columns one after the other', () => {
    const lines = [
      line('Chili', 0, 0),
      line('1 onion', 0, 50), line('2 eggs', 400, 52),
      line('1 can beans', 0, 100), line('3 limes', 405, 98),
      line('2 carrots', 0, 150), line('1 egg', 398, 150),
      line('Simmer everything together in a large pot for an hour.', 0, 200),
    ]
    expect(readingOrder(lines).split('\n')).toEqual([
      'Chili', '1 onion', '1 can beans', '2 carrots', '2 eggs', '3 limes', '1 egg', 'Simmer everything together in a large pot for an hour.',
    ])
  })

  it('splits a line that runs across both columns', () => {
    const wide = line('2 cups chopped tomatoes + juice and 2 t cumin', 0, 200, 600)
    const lines = [line('1 onion', 0, 50), line('2 eggs', 490, 50), line('1 can corn', 0, 100), line('3 limes', 490, 100), line('1 egg', 0, 150), line('4 figs', 490, 150), wide]
    const [left, right] = linesToSplit(lines).get(wide)!
    expect(left.width + right.width).toBeCloseTo(600)
    expect(right.cx - right.width / 2).toBeGreaterThan(430)
  })
})

describe('recipe cards', () => {
  it('reads the printed blanks, and lists with no heading', () => {
    const draft = recipeFromText("RECIPE Grandma's Chili\nFROM THE KITCHEN OF\nSERVES 46 OVEN TEMP COOK TIME 1 hour\nINGREDIENTS.\nI T. oil\n3 1bs ground beef", null, true)!
    expect(draft).toMatchObject({ name: "Grandma's Chili", servings: 4, cookMinutes: 60 })
    expect(draft.ingredients).toMatchObject([{ quantity: 1, unit: 'tbsp', name: 'oil' }, { quantity: 3, unit: 'lb', name: 'ground beef' }])
  })
  it('separates an unlabelled list from the method', () => {
    const draft = recipeFromText('Pound Cake\n1 lb butter\nt nutmeg\n6 eggs\nMix in order given, adding flour last, then shorten-\n1 cup, mix well', null, true)!
    expect(draft.ingredients).toMatchObject([{ name: 'butter' }, { quantity: null, unit: 'tsp', name: 'nutmeg' }, { name: 'eggs' }])
    expect(draft.steps).toHaveLength(1)
  })
})

describe('flagging for review', () => {
  /** Like `reading`, but certain of everything except the given characters and the gaps before them. */
  const certain = (text: string, characters: Record<number, number> = {}, gaps: Record<number, number> = {}) => {
    const r = reading(text)
    r.steps.forEach((t, i) => {
      r.logits[t * CLASSES + CHARACTERS.indexOf(text[i])] = Math.log(characters[i] ?? 0.99)
      if (gaps[i]) r.logits[(t - 1) * CLASSES] = Math.log(gaps[i])
    })
    return r
  }
  it('trusts clear lines, even with unfamiliar words', () => {
    for (const line of ['2 tsp cumin', '1 1/2 c. flour', '3 tbsp gochujang']) expect(isDoubtful(certain(line), line)).toBe(false)
  })
  it('flags shaky amounts and marks between them', () => {
    expect(isDoubtful(certain('4 t. red pepper', { 0: 0.51 }), '4 t. red pepper')).toBe(true)
    expect(isDoubtful(certain('1 t cinnamon', {}, { 2: 0.38 }), '1 t cinnamon')).toBe(true)
  })
  it('flags words it could not place, but not recognized ones', () => {
    expect(isDoubtful(certain('2 cloves ganic', { 5: 0.6 }), '2 cloves ganic')).toBe(true)
    expect(isDoubtful(certain('2 cloves garlic', { 5: 0.6 }), '2 cloves garlic')).toBe(false)
  })
  it('carries flags through to the ingredients', () => {
    const draft = recipeFromText(`Chili${UNSURE}\nIngredients\n2 t. cumin${UNSURE}\n1 lb beef\nt. nutmeg\nSalt and pepper\nMilk`, null, true)!
    expect(draft.name).toBe('Chili')
    expect(draft.ingredients.filter((i) => draft.review!.includes(i.id)).map((i) => i.name)).toEqual(['cumin', 'nutmeg', 'milk'])
  })
  it('keeps the flag when columns and split words are rejoined', () => {
    expect(mergeSplitWords(`3/4 c mo${UNSURE} lasses`)).toBe(`3/4 c molasses${UNSURE}`)
  })
})
