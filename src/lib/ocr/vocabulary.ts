import { FOOD_WORDS } from '../categories'

/** Words that turn up in recipes, used to settle letters the reader was unsure about. */
const WORDS = `
grandma grandmas mom moms dad aunt uncle family favorite best easy quick simple classic homemade recipe kitchen serves servings yield prep cook time oven temp
soup stew chili casserole lasagna meatloaf meatballs curry stir fry roast bake pie cake cookies brownies bars muffins pancakes waffles bread biscuits rolls
dip sauce gravy dressing marinade frosting icing glaze filling crust topping crumble cobbler pudding custard fudge candy salad slaw sandwich burgers tacos
enchiladas burritos quesadilla nachos pizza pasta alfredo carbonara bolognese marinara risotto pilaf goulash stroganoff chowder bisque gumbo jambalaya
ingredients directions instructions method notes optional to taste for the and or with of in into until about each per plus more from from not
teaspoon teaspoons tablespoon tablespoons cup cups ounce ounces pound pounds gram grams pint quart gallon liter cloves clove can cans jar package packages pkg
box bag bunch head slice slices stick sticks sprig sprigs stalk stalks pinch dash handful piece pieces dozen inch lbs
small medium large extra big thin thick fine coarse whole half halves halved quarter quarters
chopped diced minced sliced grated shredded crushed ground cubed peeled seeded cored trimmed melted softened beaten sifted packed drained rinsed divided
pure cooked uncooked frozen thawed fresh dried dry canned raw ripe toasted roasted smoked boneless skinless lean juice juiced zest zested room temperature
red green yellow white black brown orange purple golden dark light sweet sour spicy mild hot cold warm bitter salted unsalted plain unsweetened sweetened
kosher sea table purpose all self rising cake bread wheat almond powdered granulated confectioners caster heavy whipping half sour skim whole evaporated condensed
virgin vegetable canola sunflower avocado sesame coconut peanut balsamic apple cider wine rice distilled
cayenne pepper flakes curry powder cumin paprika cinnamon oregano bay leaf leaves garlic onion seasoning italian taco cajun chili chilis chilies chiles
tomato tomatoes paste crushed broth stock bouillon cubes beef chicken turkey pork sausage bacon ham shrimp salmon tuna
cheddar mozzarella parmesan cream cheese cottage monterey jack swiss provolone velveeta
beans kidney pinto navy black refried chickpeas lentils corn peas carrots celery potatoes mushrooms peppers spinach broccoli
worcestershire soy teriyaki barbecue ketchup mustard mayonnaise relish salsa hot sriracha honey syrup molasses vanilla extract cocoa chocolate chips
baking soda cornstarch yeast gelatin shortening margarine butter buttermilk eggs egg yolks whites milk water oil sugar flour salt oats
nuts walnuts pecans almonds raisins cranberries marshmallows graham crackers crumbs panko
preheat heat oven skillet pan pot saucepan bowl dish sheet rack foil parchment wrap lid cover uncovered covered greased grease lightly
add stir mix combine whisk beat fold blend pour place put set aside remove transfer return bring boil simmer reduce drain rinse season sprinkle drizzle toss
spread top layer arrange roll knead press cut chop dice mince slice brown saute sear fry bake broil grill steam melt chill refrigerate cool freeze serve garnish
minutes minute hours hour seconds degrees overnight high low medium over under occasionally frequently constantly gently thoroughly well together smooth tender
golden bubbly thick thickened done through evenly side sides first then next last while when after before if you can make ahead enjoy remaining rest mixture
tsp tbsp crisco some angel food tin moderate level heaping scant generous boiling shortening sifting about loaf mash mashed lemon lime orange grind gingerbread
ginger pudding suet lard oleo raisin currants dates pineapple cherries cherry maple pumpkin zucchini banana bananas blueberry strawberry rhubarb peach
batter dough center toothpick inserted comes out clean let stand sit more needed
`

export const VOCABULARY = new Set([...WORDS.split(/\s+/), ...FOOD_WORDS].filter((w) => w.length >= 3))

/** Pairs that settle a tie between two real words, as in "beet broth" against "beef broth". */
export const PAIRS = new Set(
  `beef broth|beef stock|beef bouillon|ground beef|chicken broth|chicken stock|chicken breast|chicken breasts|chicken thighs|ground turkey|ground pork|bay leaf|bay leaves
  |chili powder|curry powder|garlic powder|onion powder|baking powder|baking soda|cocoa powder|ground cumin|ground cinnamon|ground ginger|ground nutmeg|ground cloves
  |red pepper|green pepper|bell pepper|black pepper|white pepper|cayenne pepper|pepper flakes|green chilis|green chiles|green onion|green onions|green beans|sweet paprika
  |smoked paprika|yellow onion|white onion|red onion|tomato paste|tomato sauce|tomato soup|olive oil|avocado oil|vegetable oil|canola oil|coconut oil|sesame oil|soy sauce
  |hot sauce|brown sugar|white sugar|powdered sugar|sour cream|heavy cream|cream cheese|cottage cheese|cheddar cheese|lemon juice|lime juice|lemon zest|vanilla extract
  |kidney beans|black beans|pinto beans|garlic minced|cloves garlic|clove garlic|chopped tomatoes|diced tomatoes|crushed tomatoes|mild curry|maple syrup|corn starch`
    .split('|')
    .map((p) => p.trim()),
)
