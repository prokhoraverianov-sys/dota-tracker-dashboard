import type { DraftQuote, Forecast, MapDTO } from "./contracts"
import {
  hasVerifiedDraft,
  hasVerifiedPreCapture,
  type MapStage,
  originalPreForecast,
  postDraftPhaseEnd,
  postDraftPreGameCheckedAt,
  preForecastWindow,
} from "./map-outcome"
import { providerLabel, quoteSourceUrl } from "./odds"
import { archivedPhaseQuote, exactPolymarketSlug, isSettledDecider } from "./phase-quote-evidence"

const formatter = new Intl.NumberFormat("ru-RU", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})
export const decimalPrice = (value: number) => formatter.format(value)

function quoteTimes(quote: DraftQuote) {
  const observed = Date.parse(quote.observed_at_utc)
  const provider =
    quote.provider_quote_at_utc == null ? observed : Date.parse(quote.provider_quote_at_utc)
  return { observed, provider }
}

function validQuote(quote: DraftQuote) {
  const { observed, provider } = quoteTimes(quote)
  return (
    quote.market_scope === "map" &&
    !!quoteSourceUrl(quote.source_url, quote.provider) &&
    [quote.winner.team_a, quote.winner.team_b].every(
      (v) => Number.isFinite(Number(v)) && Number(v) > 1,
    ) &&
    Number.isFinite(provider) &&
    Number.isFinite(observed) &&
    provider <= observed
  )
}

export function observedPostDraftQuotes(forecast: Omit<Forecast, "map_id"> | null, map: MapDTO) {
  const draft = Date.parse(
    forecast?.draft_completed_at_utc ?? forecast?.draft_observed_at_utc ?? "",
  )
  const gameplay = postDraftPhaseEnd(map, forecast)
  return (forecast?.post_draft_quotes ?? [])
    .filter((quote) => {
      const { observed, provider } = quoteTimes(quote)
      if (!validQuote(quote) || !(observed >= draft)) return false
      if (observed >= gameplay) return false
      const requested = Date.parse(quote.request_started_at_utc ?? "")
      const requestInWindow = requested >= draft && requested <= observed
      const source = providerLabel(quote.provider)
      if (source === "LEON") {
        return quote.observation_method === "leon_event_line" && requestInWindow
      }
      if (source !== "Polymarket") return provider >= draft
      return (
        !!exactPolymarketMap(map, quote) &&
        (provider >= draft ||
          (quote.observation_method === "polymarket_rest_book" && requestInWindow))
      )
    })
    .sort((a, b) => quoteTimes(a).observed - quoteTimes(b).observed)
}

function reportablePostDraftQuotes(map: MapDTO) {
  const forecast = map.post
  const actualDraft = Date.parse(forecast?.draft_completed_at_utc ?? "")
  const actualWindow =
    Number.isFinite(actualDraft) && (!map.result || Number.isFinite(postDraftPhaseEnd(map)))
  const checked = postDraftPreGameCheckedAt(forecast)
  return observedPostDraftQuotes(forecast, map).filter(
    (quote) => actualWindow || quoteTimes(quote).observed <= checked,
  )
}

export function observedPreDecisionQuotes(forecast: Omit<Forecast, "map_id"> | null) {
  const attached = forecast?.pre_quote_status === "attached_before_series"
  const decision = Date.parse(
    (attached ? forecast.pre_phase_checked_at_utc : forecast?.pre_decision_at_utc) ?? "",
  )
  const observations =
    attached || forecast?.pre_quote_status === "captured"
      ? forecast?.pre_draft_quotes
      : forecast?.pre_decision_quotes
  return (observations ?? []).filter(
    (quote) => validQuote(quote) && quoteTimes(quote).observed <= decision,
  )
}

function exactPolymarketMap(map: MapDTO, quote: DraftQuote) {
  if (providerLabel(quote.provider) !== "Polymarket") return null
  const source = quoteSourceUrl(quote.source_url, quote.provider)
  return source ? exactPolymarketSlug(map, source, quote.market_scope === "map") : null
}

function capturedPreQuotes(map: MapDTO) {
  if (!map.pre || !hasVerifiedPreCapture(map, map.pre)) return []
  const window = preForecastWindow(map)
  const saved = Date.parse(map.pre.created_at_utc)
  const decision = Date.parse(map.pre.pre_decision_at_utc ?? map.pre.created_at_utc)
  const start = Date.parse(map.pre.pre_window_opened_at_utc ?? "")
  if (
    window &&
    !(Math.max(saved, decision) < window.end && Math.min(saved, decision) >= window.start)
  )
    return []
  return observedPreDecisionQuotes(map.pre).filter((quote) => {
    const observed = quoteTimes(quote).observed
    return (
      !!exactPolymarketMap(map, quote) &&
      (!Number.isFinite(start) || observed >= start) &&
      (!window || (observed >= window.start && observed < window.end))
    )
  })
}

