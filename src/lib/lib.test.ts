import { describe, expect, it } from 'vitest'
import type { Meal, PlanEntry } from '../db/types'
import { guessCategory } from './categories'
import { addDays, addMonths, monthDates, startOfWeek } from './dates'
import { buildGroceryList } from './grocery'
import { ingredientKey, parseIngredientLine, parseIngredientLines, shoppingName } from './ingredients'
import { formatAmount, formatQuantity, parseQuantity } from './units'

describe('quantities', () => {
  it.each([
    ['1 1/2', 1.5], ['1½', 1.5], ['½', 0.5], ['3/4', 0.75], ['.5', 0.5], ['2-3', 3], ['1 to 2', 2], ['1,000', 1000], ['2.25', 2.25],
  ])('parses %s', (text, n) => expect(parseQuantity(text)).toBeCloseTo(n))
  it.each(['', 'abc', '1/0', '2 cups', '-'])('rejects %j', (text) => expect(parseQuantity(text)).toBeNull())
  it('formats kitchen fractions', () => {
    expect(formatQuantity(1.5)).toBe('1½')
    expect(formatQuantity(1 / 3)).toBe('⅓')
    expect(formatQuantity(0.999)).toBe('1')
    expect(formatQuantity(2.1)).toBe('2.1')
    expect(formatAmount(2, 'cup')).toBe('2 cups')
    expect(formatAmount(453.592, 'g')).toBe('454 g')
  })
})

describe('ingredient lines', () => {
  it.each([
    ['1 ½ cups flour, sifted', 1.5, 'cup', 'flour, sifted'],
    ['• 2 Tbsp. olive oil', 2, 'tbsp', 'olive oil'],
    ['400g chopped tomatoes', 400, 'g', 'chopped tomatoes'],
    ['1 (14 oz) can black beans', 1, 'can', 'black beans (14 oz)'],
    ['400g can of tomatoes', 400, 'g', 'tomatoes'],
    ['3 eggs', 3, '', 'eggs'],
    ['8 fl oz cream', 8, 'fl oz', 'cream'],
    ['a pinch of salt', 1, 'pinch', 'salt'],
    ['2% milk', null, '', '2% milk'],
    ['1-inch piece ginger', null, '', '1-inch piece ginger'],
    ['Salt, to taste', null, '', 'Salt, to taste'],
  ])('reads %s', (line, quantity, unit, name) => expect(parseIngredientLine(line)).toMatchObject({ quantity, unit, name }))
})

describe('matching names', () => {
  it('ignores prep, plurals and size', () => {
    expect(ingredientKey('Large onions, finely diced')).toBe(ingredientKey('onion'))
    expect(ingredientKey('fresh basil leaves')).toBe('basil leaf')
    expect(ingredientKey('cherry tomatoes, halved')).toBe('cherry tomato')
    expect(ingredientKey('freshly ground black pepper')).toBe('black pepper')
    expect(ingredientKey('scallions')).toBe('green onion')
  })
  it('keeps different products apart', () => {
    expect(ingredientKey('diced tomatoes', 'can')).not.toBe(ingredientKey('tomatoes'))
    expect(ingredientKey('dried basil')).not.toBe(ingredientKey('basil'))
    expect(shoppingName('boneless, skinless chicken breasts, cubed')).toBe('Boneless, skinless chicken breasts')
  })
})

describe('aisles', () => {
  it.each([
    ['chicken broth', 'Pantry'], ['chicken breast', 'Meat & Seafood'], ['coconut milk', 'Pantry'], ['milk', 'Dairy & Eggs'],
    ['garlic powder', 'Spices & Seasoning'], ['garlic', 'Produce'], ['frozen pea', 'Frozen'], ['black pepper', 'Spices & Seasoning'],
    ['red bell pepper', 'Produce'], ['peanut butter', 'Pantry'], ['eggplant', 'Produce'], ['egg', 'Dairy & Eggs'], ['paper towel', 'Household'],
    ['strawberry', 'Produce'], ['dried oregano', 'Spices & Seasoning'], ['widget', 'Other'],
  ])('puts %s in %s', (key, category) => expect(guessCategory(key)).toBe(category))
})

describe('weeks', () => {
  it('finds the start of the week across year and DST boundaries', () => {
    expect(startOfWeek('2027-01-01', 1)).toBe('2026-12-28')
    expect(startOfWeek('2026-12-20', 1)).toBe('2026-12-14')
    expect(startOfWeek('2026-12-20', 0)).toBe('2026-12-20')
    expect(addDays('2026-03-07', 2)).toBe('2026-03-09')
  })
})

