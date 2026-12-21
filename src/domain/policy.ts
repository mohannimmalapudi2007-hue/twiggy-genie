import {
  KNOWN_ALLERGENS,
  type CartRestrictions,
  type Diet,
  type DishRecord,
  type DomainErrorCode,
  type KnownAllergen,
} from "./types.js";

const DIET_STRICTNESS: Record<Diet, number> = {
  nonveg: 0,
  eggetarian: 1,
  veg: 2,
  jain: 3,
};

const KNOWN_ALLERGEN_SET = new Set<string>(KNOWN_ALLERGENS);

const ALLERGEN_ALIAS_MAP: Record<string, string[]> = {
  milk: ["dairy"],
  lactose: ["dairy"],
  paneer: ["dairy"],
  cheese: ["dairy"],
  butter: ["dairy"],
  ghee: ["dairy"],
  curd: ["dairy"],
  yogurt: ["dairy"],
  dairy: ["dairy"],
  wheat: ["gluten"],
  gluten: ["gluten"],
  soy: ["soy"],
  soya: ["soy"],
  peanut: ["peanut"],
  peanuts: ["peanut"],
  groundnut: ["peanut"],
  tree_nut: ["tree_nut"],
  "tree nut": ["tree_nut"],
  "tree nuts": ["tree_nut"],
  tree_nuts: ["tree_nut"],
  almond: ["tree_nut"],
  cashew: ["tree_nut"],
  walnut: ["tree_nut"],
  pistachio: ["tree_nut"],
  nut: ["peanut", "tree_nut"],
  nuts: ["peanut", "tree_nut"],
  egg: ["egg"],
  eggs: ["egg"],
  shellfish: ["shellfish"],
  prawn: ["shellfish"],
  prawns: ["shellfish"],
  crab: ["shellfish"],
  shrimp: ["shellfish"],
  lobster: ["shellfish"],
  fish: ["fish"], // Special name-based check
};

export interface NormalizedAllergen {
  canonical: string;
  raw: string;
  kind: "known" | "fish_name_check" | "unknown";
}

export function normalizeAllergens(rawList: string[]): NormalizedAllergen[] {
  const result: NormalizedAllergen[] = [];
  const seen = new Set<string>();

  for (const raw of rawList) {
    const key = raw.trim().toLowerCase().replace(/[\s-]+/g, "_");
    const spaceKey = raw.trim().toLowerCase().replace(/[_-]+/g, " ");
    if (!key) continue;

    const mapped = ALLERGEN_ALIAS_MAP[key] ?? ALLERGEN_ALIAS_MAP[spaceKey];
    if (mapped) {
      for (const m of mapped) {
        if (seen.has(m)) continue;
        seen.add(m);
        if (m === "fish") {
          result.push({ canonical: "fish", raw, kind: "fish_name_check" });
        } else if (KNOWN_ALLERGEN_SET.has(m)) {
          result.push({ canonical: m as KnownAllergen, raw, kind: "known" });
        }
      }
    } else {
      const unknownKey = `unknown:${key}`;
      if (!seen.has(unknownKey)) {
        seen.add(unknownKey);
        result.push({ canonical: key, raw, kind: "unknown" });
      }
    }
  }

  return result;
}

export function tightenDiet(profileDiet: Diet, requestedDiet?: Diet): Diet {
  if (!requestedDiet) return profileDiet;
  return DIET_STRICTNESS[requestedDiet] > DIET_STRICTNESS[profileDiet]
    ? requestedDiet
    : profileDiet;
}

export function isDietCompatible(effectiveDiet: Diet, dish: Pick<DishRecord, "vegType" | "jainFriendly">): boolean {
  switch (effectiveDiet) {
    case "jain":
      return dish.jainFriendly === true;
    case "veg":
      return dish.vegType === "veg";
    case "eggetarian":
      return dish.vegType === "veg" || dish.vegType === "egg";
    case "nonveg":
      return true;
  }
}

export interface PolicyCheckResult {
  allowed: boolean;
  reasons: string[];
  codes: DomainErrorCode[];
  effectiveDiet: Diet;
  allergenNote: string;
}

export function formatAllergenNote(effectiveAllergens: NormalizedAllergen[]): string {
  if (effectiveAllergens.length === 0) {
    return "Labels are restaurant-declared; kitchen cross-contact data is not available.";
  }
  const names = effectiveAllergens.map((a) => a.canonical).join(", ");
  return `No listed ${names}; kitchen cross-contact data is not available. Labels are restaurant-declared.`;
}

export function checkDish(
  profileDiet: Diet,
  profileAllergens: string[],
  cartRestrictions: CartRestrictions | null,
  dish: Pick<DishRecord, "name" | "vegType" | "jainFriendly" | "allergens">
): PolicyCheckResult {
  const effectiveDiet = tightenDiet(profileDiet, cartRestrictions?.diet);
  const combinedRawAllergens = [
    ...profileAllergens,
    ...(cartRestrictions?.allergens ?? []),
  ];
  const normalized = normalizeAllergens(combinedRawAllergens);

  const reasons: string[] = [];
  const codes: DomainErrorCode[] = [];

  if (!isDietCompatible(effectiveDiet, dish)) {
    codes.push("DIET_CONFLICT");
    if (effectiveDiet === "jain") {
      reasons.push(`Dish "${dish.name}" is not Jain-friendly.`);
    } else if (effectiveDiet === "veg") {
      reasons.push(`Dish "${dish.name}" is ${dish.vegType}, which conflicts with vegetarian diet.`);
    } else if (effectiveDiet === "eggetarian") {
      reasons.push(`Dish "${dish.name}" is non-veg, which conflicts with eggetarian diet.`);
    }
  }

  const dishAllergens = new Set(dish.allergens.map((a) => a.trim().toLowerCase()));
  for (const allergen of normalized) {
    if (allergen.kind === "unknown") {
      codes.push("ALLERGEN_CONFLICT");
      reasons.push(
        `Cannot verify allergen "${allergen.raw}" from restaurant-declared allergen data (failing closed).`
      );
    } else if (allergen.kind === "fish_name_check") {
      if (/\bfish\b/i.test(dish.name)) {
        codes.push("ALLERGEN_CONFLICT");
        reasons.push(
          `Dish "${dish.name}" matches fish by name-based check (fish is not tagged in allergen data).`
        );
      }
    } else if (dishAllergens.has(allergen.canonical)) {
      codes.push("ALLERGEN_CONFLICT");
      reasons.push(
        `Dish "${dish.name}" lists allergen "${allergen.canonical}".`
      );
    }
  }

  return {
    allowed: reasons.length === 0,
    reasons,
    codes: [...new Set(codes)],
    effectiveDiet,
    allergenNote: formatAllergenNote(normalized),
  };
}
