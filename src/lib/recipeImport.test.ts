import { describe, expect, it } from 'vitest'
import { durationMinutes, recipeFromHtml, recipeFromPaste, recipeFromText } from './recipeImport'

describe('structured recipes', () => {
  it('reads JSON-LD inside @graph, with sections and escaped text', () => {
    const data = {
      '@graph': [
        { '@type': 'WebPage' },
        {
          '@type': ['Recipe', 'NewsArticle'],
          name: 'Mac &amp; cheese',
          recipeIngredient: ['1 &frac12; cups milk', '8 oz pasta'],
          prepTime: 'PT10M',
          cookTime: 'PT1H5M',
          recipeYield: ['4', '4 servings'],
          recipeInstructions: [
            { '@type': 'HowToSection', name: 'Sauce', itemListElement: [{ '@type': 'HowToStep', text: '<p>Warm the milk.</p>' }] },
            { '@type': 'HowToStep', text: '2. Boil the pasta.' },
          ],
        },
      ],
    }
    const draft = recipeFromHtml(`<script type="application/ld+json">${JSON.stringify(data)}</script>`, 'https://x.test/r')
    expect(draft).toMatchObject({
      name: 'Mac & cheese', prepMinutes: 10, cookMinutes: 65, servings: 4, steps: ['Warm the milk.', 'Boil the pasta.'], sourceUrl: 'https://x.test/r',
    })
    expect(draft!.ingredients[0]).toMatchObject({ quantity: 1.5, unit: 'cup', name: 'milk' })
  })
  it('reads bare JSON and rejects unsafe links', () => {
    const draft = recipeFromPaste(JSON.stringify({ '@type': 'Recipe', name: 'Toast', recipeIngredient: ['1 slice bread'], url: 'javascript:alert(1)' }))
    expect(draft).toMatchObject({ name: 'Toast', sourceUrl: null })
  })
  it('returns null when a page has no recipe', () => expect(recipeFromHtml('<p>Hello</p>')).toBeNull())
  it('reads durations', () => {
    expect(durationMinutes('P0DT0H30M')).toBe(30)
    expect(durationMinutes('PT0M')).toBeNull()
    expect(durationMinutes('soon')).toBeNull()
  })
})

describe('plain text recipes', () => {
  it('splits on headings, joins wrapped steps and stops at the notes', () => {
    const draft = recipeFromText(`Lemon Chicken
Serves 4
INGREDIENTS:
1 lb chicken thighs
2 lemons
Salt
Directions
1. Season the chicken and leave it
to rest.
2. Roast for 40 minutes.
Notes
Great cold.`)!
    expect(draft.name).toBe('Lemon Chicken')
    expect(draft.ingredients.map((i) => i.name)).toEqual(['chicken thighs', 'lemons', 'Salt'])
    expect(draft.steps).toEqual(['Season the chicken and leave it to rest.', 'Roast for 40 minutes.'])
  })
  it('copes without headings', () => {
    const draft = recipeFromText('Toast\n2 slices bread\n1 tbsp butter\nToast the bread.\nSpread with butter.')!
    expect(draft.ingredients).toHaveLength(2)
    expect(draft.steps).toEqual(['Toast the bread.', 'Spread with butter.'])
  })
})
