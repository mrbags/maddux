/**
 * What a proposal is worth, for the dashboard: the recommended pricing tier
 * if the Pricing section names one, otherwise the client's stated budget.
 */

interface Tier {
  name: string;
  amount: number;
  line: string;
}

function money(s: string): number | null {
  const m = s.replace(/,/g, "").match(/(\d+(?:\.\d+)?)\s*(k)?/i);
  if (!m) return null;
  const n = Number(m[1]) * (m[2] ? 1000 : 1);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
}

/** Tiers written as "**Name - $X,XXX:** what's included" (the format the prompt asks for). */
export function readTiers(pricing: string): Tier[] {
  const tiers: Tier[] = [];
  for (const line of pricing.split("\n")) {
    const m = line.match(/\*\*\s*([^*$]+?)\s*[-–—:]\s*\$\s?([\d,]+(?:\.\d+)?\s*k?)[^*]*\*\*/i);
    if (!m) continue;
    const amount = money(m[2]);
    if (amount) tiers.push({ name: m[1].replace(/\(.*?\)/g, "").trim(), amount, line });
  }
  return tiers;
}

export function proposalValue(pricing: string, budget: string): { amount: number; label: string } | null {
  const tiers = readTiers(pricing);
  if (tiers.length) {
    const intro = pricing.split(/\n\s*[-*] /)[0].toLowerCase();
    const pick =
      tiers.find((t) => /recommend/i.test(t.line)) ??
      tiers.find((t) => t.name && intro.includes(t.name.toLowerCase())) ??
      tiers[Math.floor((tiers.length - 1) / 2)];
    return { amount: pick.amount, label: pick.name ? `${pick.name} tier` : "Recommended tier" };
  }
  const b = money(budget);
  return b ? { amount: b, label: "Budget" } : null;
}

export function formatMoney(n: number): string {
  return n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
}
