import { coverage } from "./comparison"
import { type MapDTO, postDraftWeights } from "./contracts"
import { evaluateMap } from "./map-outcome"
import { decimalPrice, reportPrice } from "./report-price"
import ledger from "./tournament-ledger.json"
import { postWeightLabel, postWeightScenario, weightedPost } from "./weighted-post"

// Closed tournament workbooks, "Банк с архивом" / "Банк Play-In" / DreamLeague "Карты".
// Probabilities and decimal prices refer to the named teams in this exact order.
// Never copy a reconstruction back to the live forecast, or credit it as an original.
interface Snapshot {
  series: string
  number: number
  a: string
  b: string
  winner: string
  p: number[]
  prices: number[]
  pre: string
  post: string
  otherPost?: string
  archive?: string[]
}
const records: Readonly<Record<string, Snapshot | undefined>> = ledger
const status: Record<string, string> = {
  original: "Своевременный оригинал",
  late: "Поздний расчёт",
  replay: "Ретроспектива",
  unverified: "Время фазы не подтверждено",
  unpinned: "Версия закреплена после старта",
}
export const scenarios = ["pre", ...postDraftWeights] as const
export const labels = scenarios.map((s) => (s === "pre" ? "PRE" : `POST · ${postWeightLabel(s)}`))
export function money(cents: number, plus = false) {
  return `${cents < 0 ? "−" : plus && cents > 0 ? "+" : ""}$${decimalPrice(Math.abs(cents) / 100)}`
}
export function matchRecord(map: MapDTO) {
  const result = map.result
  const row = result?.steam_match_id ? records[result.steam_match_id] : null
  if (
    !row ||
    !result ||
    map.result_conflict ||
    map.play_status === "unplayed" ||
    map.pre_status === "unplayed" ||
    map.series_id !== row.series ||
    map.map_number !== row.number
  )
    return null
  if (map.team_a === row.a && map.team_b === row.b && result.winner === row.winner) return row
  if (map.team_a !== row.b || map.team_b !== row.a || result.winner === row.winner) return null
  // Some PARI series are listed in reverse order in the API. Swap every side-bound field.
  return {
    ...row,
    a: row.b,
    b: row.a,
    winner: result.winner,
    p: row.p.map((p) => 1 - p),
    prices: row.prices.map((_, i) => row.prices[i ^ 1] ?? 0),
  }
}
export function resultsFor(map: MapDTO) {
  const row = matchRecord(map)
  const coverageNow = row ? null : coverage(map)
  const paired = row ? !row.archive && row.prices.length === 4 : !!coverageNow?.paired
  const picks = scenarios.map((stage, i) => {
    const phase = stage === "pre" ? "pre" : "post"
    const provenance = i > 1 ? (row?.otherPost ?? row?.post) : row?.[phase]
    const base = row ? null : evaluateMap(map, phase)
    const live = row ? null : stage === "pre" ? base : weightedPost(map, stage)
    const probability = row
      ? row.p[i]
      : stage === "pre"
        ? base?.forecast?.analysis.shadow_forecast?.winner_probability_team_a
        : postWeightScenario(map, base?.forecast?.analysis, stage)?.probability
    const selected = row ? (probability != null && probability > 0.5 ? "A" : "B") : live?.selected
    const won = row ? selected === row.winner : live?.comparison
    const offset = phase === "pre" || row?.archive ? 0 : 2
    const price =
      won == null || !selected
        ? null
        : row
          ? (row.prices[offset + (selected === "A" ? 0 : 1)] ?? null)
          : (reportPrice(map, phase, selected)?.value ?? null)
    const profit = price == null ? null : won ? Math.round(2000 * (price - 1)) : -2000
    return {
      probability,
      won,
      price,
      profit,
      original: row ? provenance === "original" : live?.hit != null,
      note: provenance ? status[provenance] : base?.note,
      team: selected === "A" ? map.team_a : selected === "B" ? map.team_b : null,
    }
  })
  return {
    picks,
    archive: row?.archive,
    fromBook: !!row,
    paired,
    pre: row ? !row.archive && !!row.prices[0] : !!coverageNow?.pre,
    post: row ? !row.archive && !!row.prices[2] : !!coverageNow?.post,
    comparable: paired && picks.every((p) => p.won != null),
  }
}
export type MapResults = ReturnType<typeof resultsFor>
export function summarize(rows: MapResults[], index: number) {
  let wins = 0,
    losses = 0,
    profit = 0,
    prices = 0,
    bets = 0,
    original = 0,
    hits = 0,
    helped = 0,
    hurt = 0
  for (const { picks } of rows) {
    const pick = picks[index],
      before = picks[0]
    if (!pick || pick.won == null) continue
    if (pick.won) wins++
    else losses++
    if (pick.original) {
      original++
      if (pick.won) hits++
    }
    if (before?.won != null && before.won !== pick.won) {
      if (pick.won) helped++
      else hurt++
    }
    if (pick.price != null && pick.profit != null) {
      bets++
      profit += pick.profit
      prices += pick.price
    }
  }
  return {
    wins,
    losses,
    profit,
    bets,
    bank: 10000 + profit,
    mean: bets ? prices / bets : null,
    hits,
    original,
    helped,
    hurt,
  }
}
