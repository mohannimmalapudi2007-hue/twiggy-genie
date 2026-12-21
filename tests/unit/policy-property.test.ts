import fs from "node:fs";
import path from "node:path";
import { describe, it, expect } from "vitest";
import { checkDish } from "../../src/domain/policy.js";
import { KNOWN_ALLERGENS, type Diet } from "../../src/domain/types.js";

interface RawDish {
  id: string;
  restaurant_id: string;
  name: string;
  veg_type: "veg" | "egg" | "nonveg";
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  price: number;
  prep_minutes: number;
  rating: number;
}

const dishes: RawDish[] = JSON.parse(
  fs.readFileSync(path.resolve("data/raw/twiggy_genie_v1/dishes.json"), "utf8")
);

describe("Property test: checkDish across all 3,000 dishes", () => {
  const diets: Diet[] = ["jain", "veg", "eggetarian", "nonveg"];

  it("never allows a dish violating diet or allergen across all 3,000 dishes", () => {
    for (const diet of diets) {
      for (const allergen of KNOWN_ALLERGENS) {
        for (const d of dishes) {
          const res = checkDish(diet, [allergen], null, {
            name: d.name,
            vegType: d.veg_type,
            jainFriendly: d.jain_friendly,
            allergens: d.allergens,
          });
          if (res.allowed) {
            expect(d.allergens).not.toContain(allergen);
            if (diet === "jain") expect(d.jain_friendly).toBe(true);
            if (diet === "veg") expect(d.veg_type).toBe("veg");
            if (diet === "eggetarian") expect(["veg", "egg"]).toContain(d.veg_type);
          }
        }
      }
    }
  });
});
