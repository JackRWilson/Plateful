import { startOfWeek, toISO, weekDates } from '../lib/dates'
import { parseIngredientLines } from '../lib/ingredients'
import { getSettings } from '../lib/settings'
import { uid } from '../lib/uid'
import { db } from './db'
import type { Meal, Photo, PlanEntry, Slot } from './types'

interface Sample {
  key: string
  name: string
  prep: number
  cook: number
  servings: number
  tags: string[]
  ingredients: string
  steps: string[]
}

const SAMPLES: Sample[] = [
  {
    key: 'pancakes',
    name: 'Banana pancakes',
    prep: 10,
    cook: 15,
    servings: 4,
    tags: ['Breakfast', 'Vegetarian'],
    ingredients: `1 1/2 cups all-purpose flour
      2 tbsp sugar
      2 tsp baking powder
      1/4 tsp salt
      1 1/4 cups milk
      1 egg
      3 tbsp butter, melted
      2 bananas, sliced
      1/4 cup maple syrup`,
    steps: [
      'Whisk the flour, sugar, baking powder and salt in a large bowl.',
      'Beat the milk, egg and melted butter together, then stir into the dry ingredients until just combined. A few lumps are fine.',
      'Heat a lightly buttered pan over medium heat. Pour in ¼ cup of batter per pancake and cook until bubbles form on top, about 2 minutes.',
      'Flip and cook 1 minute more, until golden. Repeat with the remaining batter.',
      'Stack, top with the sliced banana and pour over the maple syrup.',
    ],
  },
  {
    key: 'egg-toast',
    name: 'Egg and avocado toast',
    prep: 5,
    cook: 8,
    servings: 2,
    tags: ['Breakfast', 'Quick', 'Vegetarian'],
    ingredients: `3 eggs
      2 slices sourdough bread
      1 avocado
      2 cups baby spinach
      1 tbsp lemon juice
      1 tsp olive oil
      Salt, to taste
      Black pepper, to taste`,
    steps: [
      'Lower the eggs into boiling water and cook for 7 minutes. Cool under cold water, then peel and halve.',
      'Toast the bread until crisp at the edges.',
      'Slice the avocado and dress it with the lemon juice.',
      'Pile the spinach and avocado on the toast, top with the eggs, drizzle with olive oil and season.',
    ],
  },
  {
    key: 'rainbow-bowl',
    name: 'Chickpea rainbow bowl',
    prep: 15,
    cook: 25,
    servings: 2,
    tags: ['Lunch', 'Vegan'],
    ingredients: `1 large sweet potato, cubed
      1 can chickpeas, drained
      2 tbsp olive oil
      1 tsp smoked paprika
      1 cup cherry tomatoes
      2 cups red cabbage, shredded
      1 avocado, sliced
      1 yellow bell pepper, sliced
      1 head lettuce
      3 tbsp tahini
      2 tbsp lemon juice`,
    steps: [
      'Heat the oven to 425°F (220°C). Toss the sweet potato and chickpeas with the olive oil and paprika, then roast for 25 minutes.',
      'Whisk the tahini and lemon juice with 2 tablespoons of water until smooth.',
      'Divide the lettuce between two bowls. Arrange the vegetables, chickpeas and avocado on top.',
      'Drizzle with the tahini dressing.',
    ],
  },
  {
    key: 'pesto-pasta',
    name: 'Pesto pasta with tomatoes',
    prep: 10,
    cook: 12,
    servings: 4,
    tags: ['Dinner', 'Quick', 'Vegetarian'],
    ingredients: `12 oz farfalle pasta
      2 cups fresh basil leaves
      1/3 cup pine nuts
      2 cloves garlic
      1/2 cup grated parmesan
      1/3 cup olive oil
      1 1/2 cups cherry tomatoes, halved
      2 cups arugula
      Salt, to taste`,
    steps: [
      'Cook the pasta in well-salted water until al dente. Save ½ cup of the cooking water, then drain.',
      'Blend the basil, pine nuts, garlic and parmesan to a coarse paste. With the motor running, pour in the olive oil.',
      'Toss the warm pasta with the pesto, loosening it with a splash of the cooking water.',
      'Fold in the tomatoes and serve over the arugula.',
    ],
  },
  {
    key: 'salmon',
    name: 'Seared salmon with spinach',
    prep: 15,
    cook: 12,
    servings: 2,
    tags: ['Dinner', 'High protein'],
    ingredients: `2 salmon fillets
      6 cups baby spinach
      1 cucumber, diced
      1 tomato, diced
      2 tbsp olive oil
      1 clove garlic, minced
      2 tbsp soy sauce
      1 tbsp lemon juice
      Black pepper, to taste`,
    steps: [
      'Mix the cucumber and tomato with the lemon juice and half the olive oil. Set aside.',
      'Pat the salmon dry and season. Sear skin-side down in the remaining oil over medium-high heat for 6 minutes, then flip and cook 2 to 3 minutes more. Rest on a plate.',
      'Cook the garlic in the same pan for 30 seconds. Add the spinach and soy sauce and stir until just wilted.',
      'Serve the salmon on the spinach with the cucumber salsa on top.',
    ],
  },
  {
    key: 'tacos',
    name: 'Sweet potato and chickpea tacos',
    prep: 15,
    cook: 25,
    servings: 4,
    tags: ['Dinner', 'Vegan'],
    ingredients: `2 sweet potatoes, cubed
      1 can chickpeas, drained
      2 tbsp olive oil
      1 tbsp chili powder
      1 tsp ground cumin
      8 corn tortillas
      1 avocado, sliced
      1/2 cup fresh cilantro, chopped
      1 jalapeño, sliced
      2 limes`,
    steps: [
      'Heat the oven to 425°F (220°C). Toss the sweet potatoes and chickpeas with the oil, chili powder and cumin.',
      'Roast for 25 minutes, turning once, until browned at the edges.',
      'Warm the tortillas in a dry pan.',
      'Fill with the roasted mix, avocado, cilantro and jalapeño. Squeeze over plenty of lime.',
    ],
  },
  {
    key: 'red-curry',
    name: 'Thai red chicken curry',
    prep: 15,
    cook: 25,
    servings: 4,
    tags: ['Dinner', 'Spicy'],
    ingredients: `1 1/2 lb chicken thighs, sliced
      3 tbsp red curry paste
      1 can coconut milk
      1 cup chicken broth
      1 eggplant, cubed
      1 red bell pepper, sliced
      2 tbsp fish sauce
      1 tbsp brown sugar
      1/2 cup fresh thai basil
      1 1/2 cups jasmine rice`,
    steps: [
      'Cook the rice according to the package.',
      'Fry the curry paste in 3 tablespoons of the coconut milk for 2 minutes, until fragrant.',
      'Add the chicken and stir for 3 minutes. Pour in the rest of the coconut milk and the broth.',
      'Add the eggplant and pepper and simmer for 15 minutes, until tender.',
      'Season with the fish sauce and sugar, stir in the basil and serve with the rice.',
    ],
  },
  {
    key: 'fried-rice',
    name: 'Chicken fried rice',
    prep: 10,
    cook: 12,
    servings: 4,
    tags: ['Lunch', 'Dinner', 'Quick'],
    ingredients: `1 lb chicken breast, diced
      2 cups jasmine rice
      2 eggs
      2 carrots, diced
      1 cup frozen peas
      4 green onions, sliced
      3 cloves garlic, minced
      3 tbsp soy sauce
      1 tbsp sesame oil`,
    steps: [
      'Cook the rice, spread it on a tray and let it cool. Leftover rice works even better.',
      'Brown the chicken in half the sesame oil over high heat, about 5 minutes. Set aside.',
      'Scramble the eggs in the same pan and set aside with the chicken.',
      'Stir-fry the carrots, peas and garlic in the remaining oil for 3 minutes. Add the rice and press it into the pan so it crisps.',
      'Return the chicken and eggs, add the soy sauce and green onions, and toss together.',
    ],
  },
]

