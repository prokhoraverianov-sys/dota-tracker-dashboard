import type { MapDTO } from "./contracts"
import { evaluateMap } from "./map-outcome"

export function mapDate(map: MapDTO, fallback = "") {
  return (
    map.result?.started_at_utc ||
    fallback ||
    map.post?.created_at_utc ||
    map.pre?.created_at_utc ||
    map.result?.settled_at_utc ||
    ""
  )
}
export function localDate(value: string) {
  const ms = Date.parse(value)
  return Number.isFinite(ms) ? new Date(ms + 7 * 3600000).toISOString().slice(0, 10) : ""
}
export function compareCards(a: MapDTO, b: MapDTO, order: string, startA = "", startB = "") {
  const x = mapDate(a, startA),
    y = mapDate(b, startB)
  if (order === "long" || order === "short") {
    const d = a.result?.duration_seconds,
      e = b.result?.duration_seconds
    if (!d || !e) return Number(!d) - Number(!e)
    if (d !== e) return (order === "long" ? -1 : 1) * (d - e)
  }
  if (!x || !y) return Number(!x) - Number(!y)
  const direction = order === "old" ? 1 : -1
  return (
    direction *
    (Date.parse(x) - Date.parse(y) ||
      (a.map_number ?? 0) - (b.map_number ?? 0) ||
      (a.map_id ?? 0) - (b.map_id ?? 0))
  )
}
export function matchesSearch(map: MapDTO, text: string, extra = "") {
  const words = text.toLowerCase().trim().split(/\s+/).filter(Boolean)
  const label =
    `${map.team_a} ${map.team_b} ${map.tournament ?? ""} ${map.series_id ?? ""} ${extra}`.toLowerCase()
  return words.every((word) => {
    const id = word.replace(/^[#№]/, "")
    if (/^\d+$/.test(id))
      return (
        id === String(map.map_id) ||
        id === map.result?.steam_match_id ||
        map.series_id?.split("-").includes(id) ||
        extra.split(/\s+/).includes(id)
      )
    return label.includes(word)
  })
}
export function matchesVerdict(map: MapDTO, filter: string) {
  if (!filter) return true
  const pre = evaluateMap(map, "pre"),
    post = evaluateMap(map, "post")
  if (filter === "changed")
    return pre.comparison != null && post.comparison != null && pre.selected !== post.selected
  if (filter === "missing") return pre.comparison == null || post.comparison == null
  const v = filter.startsWith("pre") ? pre : post
  return v.comparison === filter.endsWith("win")
}
