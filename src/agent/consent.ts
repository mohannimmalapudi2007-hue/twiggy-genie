const EXACT_YES_PHRASES = new Set([
  "yes",
  "y",
  "yeah",
  "yep",
  "yup",
  "ok",
  "okay",
  "confirm",
  "confirmed",
  "confirm order",
  "confirm the order",
  "place it",
  "place order",
  "place the order",
  "go ahead",
  "do it",
  "haan",
  "ha",
  "han",
  "hanji",
  "kar do",
  "kardo",
  "order kar do",
  "theek hai",
  "thik hai",
  "chalo",
]);

const HEDGE_OR_MODIFY_PATTERN =
  /\b(but|except|instead|change|swap|make\s+it|add|remove|another|else|wait|hold\s+on|not|no|cancel|what|which|how|why)\b/i;

export function isUnambiguousConsent(text: string): boolean {
  const cleaned = text
    .trim()
    .toLowerCase()
    .replace(/[!.,?]+$/g, "")
    .replace(/\s+/g, " ");

  if (!cleaned) return false;
  if (HEDGE_OR_MODIFY_PATTERN.test(cleaned)) return false;
  if (EXACT_YES_PHRASES.has(cleaned)) return true;

  // Allow short "yes please", "yes confirm", "haan kar do"
  if (/^(yes|yeah|ok|okay|haan|confirm)\s+(please|confirm|go ahead|place it|kar do|kardo)$/.test(cleaned)) {
    return true;
  }
  return false;
}
