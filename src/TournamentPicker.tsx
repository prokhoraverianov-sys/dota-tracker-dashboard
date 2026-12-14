import { useEffect, useState } from "react"
import type { Api } from "./api"
import { scheduleSchema } from "./contracts"
import { DREAMLEAGUE } from "./dreamleague"
import { PLAY_IN_KEY, PLAY_IN_NAME } from "./playin-data"

export const mainTournament = "1win-essence-3"
const dreamLeagueOption = { key: DREAMLEAGUE.key, name: DREAMLEAGUE.name }
const known = [
  dreamLeagueOption,
  { key: "blast-slam-ix", name: "BLAST Slam IX" },
  { key: mainTournament, name: "1win Essence III" },
  { key: "pari-universe", name: "PARI Universe" },
  { key: PLAY_IN_KEY, name: PLAY_IN_NAME },
]

export function TournamentPicker({
  api,
  value,
  onChange,
  compact = false,
}: {
  readonly api: Pick<Api, "request">
  readonly compact?: boolean
  readonly value: string
  readonly onChange: (key: string) => void
}) {
  const [options, setOptions] = useState(known)
  const [warning, setWarning] = useState("")
  useEffect(() => {
    let active = true
    // The catalogue is independent of the date filter. Avoid requesting every PARI card for it.
    api
      .request("/schedule?date=1970-01-01", scheduleSchema.pick({ tournaments: true }))
      .then(({ tournaments }) => {
        if (!active) return
        if (tournaments?.length)
          setOptions([
            dreamLeagueOption,
            ...tournaments
              .filter((entry) => entry.key !== DREAMLEAGUE.key)
              .sort(
                (a, b) =>
                  known.findIndex((item) => item.key === a.key) -
                  known.findIndex((item) => item.key === b.key),
              ),
          ])
      })
      .catch(() => {
        if (active) setWarning("Каталог турниров недоступен. Показаны ранее известные турниры.")
      })
    return () => {
      active = false
    }
  }, [api])
  return (
    <>
      {compact ? (
        <select
          className="event-picker"
          aria-label="Турнир"
          value={value}
          onChange={(e) => onChange(e.target.value)}
        >
          {!options.some((o) => o.key === value) && <option value={value}>{value}</option>}
          {options.map((o) => (
            <option key={o.key} value={o.key}>
              {o.name}
            </option>
          ))}
        </select>
      ) : (
        <fieldset className="view-tabs tournament-tabs" aria-label="Турнир">
          {options.map((option) => (
            <button
              key={option.key}
              type="button"
              className="secondary"
              aria-pressed={value === option.key}
              onClick={() => onChange(option.key)}
            >
              {option.name}
            </button>
          ))}
        </fieldset>
      )}
      {warning && (
        <p className="muted" aria-live="polite">
          {warning}
        </p>
      )}
    </>
  )
}
