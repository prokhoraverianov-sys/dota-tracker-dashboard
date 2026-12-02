import { useId } from "react"
import { PLAY_IN_NAME } from "./playin-data"
import { sheetUrl } from "./reporting"

const essenceWorkbook =
  "https://docs.google.com/spreadsheets/d/1IIQflogtraP8L-Jl8ZL8Q_ltMJm4TgWzM5XTHxqNAz8/edit"
const workbooks = [
  {
    name: "BLAST Slam IX",
    url: "https://docs.google.com/spreadsheets/d/1I-3A7ba_GCofTMm1rZTjP24k_5GlHt-xCaX6RxSisc0/edit#gid=1204429685",
  },
  { name: "1win Essence III", url: `${essenceWorkbook}#gid=1204429685` },
  { name: PLAY_IN_NAME, url: `${essenceWorkbook}#gid=2026112602` },
  { name: "PARI Universe", url: `${sheetUrl}#gid=1204429685` },
  {
    name: "DreamLeague Season 30",
    url: "https://docs.google.com/spreadsheets/d/1stV4fgklHyP4kqEk4JBtkYpbzAK0OBPXlhme7nTMeJc/edit#gid=1204429685",
  },
]

export function TournamentWorkbooks() {
  return (
    <nav className="stats-workbooks" aria-label="Турнирные таблицы">
      <h2>Турнирные таблицы</h2>
      <ul>
        {workbooks.map(({ name, url }) => (
          <li key={name}>
            <a href={url} target="_blank" rel="noreferrer">
              {name} <span aria-hidden="true">↗</span>
            </a>
          </li>
        ))}
      </ul>
    </nav>
  )
}

export function MetricHelp({
  label,
  children,
}: {
  readonly label: string
  readonly children: string
}) {
  const id = useId()
  const trigger = (
    <>
      <span>{label}</span>
      <span className="metric-help-icon" aria-hidden="true">
        ?
      </span>
    </>
  )
  if (typeof HTMLElement === "undefined" || !("popover" in HTMLElement.prototype)) {
    return (
      <details className="metric-help">
        <summary className="metric-help-trigger">{trigger}</summary>
        <p>{children}</p>
      </details>
    )
  }
  return (
    <div className="metric-help">
      <button type="button" className="metric-help-trigger" popoverTarget={id}>
        {trigger}
      </button>
      <div id={id} className="metric-help-popover" popover="auto">
        <p className="metric-help-title">{label}</p>
        <p>{children}</p>
      </div>
    </div>
  )
}
