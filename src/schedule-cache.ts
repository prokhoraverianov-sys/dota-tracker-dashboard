import type { z } from "zod"
import type { Api } from "./api"
import { scheduleSchema } from "./contracts"
import { query } from "./domain"

type Reader = Pick<Api, "request">
type Schedule = z.infer<typeof scheduleSchema>
// Only for list rendering and navigation. Always refresh the actual map from its own endpoint.
const lists = new WeakMap<Reader, Map<string, { at: number; data: Schedule }>>()
export function recentSchedule(api: Reader, tournament: string) {
  const found = lists.get(api)?.get(tournament)
  return found && Date.now() - found.at < 90_000 ? found.data : null
}
export async function loadSchedule(api: Reader, tournament: string) {
  const data = await api.request(`/schedule?${query({ tournament })}`, scheduleSchema)
  const list = lists.get(api) ?? new Map()
  list.set(tournament, { at: Date.now(), data })
  lists.set(api, list)
  return data
}
