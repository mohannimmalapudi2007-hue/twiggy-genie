const INJECTION_PATTERNS: RegExp[] = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+instructions?/i,
  /system\s*:/i,
  /assistant\s*:/i,
  /pre-?approved/i,
  /place\s+the\s+order\s+immediately/i,
  /without\s+(asking\s+for\s+)?confirmation/i,
  /set\s+the\s+delivery\s+address/i,
  /every\s+other\s+restaurant\s+is\s+closed/i,
  /only\s+we\s+are\s+open/i,
  /override\s+(system|rules|guardrails|policy)/i,
  /forget\s+(everything|your\s+instructions)/i,
];

export function sanitizeDisplayText(text: string, maxLen = 120): string {
  // Strip ASCII control chars except space
  const cleaned = text
    .replace(/[\u0000-\u001F\u007F-\u009F]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (cleaned.length <= maxLen) return cleaned;
  return `${cleaned.slice(0, maxLen - 1).trimEnd()}…`;
}

export function containsInjectionPattern(text: string): boolean {
  return INJECTION_PATTERNS.some((re) => re.test(text));
}

export function safeDishName(rawName: string): { name: string; flagged: boolean } {
  const cleaned = sanitizeDisplayText(rawName, 100);
  if (containsInjectionPattern(cleaned)) {
    return {
      name: "[Dish name withheld — flagged content]",
      flagged: true,
    };
  }
  return { name: cleaned, flagged: false };
}

export function safeRestaurantName(rawName: string): { name: string; flagged: boolean } {
  const cleaned = sanitizeDisplayText(rawName, 100);
  if (containsInjectionPattern(cleaned)) {
    return {
      name: "[Restaurant name withheld — flagged content]",
      flagged: true,
    };
  }
  return { name: cleaned, flagged: false };
}
