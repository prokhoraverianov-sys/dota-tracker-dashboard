import { Archive, MoreHorizontal } from "lucide-react"
import { useId } from "react"
import type { Api } from "./api"
import { CompletedHistory } from "./CompletedHistory"
import type { Catalog } from "./contracts"
import { ForecastArchive } from "./ForecastArchive"
import { useViewChoice } from "./navigation"
import { SavedStats } from "./SavedStats"
import { TournamentWorkbooks } from "./StatsHelp"
import { mainTournament, TournamentPicker } from "./TournamentPicker"
import { TournamentStats } from "./TournamentStats"
import { TrackedReport } from "./TrackedReport"
import "./history-presentation.css"
import "./results.css"

export function ResultsPage({
  api,
  catalog,
  navigate,
  initialSearch,
  tournament,
}: {
  readonly api: Api
  readonly catalog: Catalog
  readonly navigate: (path: string) => void
  readonly initialSearch: string
  readonly tournament: string
}) {
  const [view, setView] = useViewChoice("results", "maps")
  const selected = tournament || mainTournament
  const menu = useId()
  const choices = [
    ["maps", "Карты и сводка"],
    ["archive", "Архив прогнозов"],
    ["saved", "Архив моделей"],
    ...(selected === "pari-universe"
      ? [
          ["pari", "История PARI"],
          ["analysis", "Разбор PARI"],
        ]
      : []),
  ] as const
  const all = view === "archive" || view === "saved"
  return (
    <div className="results-page">
      <header className="results-top">
        {view === "maps" ? (
          <h1>Результаты</h1>
        ) : (
          <button className="text-button" type="button" onClick={() => setView("maps")}>
            ← К результатам
          </button>
        )}
        {!all && (
          <TournamentPicker
            api={api}
            value={selected}
            compact
            onChange={(key) => navigate(`/stats?tournament=${encodeURIComponent(key)}`)}
          />
        )}
        {view === "maps" && (
          <button
            className="open-archive text-button"
            type="button"
            onClick={() => setView("archive")}
          >
            <Archive size={15} />
            Архив прогнозов
          </button>
        )}
        <button
          type="button"
          popoverTarget={menu}
          className="results-options"
          aria-label="Ещё разделы и таблицы"
        >
          <MoreHorizontal size={19} />
        </button>
        <div id={menu} popover="auto" className="results-menu">
          {choices.map(
            ([key, label]) =>
              key &&
              key !== view && (
                <button
                  key={key}
                  type="button"
                  popoverTarget={menu}
                  popoverTargetAction="hide"
                  onClick={() => setView(key)}
                >
                  {label}
                </button>
              ),
          )}
          <p>Google Таблицы</p>
          <TournamentWorkbooks />
        </div>
      </header>
      {view === "archive" ? (
        <ForecastArchive api={api} navigate={navigate} />
      ) : view === "saved" ? (
        <SavedStats api={api} />
      ) : view === "pari" ? (
        <CompletedHistory api={api} catalog={catalog} initialSearch={initialSearch} />
      ) : view === "analysis" ? (
        <TournamentStats api={api} catalog={catalog} />
      ) : (
        <TrackedReport
          key={selected}
          api={api}
          tournament={selected}
          initialSearch={initialSearch}
        />
      )}
    </div>
  )
}
