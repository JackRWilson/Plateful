export const CATEGORIES = [
  'Produce', 'Meat & Seafood', 'Dairy & Eggs', 'Bakery', 'Pantry', 'Spices & Seasoning', 'Frozen', 'Drinks', 'Household', 'Other',
] as const
export type Category = (typeof CATEGORIES)[number]

const KEYWORDS: Partial<Record<Category, string>> = {
  Produce:
    'apple,apricot,artichoke,arugula,asparagus,avocado,banana,basil,bean sprout,beet,berry,bok choy,broccoli,brussels sprout,cabbage,cantaloupe,carrot,cauliflower,celery,celery rib,chard,cherry,chili,chilli,chive,cilantro,clementine,corn,cranberry,blueberry,strawberry,raspberry,blackberry,cucumber,dill,edamame,eggplant,fennel,fig,garlic,ginger,grape,grapefruit,green bean,green onion,herb,jalapeno,jalapeño,kale,kiwi,leek,lemon,lemongrass,lettuce,lime,lemon juice,lime juice,lemon zest,lime zest,lemon wedge,lime wedge,mango,melon,mint,mushroom,nectarine,onion,orange,parsley,parsnip,peach,pear,pepper,pineapple,plum,pomegranate,potato,pumpkin,radish,romaine,rosemary,sage,salad,shallot,spinach,sprout,squash,thyme,tomato,turnip,watermelon,yam,zucchini,snap pea,basil leaf,mint leaf',
  'Meat & Seafood':
    'anchovy,bacon,beef,brisket,chicken,chop,chorizo,clam,cod,crab,drumstick,duck,fish,turkey,halibut,ham,lamb,lobster,meatball,mince,mussel,pepperoni,pork,prawn,prosciutto,rib,salami,salmon,sausage,scallop,shrimp,steak,tilapia,tofu,trout,veal,breast,thigh,fillet',
  'Dairy & Eggs':
    'butter,buttermilk,cheddar,cheese,cream,creme fraiche,egg,egg white,egg yolk,feta,ghee,gouda,half and half,milk,mozzarella,parmesan,pecorino,ricotta,yoghurt,yogurt',
  Bakery: 'bagel,baguette,bread,brioche,bun,ciabatta,croissant,english muffin,flatbread,naan,pita,roll,sourdough,tortilla,wrap',
  Pantry:
    'almond,baking powder,baking soda,barley,bean,breadcrumb,broth,bouillon,bulgur,caper,cashew,chickpea,chip,chocolate,cocoa,cocoa powder,coconut,coconut milk,coconut cream,cornstarch,couscous,cracker,cereal,dressing,extract,farro,flour,gnocchi,granola,hoisin,honey,hummus,jam,ketchup,lentil,mayonnaise,mayo,mustard,noodle,nut,oat,oil,olive,orzo,pasta,paste,peanut,peanut butter,almond butter,pecan,penne,pesto,pickle,pine nut,powdered sugar,quinoa,raisin,ramen,rice,salsa,sauce,seed,spaghetti,sriracha,stock,sugar,syrup,tahini,tamari,tuna,vanilla,vinegar,walnut,yeast,farfalle,macaroni',
  'Spices & Seasoning':
    'allspice,bay leaf,black pepper,cardamom,cayenne,cayenne pepper,chili flake,cinnamon,clove,coriander,cumin,garam masala,nutmeg,oregano,paprika,pepper flake,white pepper,powder,saffron,salt,salt and pepper,seasoning,spice,turmeric',
  Frozen: 'frozen,ice cream,sorbet,popsicle,ice,puff pastry,phyllo',
  Drinks: 'beer,tea bag,coffee,cola,juice,kombucha,lemonade,seltzer,soda,tea,water,wine',
  Household:
    'baking paper,battery,bag,bleach,cling film,cleaner,detergent,dish soap,foil,napkin,paper towel,parchment paper,plastic wrap,shampoo,soap,sponge,tissue,toilet paper,toothpaste',
}

const plural = (w: string) => (w.endsWith('y') ? `${w.slice(0, -1)}ies` : /(o|s|x|ch|sh)$/.test(w) ? `${w}es` : `${w}s`)

/** Every word in the aisle lists, which the photo reader uses as a dictionary. */
export const FOOD_WORDS = Object.values(KEYWORDS).flatMap((words) => words.split(/[, ]/)).flatMap((w) => [w, plural(w)])

const INDEX = Object.entries(KEYWORDS).flatMap(([category, words]) =>
  words.split(',').map((word) => ({
    length: word.length,
    category: category as Category,
    pattern: new RegExp(`(?<!\\p{L})${word.replace(/y$/, '(?:y|ies)')}(?:e?s)?(?!\\p{L})`, 'gu'),
  })),
)
const HERBS = /\b(basil|thyme|rosemary|sage|dill|parsley|mint|chive|herb|oregano|chili)\b/

/**
 * Guesses the shop aisle from a normalized ingredient key. English puts the
 * noun last ("chicken broth" is a broth), so the match ending latest wins,
 * and the longest one breaks ties ("coconut milk" over "milk").
 */
export function guessCategory(key: string, unit = ''): Category {
  if (/\bfrozen\b/.test(key)) return 'Frozen'
  if (/\bdried\b/.test(key)) return HERBS.test(key) ? 'Spices & Seasoning' : 'Pantry'
  if (unit === 'can' || /\bcanned\b/.test(key)) return 'Pantry'

  let best = { end: -1, length: 0, category: 'Other' as Category }
  for (const { length, category, pattern } of INDEX) {
    const last = [...key.matchAll(pattern)].at(-1)
    if (!last) continue
    const end = last.index + last[0].length
    if (end > best.end || (end === best.end && length > best.length)) best = { end, length, category }
  }
  return best.category
}