const WEEK = '2026-12-14'
const meal = (id: string, ingredients: string): Meal => ({
  id, name: id, photoId: null, favorite: false, ingredients: parseIngredientLines(ingredients), steps: [], prepMinutes: null, cookMinutes: null, servings: null, tags: [],
  sourceUrl: null, createdAt: 0, updatedAt: 0,
})
const list = (meals: Meal[], extra: Partial<Parameters<typeof buildGroceryList>[0]> = {}) =>
  buildGroceryList({
    entries: meals.map((m, i): PlanEntry => ({ id: String(i), date: WEEK, mealId: m.id, createdAt: i })),
    meals: new Map(meals.map((m) => [m.id, m])), checks: [], manual: [], overrides: [], weekStart: WEEK, ...extra,
  })
const amounts = (items: ReturnType<typeof list>) => items.map((i) => `${i.name}: ${i.amount}`)

describe('grocery list', () => {
  it('adds up compatible units', () => {
    expect(amounts(list([meal('a', '2 tbsp milk'), meal('b', '1 cup milk')]))).toEqual(['Milk: 1⅛ cups'])
    expect(amounts(list([meal('a', '500 g flour'), meal('b', '1 kg flour')]))).toEqual(['Flour: 1.5 kg'])
    expect(amounts(list([meal('a', '1 tbsp oil'), meal('b', '2/3 cup oil')]))).toEqual(['Oil: ¾ cup'])
    expect(amounts(list([meal('a', '3 garlic cloves'), meal('b', '2 cloves garlic, minced')]))).toEqual(['Garlic: 5 cloves'])
  })
  it('keeps incompatible units separate', () => {
    expect(list([meal('a', '1 cup spinach'), meal('b', '1 bag spinach'), meal('c', '200 g spinach')])).toHaveLength(3)
  })
  it('counts a meal planned twice', () => {
    const m = meal('a', '2 eggs')
    expect(amounts(list([m, m]))).toEqual(['Eggs: 4'])
  })
  it('folds unmeasured mentions into a measured one', () => {
    const items = list([meal('a', '1 tsp salt'), meal('b', 'Salt, to taste')])
    expect(amounts(items)).toEqual(['Salt: 1 tsp'])
    expect(items[0].sources).toHaveLength(2)
  })
  it('keeps a tick until more is needed', () => {
    const one = list([meal('a', '2 eggs')])[0]
    const checks = [{ weekStart: WEEK, itemKey: one.key, amount: one.total }]
    expect(list([meal('a', '1 egg')], { checks })[0].checked).toBe(true)
    expect(list([meal('a', '2 eggs')], { checks })[0].checked).toBe(true)
    expect(list([meal('a', '3 eggs')], { checks })[0]).toMatchObject({ checked: false, increased: true })
    expect(list([meal('a', '2 eggs')], { checks: [{ ...checks[0], weekStart: '2026-12-07' }] })[0].checked).toBe(false)
  })
  it('carries hand-added items forward until bought', () => {
    const item = { id: 'm', name: 'Foil', quantity: null, unit: '', weekStart: WEEK, checkedWeek: null as string | null, createdAt: 0 }
    const at = (weekStart: string, checkedWeek: string | null) => list([], { weekStart, manual: [{ ...item, checkedWeek }] }).length
    expect(at('2026-12-07', null)).toBe(0)
    expect(at('2026-12-21', null)).toBe(1)
    expect(at(WEEK, WEEK)).toBe(1)
    expect(at('2026-12-21', WEEK)).toBe(0)
  })
})

describe('month view', () => {
  it('covers whole weeks, for either first day', () => {
    const monday = monthDates('2026-12-19', 1)
    expect([monday[0], monday.at(-1), monday.length]).toEqual(['2026-11-30', '2027-01-03', 35])
    const sunday = monthDates('2026-08-15', 0)
    expect([sunday[0], sunday.at(-1), sunday.length]).toEqual(['2026-07-26', '2026-09-05', 42])
    expect(monthDates('2027-02-01', 1)).toHaveLength(28)
  })
  it('steps across years', () => {
    expect(addMonths('2026-12-01', 1)).toBe('2027-01-01')
    expect(addMonths('2027-01-01', -1)).toBe('2026-12-01')
  })
})
