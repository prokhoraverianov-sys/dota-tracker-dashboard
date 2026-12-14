import { type MapDTO, postDraftWeights } from "./contracts"
import { evaluateMap } from "./map-outcome"
import { reportPrice, sameReportMarket } from "./report-price"
import { weightedPost } from "./weighted-post"

export function coverage(map: MapDTO) {
  const pre = reportPrice(map, "pre", "A")
  const post = reportPrice(map, "post", "A")
  const paired =
    pre?.provider === "Polymarket" && post?.provider === "Polymarket" && sameReportMarket(map)
  const comparable =
    paired &&
    evaluateMap(map, "pre").comparison != null &&
    postDraftWeights.every((weight) => weightedPost(map, weight)?.comparison != null)
  return { pre, post, paired, comparable }
}
export function scenarioChange(maps: MapDTO[], weight: (typeof postDraftWeights)[number]) {
  let helped = 0,
    hurt = 0,
    compared = 0
  for (const map of maps) {
    const pre = evaluateMap(map, "pre").comparison
    const post = weightedPost(map, weight)?.comparison
    if (pre == null || post == null) continue
    compared++
    if (pre !== post) {
      if (post) helped++
      else hurt++
    }
  }
  return { helped, hurt, compared }
}
