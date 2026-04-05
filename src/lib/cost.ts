import type { Settings } from './settings'

/**
 * Estimates token count from text length.
 * Uses the ~4 characters per token heuristic (accurate for English/code).
 * Shown in the UI with a ~ prefix to indicate it's estimated.
 */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4)
}

/**
 * Computes estimated cost for a completed task.
 * Rates are read from settings (defaulting to Claude Sonnet pricing).
 */
export function computeTaskCost(
  fullPrompt: string,
  output: string,
  settings: Pick<Settings, 'costPerMTokenIn' | 'costPerMTokenOut'>
): { tokens_in: number; tokens_out: number; cost_usd: number } {
  const tokens_in = estimateTokens(fullPrompt)
  const tokens_out = estimateTokens(output)
  const rateIn = (settings.costPerMTokenIn ?? 3) / 1_000_000
  const rateOut = (settings.costPerMTokenOut ?? 15) / 1_000_000
  const cost_usd = tokens_in * rateIn + tokens_out * rateOut
  return { tokens_in, tokens_out, cost_usd }
}