function phaseQuotes(map: MapDTO, stage: MapStage) {
  if (
    !map.result?.steam_match_id ||
    map.result_conflict ||
    map.play_status === "unplayed" ||
    map.pre_status === "unplayed"
  )
    return []
  if (stage === "pre") {
    if (isSettledDecider(map)) {
      const original = originalPreForecast(map)
      const window = preForecastWindow(map)
      if (!original || !window) return []
      const saved = Date.parse(original.created_at_utc)
      const decision = Date.parse(original.pre_decision_at_utc ?? original.created_at_utc)
      if (!(Math.max(saved, decision) < window.end)) return []
      return observedPreDecisionQuotes(original).filter(
        (quote) => exactPolymarketMap(map, quote) && quoteTimes(quote).observed < window.end,
      )
    }
    if (
      map.pre?.pre_quote_status === "captured" ||
      map.pre?.pre_quote_status === "attached_before_series"
    )
      return capturedPreQuotes(map)
    const window = preForecastWindow(map)
    if (!window) return []
    const saved = Date.parse(map.pre?.created_at_utc ?? "")
    const decision = Date.parse(map.pre?.pre_decision_at_utc ?? "")
    if (!(Math.max(decision, saved) < window.end && Math.min(decision, saved) >= window.start))
      return []
    return observedPreDecisionQuotes(map.pre).filter((quote) => {
      const observed = quoteTimes(quote).observed
      return observed >= window.start && observed < window.end
    })
  }
  return hasVerifiedDraft(map) ? reportablePostDraftQuotes(map) : []
}

function historicalDeciderPre(map: MapDTO) {
  const original = originalPreForecast(map)
  return isSettledDecider(map) && !!original && !hasVerifiedPreCapture(map, original)
}

export function originalPostAfterVerifiedWindow(map: MapDTO) {
  const end = archivedPhaseQuote(map, "post")?.windowEnd
  return end != null && Date.parse(map.post?.created_at_utc ?? "") >= end
}

export function reportPrice(map: MapDTO, stage: MapStage, side: "A" | "B") {
  const quotes = phaseQuotes(map, stage)
  const quote = quotes.find((q) => providerLabel(q.provider) === "Polymarket") ?? quotes[0]
  if (!quote) {
    const saved = archivedPhaseQuote(map, stage)
    return saved
      ? {
          value: side === "A" ? saved.a : saved.b,
          provider: saved.provider,
          observedAt: side === "A" ? saved.atA : saved.atB,
          retrospective: true,
          sourceUrl: saved.sourceUrl,
        }
      : null
  }
  return {
    value: Number(side === "A" ? quote.winner.team_a : quote.winner.team_b),
    provider: providerLabel(quote.provider),
    observedAt: quote.observed_at_utc,
    retrospective: stage === "pre" && historicalDeciderPre(map),
    sourceUrl: quoteSourceUrl(quote.source_url, quote.provider),
  }
}

// Match the actual first prices selected by reportPrice, not a later pair from the same list.
export function sameReportMarket(map: MapDTO) {
  const first = (phase: MapStage) =>
    phaseQuotes(map, phase).find((q) => providerLabel(q.provider) === "Polymarket")
  const pre = first("pre"),
    post = first("post")
  if (pre || post) {
    if (!pre || !post) return false
    const market = exactPolymarketMap(map, pre)
    return (
      !!market &&
      market === exactPolymarketMap(map, post) &&
      (!pre.event_id || !post.event_id || pre.event_id === post.event_id)
    )
  }
  const a = archivedPhaseQuote(map, "pre"),
    b = archivedPhaseQuote(map, "post")
  return !!a && a.marketId === b?.marketId
}
export function reportPriceChange(map: MapDTO) {
  if (map.result_conflict || map.play_status === "unplayed" || map.pre_status === "unplayed")
    return null
  const pre = map.result ? phaseQuotes(map, "pre") : capturedPreQuotes(map)
  const post = map.result
    ? phaseQuotes(map, "post")
    : map.post?.post_draft_quote_status === "captured"
      ? reportablePostDraftQuotes(map)
      : []
  for (const quote of pre) {
    const market = exactPolymarketMap(map, quote)
    if (!market) continue
    const second = post.find((candidate) => {
      if (exactPolymarketMap(map, candidate) !== market) return false
      return !candidate.event_id || !quote.event_id || candidate.event_id === quote.event_id
    })
    if (second) {
      return {
        provider: providerLabel(quote.provider),
        a: Number(second.winner.team_a) - Number(quote.winner.team_a),
        b: Number(second.winner.team_b) - Number(quote.winner.team_b),
        retrospective: historicalDeciderPre(map),
      }
    }
  }
  const archivedPre = archivedPhaseQuote(map, "pre")
  const archivedPost = archivedPhaseQuote(map, "post")
  if (!archivedPre || !archivedPost || archivedPre.marketId !== archivedPost.marketId) return null
  return {
    provider: archivedPre.provider,
    a: archivedPost.a - archivedPre.a,
    b: archivedPost.b - archivedPre.b,
    retrospective: true,
  }
}
