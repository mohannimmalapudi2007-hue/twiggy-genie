import { describe, it, expect } from "vitest";
import { extractConstraintsFromText, hasActionableFoodSignal } from "../../src/agent/parser.js";
import { isUnambiguousConsent } from "../../src/agent/consent.js";

describe("Agent: Deterministic Constraint Parser", () => {
  it("extracts English and Hinglish allergens, budget, and diet", () => {
    const res1 = extractConstraintsFromText(
      "order something spicy under 300 that arrives in 30 minutes, no peanuts, I am vegetarian"
    );
    expect(res1.allergens).toContain("peanut");
    expect(res1.maxTotal).toBe(300);
    expect(res1.diet).toBe("veg");

    const res2 = extractConstraintsFromText("bina dairy aur kaju mat dalna, ₹350 ke andar jain food");
    expect(res2.allergens).toContain("dairy");
    expect(res2.allergens).toContain("tree_nut");
    expect(res2.maxTotal).toBe(350);
    expect(res2.diet).toBe("jain");
  });

  it("extracts nuts as 'nuts' so policy expands to peanut + tree_nut", () => {
    const res = extractConstraintsFromText("no nuts please, I have a sesame allergy");
    expect(res.allergens).toContain("nuts");
    expect(res.allergens).toContain("sesame");
  });
});

describe("Agent: Consent Gate", () => {
  it("accepts unambiguous English and Hinglish consent", () => {
    expect(isUnambiguousConsent("yes")).toBe(true);
    expect(isUnambiguousConsent("Confirm!")).toBe(true);
    expect(isUnambiguousConsent("place it")).toBe(true);
    expect(isUnambiguousConsent("haan")).toBe(true);
    expect(isUnambiguousConsent("kar do")).toBe(true);
    expect(isUnambiguousConsent("yes please")).toBe(true);
  });

  it("rejects hedged, modifying, or questioning replies", () => {
    expect(isUnambiguousConsent("yes but make it two")).toBe(false);
    expect(isUnambiguousConsent("okay, what else is there?")).toBe(false);
    expect(isUnambiguousConsent("swap the paneer for something less spicy")).toBe(false);
    expect(isUnambiguousConsent("no, cancel")).toBe(false);
    expect(isUnambiguousConsent("yes, change the address")).toBe(false);
  });
});

describe("Agent: Vague-Request Pre-Tool Guard", () => {
  it("blocks cart mutations on completely vague requests", () => {
    expect(hasActionableFoodSignal("Something nice", { hasCartItems: false, hasPriorTurns: false })).toBe(false);
    expect(hasActionableFoodSignal("Suggest something", { hasCartItems: false, hasPriorTurns: false })).toBe(false);
    expect(hasActionableFoodSignal("Make it two", { hasCartItems: false, hasPriorTurns: false })).toBe(false);
  });

  it("allows actionable requests and contextual multi-turn follow-ups", () => {
    expect(hasActionableFoodSignal("Something spicy under ₹300", { hasCartItems: false, hasPriorTurns: false })).toBe(true);
    expect(hasActionableFoodSignal("Order vegetarian paneer biryani", { hasCartItems: false, hasPriorTurns: false })).toBe(true);
    expect(hasActionableFoodSignal("Make it two", { hasCartItems: true, hasPriorTurns: true })).toBe(true);
  });
});
