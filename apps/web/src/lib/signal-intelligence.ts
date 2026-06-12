export type Persona = "founder" | "agency" | "investor";

export type SignalIntelligence = {
  whyItMatters?: string;
  operatorAction?: string;
};

export type AnalysisRow = { dimension: string; body: string };

/** Primary analysis dimension per persona for operator-action framing. */
const OPERATOR_DIMENSION: Record<Persona, string> = {
  founder:  "opportunity",
  agency:   "enterprise",
  investor: "economic",
};

export const PERSONA_LABELS: Record<Persona, string> = {
  founder:  "Founders",
  agency:   "Agencies",
  investor: "Investors",
};

export function pickIntelligence(
  analyses: AnalysisRow[],
  persona: Persona = "founder",
): SignalIntelligence {
  const byDim = Object.fromEntries(analyses.map((a) => [a.dimension, a.body.trim()]).filter(([, b]) => b));

  const whyItMatters =
    byDim.strategic ||
    byDim.economic ||
    byDim.long_term ||
    undefined;

  const opDim = OPERATOR_DIMENSION[persona];
  const operatorAction =
    byDim[opDim] ||
    byDim.opportunity ||
    byDim.strategic ||
    undefined;

  return { whyItMatters, operatorAction };
}

export function attachIntelligence<T extends { id: string }>(
  rows: T[],
  analysisMap: Map<string, AnalysisRow[]>,
  persona: Persona = "founder",
): Array<T & SignalIntelligence> {
  return rows.map((row) => ({
    ...row,
    ...pickIntelligence(analysisMap.get(row.id) ?? [], persona),
  }));
}
