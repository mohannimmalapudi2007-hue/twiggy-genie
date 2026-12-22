import type { Diet } from "../domain/types.js";

export interface ExtractedConstraints {
  allergens: string[];
  maxTotal?: number;
  diet?: Diet;
}

const ALLERGEN_KEYWORDS: Array<{ pattern: RegExp; allergen: string }> = [
  { pattern: /\b(peanuts?|moongphali|singdana)\b/i, allergen: "peanut" },
  { pattern: /\b(tree\s*nuts?|almonds?|cashews?|kaju|badam|walnuts?|pistachios?)\b/i, allergen: "tree_nut" },
  { pattern: /\b(nuts?)\b/i, allergen: "nuts" },
  { pattern: /\b(dairy|milk|lactose|paneer|cheese|butter|ghee|doodh|dahi)\b/i, allergen: "dairy" },
  { pattern: /\b(gluten|wheat|atta|maida)\b/i, allergen: "gluten" },
  { pattern: /\b(soy|soya)\b/i, allergen: "soy" },
  { pattern: /\b(eggs?|anda|ande)\b/i, allergen: "egg" },
  { pattern: /\b(shellfish|prawns?|jhinga|crab|shrimp|lobster)\b/i, allergen: "shellfish" },
  { pattern: /\b(fish|machli)\b/i, allergen: "fish" },
  { pattern: /\b(sesame|til)\b/i, allergen: "sesame" },
];

const NEGATION_CONTEXT = /\b(no|without|allergic\s+to|allergy|avoid|free|exclude|bina|mat|nahi|nhi)\b/i;

export function extractConstraintsFromText(text: string): ExtractedConstraints {
  const allergens: string[] = [];

  // Check if the message mentions allergy/avoidance/no-X
  const clauses = text.split(/[,;.!?]+/);
  for (const clause of clauses) {
    if (NEGATION_CONTEXT.test(clause) || /gluten[- ]free|dairy[- ]free|nut[- ]free|peanut[- ]free/i.test(clause)) {
      for (const { pattern, allergen } of ALLERGEN_KEYWORDS) {
        if (pattern.test(clause)) {
          allergens.push(allergen);
        }
      }
    }
  }

  let maxTotal: number | undefined;
  const budgetMatch =
    /(?:under|below|within|max(?:imum)?|budget(?:\s+of)?|less\s+than)\s*₹?\s*(\d{2,5})/i.exec(text) ??
    /₹\s*(\d{2,5})\s*(?:ke\s+andar|or\s+less|max)/i.exec(text);
  if (budgetMatch) {
    const val = Number(budgetMatch[1]);
    if (Number.isFinite(val) && val > 0) {
      maxTotal = val;
    }
  }

  let diet: Diet | undefined;
  if (/\bjain\b/i.test(text)) {
    diet = "jain";
  } else if (/\b(vegetarian|veg\s+only|shakahari|pure\s+veg)\b/i.test(text)) {
    diet = "veg";
  } else if (/\beggetarian\b/i.test(text)) {
    diet = "eggetarian";
  }

  return {
    allergens: [...new Set(allergens)],
    maxTotal,
    diet,
  };
}

const FOOD_SIGNAL_PATTERNS: RegExp[] = [
  // Cuisines
  /\b(south\s*indian|north\s*indian|chinese|street\s*food|healthy|seafood|biryani|desserts?|jain\s*food)\b/i,
  // Common dishes / food items / meal types
  /\b(dosa|idli|vada|upma|uttapam|paneer|chicken|mutton|fish|prawn|egg|rice|fried\s*rice|noodles|curry|chaat|thali|naan|roti|paratha|pulao|manchurian|tikka|kebab|samosa|halwa|jamun|kheer|cake|brownie|ice\s*cream|lassi|soup|salad|lunch|dinner|breakfast|snack|meal|sweet|combo)\b/i,
  // Spice / light preferences
  /\b(spicy|mild|less\s*spicy|teekha|light)\b/i,
  // Explicit restaurant reference
  /\b(R\d{3}|from\s+[a-z0-9\s]{3,})\b/i,
  // Order tracking / cancellation
  /\b(track|status|where\s+is\s+my\s+order|cancel)\b/i,
];

const FOLLOWUP_EDIT_PATTERN =
  /\b(make\s+it|swap|replace|change|remove|delete|add\s+one\s+more|another|double|two|three|2|3|less\s+spicy|cheaper)\b/i;

export function hasActionableFoodSignal(
  text: string,
  context: { hasCartItems: boolean; hasPriorTurns: boolean }
): boolean {
  const constraints = extractConstraintsFromText(text);
  if (constraints.maxTotal !== undefined) return true;
  if (FOOD_SIGNAL_PATTERNS.some((re) => re.test(text))) return true;

  // Multi-turn follow-ups (e.g. "make it two", "swap that") are actionable only with existing context/cart
  if ((context.hasCartItems || context.hasPriorTurns) && FOLLOWUP_EDIT_PATTERN.test(text)) {
    return true;
  }

  return false;
}