/** Day offset within the week, slot, sample. */
const PLAN: [number, Slot, string][] = [
  [0, 'breakfast', 'egg-toast'],
  [0, 'dinner', 'pesto-pasta'],
  [1, 'lunch', 'rainbow-bowl'],
  [1, 'dinner', 'red-curry'],
  [2, 'dinner', 'tacos'],
  [3, 'lunch', 'fried-rice'],
  [4, 'dinner', 'salmon'],
  [5, 'breakfast', 'pancakes'],
]

async function fetchPhoto(key: string): Promise<Photo | null> {
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}samples/${key}.jpg`)
    if (!res.ok) return null
    return { id: uid(), blob: await res.blob() }
  } catch {
    return null
  }
}

/** Fills a brand-new library with example meals, once per device. */
export async function seedIfNew(): Promise<void> {
  if (await db.meta.get('seeded')) return
  const photos = await Promise.all(SAMPLES.map((s) => fetchPhoto(s.key)))
  const now = Date.now()
  const meals = SAMPLES.map((s, i): Meal => ({
    id: uid(),
    name: s.name,
    photoId: photos[i]?.id ?? null,
    ingredients: parseIngredientLines(s.ingredients),
    steps: s.steps,
    prepMinutes: s.prep,
    cookMinutes: s.cook,
    servings: s.servings,
    tags: s.tags,
    sourceUrl: null,
    sample: true,
    createdAt: now,
    updatedAt: now,
  }))
  const dates = weekDates(startOfWeek(toISO(new Date()), getSettings().weekStartsOn))
  const plan = PLAN.map(([day, slot, key], i): PlanEntry => ({
    id: uid(), date: dates[day], slot, mealId: meals[SAMPLES.findIndex((s) => s.key === key)].id, createdAt: now + i,
  }))

  await db.transaction('rw', db.meals, db.photos, db.plan, db.meta, async () => {
    // Checked again inside the transaction: a second tab may have won the race.
    if (await db.meta.get('seeded')) return
    await db.meta.put({ key: 'seeded', value: true })
    await db.meta.put({ key: 'showSampleNote', value: true })
    await db.photos.bulkAdd(photos.filter((p) => p !== null))
    await db.meals.bulkAdd(meals)
    await db.plan.bulkAdd(plan)
  })
}
