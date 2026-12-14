import { useEffect, useState } from "react"
import type { Api } from "./api"
import type { MapDTO } from "./contracts"
import { mapPath, mapStatus, query } from "./domain"
import { loadSchedule, recentSchedule } from "./schedule-cache"

export function SeriesNavigation({
  map,
  api,
  tournament,
}: {
  map: MapDTO
  api: Api
  tournament: string | null
}) {
  const [data, setData] = useState(() => (tournament ? recentSchedule(api, tournament) : null))
  useEffect(() => {
    if (!tournament || !map.series_id || data) return
    let active = true
    loadSchedule(api, tournament)
      .then((result) => {
        if (active) setData(result)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [api, tournament, map.series_id, data])
  const series = data?.series.find((item) => item.series_id === map.series_id)
  if (
    !series ||
    !tournament ||
    ![map.team_a, map.team_b].every((name) => [series.team_a, series.team_b].includes(name))
  )
    return null
  const maps = series.maps.filter((item) => item.play_status !== "unplayed")
  if (maps.length < 2 || !maps.some((item) => item.map_number === map.map_number)) return null
  return (
    <nav aria-label="Карты серии" className="map-shortcuts">
      <span>Карты серии</span>
      {maps.map((item) => (
        <a
          key={item.map_number}
          aria-current={item.map_number === map.map_number ? "page" : undefined}
          aria-label={`Карта ${item.map_number}`}
          title={mapStatus(item)}
          href={`#${mapPath(item)}?${query({ tournament })}`}
        >
          {item.map_number}
        </a>
      ))}
    </nav>
  )
}
