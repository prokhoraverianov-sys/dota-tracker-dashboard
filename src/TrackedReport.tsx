import { useEffect, useId, useState } from "react"
import type { z } from "zod"
import type { Api } from "./api"
import { type MapDTO, message, postDraftWeights, scheduleSchema } from "./contracts"
import { mapPath, percent, query, time } from "./domain"
import { DREAMLEAGUE, dreamLeaguePhase } from "./dreamleague"
import { StageVerdict } from "./MapOutcome"
import { evaluateMap, mapStages, stageNames } from "./map-outcome"
import { decimalPrice, reportPrice } from "./report-price"
import { minutes } from "./reporting"
import { MetricHelp } from "./StatsHelp"
import { tournamentPhase } from "./tournament-phase"
import { Empty, Notice } from "./ui"
import { TeamIdentity } from "./VisualIdentity"
import { postWeightLabel, weightedPost } from "./weighted-post"

function StageStats({
  maps,
  showStartingBank,
}: {
  readonly maps: MapDTO[]
  readonly showStartingBank: boolean
}) {
  const titleId = useId()
  const scenarios = ["pre", ...postDraftWeights] as const
  return (
    <section className="panel report-comparison-panel stage-summary">
      <h2 id={titleId}>Результаты прогнозов на сыгранных картах</h2>
      <div className="table-scroll">
        <table className="report-table" aria-labelledby={titleId}>
          <thead>
            <tr>
              <th scope="col">
                <MetricHelp label="Прогноз">
                  PRE рассчитывается до драфта. POST учитывает полный драфт карты. Вес рядом с POST
                  определяет силу его влияния на прогноз победителя.
                </MetricHelp>
              </th>
              <th scope="col">
                <MetricHelp label="Зашло">
                  Число карт, где выбранная моделью команда победила. Включает поздние и
                  восстановленные прогнозы.
                </MetricHelp>
              </th>
              <th scope="col">
                <MetricHelp label="Не зашло">
                  Число карт, где выбранная моделью команда проиграла. Включает поздние и
                  восстановленные прогнозы.
                </MetricHelp>
              </th>
              <th scope="col">
                <MetricHelp label="Ср. котировка PRE / POST">
                  Среднее десятичных коэффициентов на выбранные команды в фазе сценария. Под средним
                  указаны число карт с такой ценой и число цен из истории рынка.
                </MetricHelp>
              </th>
              <th scope="col">
                <MetricHelp label="Итоговый банк">
                  Условный остаток от $100. На карту с подтверждённой котировкой приходится $20. При
                  попадании прибыль равна $20 × (коэффициент − 1), при промахе убыток $20.
                </MetricHelp>
              </th>
              <th scope="col">
                <MetricHelp label="Точность оригиналов в фазе">
                  Доля попаданий среди исходных прогнозов, записанных в подтверждённом окне своей
                  фазы. Для POST это окно от полного драфта до начала игры.
                </MetricHelp>
              </th>
            </tr>
          </thead>
          <tbody>
            {scenarios.map((stage) => {
              const label = stage === "pre" ? "PRE" : `POST · ${postWeightLabel(stage)}`
              const verdicts = maps.map((map) =>
                stage === "pre" ? evaluateMap(map, stage) : weightedPost(map, stage),
              )
              const phase = stage === "pre" ? "pre" : "post"
              const scored = verdicts.filter((item) => item?.hit != null)
              const hits = scored.filter((item) => item?.hit).length
              const wins = verdicts.filter((v) => v?.comparison === true).length
              const losses = verdicts.filter((v) => v?.comparison === false).length
              const prices = maps.flatMap((map, index) => {
                const v = verdicts[index]
                const quote =
                  v?.comparison != null && v.selected ? reportPrice(map, phase, v.selected) : null
                return quote ? [{ ...quote, won: v?.comparison === true }] : []
              })
              const restoredPrices = prices.filter((quote) => quote.retrospective).length
              const mean = prices.length
                ? prices.reduce((sum, q) => sum + q.value, 0) / prices.length
                : null
              const profitCents = prices.reduce(
                (sum, q) => sum + (q.won ? Math.round(2000 * (q.value - 1)) : -2000),
                0,
              )
              return (
                <tr key={stage}>
                  <th scope="row">{label}</th>
                  <td>{wins + losses > 0 ? wins : "—"}</td>
                  <td>{wins + losses > 0 ? losses : "—"}</td>
                  <td>
                    {mean != null
                      ? decimalPrice(mean)
                      : `Котировки ${stageNames[phase]} не подтверждены`}
                    <small className="metric-note">
                      {prices.length} из {maps.length} карт
                      {restoredPrices > 0 && ` · из истории рынка: ${restoredPrices}`}
                    </small>
                  </td>
                  <td>
                    {prices.length || showStartingBank
                      ? `$${decimalPrice(100 + profitCents / 100)}`
                      : "—"}
                  </td>
                  <td>
                    {scored.length ? percent(hits / scored.length) : "—"}
                    <small className="metric-note">
                      {hits} из {scored.length}
                    </small>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </section>
  )
}

export function TrackedReport({
  api,
  tournament,
  initialSearch = "",
  stats,
}: {
  readonly api: Pick<Api, "request">
  readonly tournament: string
  readonly initialSearch?: string
  readonly stats: boolean
}) {
  const [data, setData] = useState<z.infer<typeof scheduleSchema> | null>(null)
  const [error, setError] = useState("")
  const [search, setSearch] = useState(initialSearch)
  useEffect(() => {
    let active = true
    let pending = false
    async function refresh() {
      if (pending) return
      pending = true
      try {
        const next = await api.request(`/schedule?${query({ tournament })}`, scheduleSchema)
        if (active) {
          setData(next)
          setError("")
        }
      } catch (err) {
        if (active) setError(message(err))
      } finally {
        pending = false
      }
    }
    const poll = () => {
      if (document.visibilityState === "visible") void refresh()
    }
    void refresh()
    const timer = window.setInterval(poll, 60_000)
    document.addEventListener("visibilitychange", poll)
    return () => {
      active = false
      window.clearInterval(timer)
      document.removeEventListener("visibilitychange", poll)
    }
  }, [api, tournament])
  const all = data?.series.flatMap((series) => series.maps.map((map) => ({ map, series }))) ?? []
  const playable = all.filter(({ map }) => map.play_status !== "unplayed")
  const played = playable.filter(({ map }) => map.result && !map.result_conflict)
  const livePhases = new Map(data?.event?.slots.map((slot) => [slot.series_id, slot.phase]))
  const dreamLeague = tournament === DREAMLEAGUE.key
  const phaseFor = (series: (typeof all)[number]["series"]) => {
    const source = series.phase ?? livePhases.get(series.series_id) ?? series.group?.name
    return dreamLeague
      ? dreamLeaguePhase(series.series_id, series.starts_at_utc, series.best_of, source)
      : tournamentPhase(series.series_id, source)
  }
  const terms = search.toLocaleLowerCase("ru").trim().split(/\s+/).filter(Boolean)
  const visible = playable.filter(({ map, series }) => {
    const label =
      `${phaseFor(series)} ${map.team_a} ${map.team_b} ${series.series_id} ${map.result?.steam_match_id ?? ""}`.toLocaleLowerCase(
        "ru",
      )
    return terms.every((term) => label.includes(term))
  })
  return (
    <>
      {error && <Notice error>{error}</Notice>}
      {!data ? (
        !error && <Empty title="Загружаем карты турнира…" />
      ) : (
        <>
          <div className="report-counts">
            <div>
              <strong>{played.length}</strong>
              {stats ? (
                <MetricHelp label="карт с результатом">
                  Сыгранные карты с подтверждённым результатом в пределах выбранного турнира.
                </MetricHelp>
              ) : (
                <span>карт с результатом</span>
              )}
            </div>
            <div>
              <strong>{playable.length - played.length}</strong>
              {stats ? (
                <MetricHelp label="слотов без результата">
                  Карты в расписании, для которых ещё нет подтверждённого результата.
                </MetricHelp>
              ) : (
                <span>слотов без результата</span>
              )}
            </div>
            <div>
              <strong>{all.length - playable.length}</strong>
              {stats ? (
                <MetricHelp label="карт отпали по счёту">
                  Карты, которые стали не нужны после победы в серии. Например, третья карта при
                  счёте 2:0.
                </MetricHelp>
              ) : (
                <span>карт отпали по счёту</span>
              )}
            </div>
          </div>
          {stats && (
            <StageStats maps={played.map((item) => item.map)} showStartingBank={dreamLeague} />
          )}
          <section className="panel history-panel">
            <div className="panel-heading">
              <h2>Карты турнира</h2>
              <label>
                Поиск по картам
                <input
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Команда, стадия или ID"
                />
              </label>
            </div>
            {stats && (
              <div className="stats-map-help">
                <MetricHelp label="Как читать прогнозы по картам">
                  Стадия показывает группу или раунд плей-офф. Под победителем указана фактическая
                  длительность. PRE показывает выбор до драфта, POST — выбор по полному драфту с
                  весом 0,25. Поздние и восстановленные расчёты подписаны в строке карты.
                </MetricHelp>
              </div>
            )}
            {visible.length ? (
              <div className="table-scroll">
                <table className="report-table">
                  <thead>
                    <tr>
                      <th>Матч</th>
                      <th>Стадия</th>
                      <th>Победитель</th>
                      <th>PRE</th>
                      <th>POST · 0,25</th>
                    </tr>
                  </thead>
                  <tbody className="tracked-map-rows">
                    {visible.map(({ map, series }) => (
                      <tr key={`${series.series_id}/${map.map_number}`}>
                        <td>
                          <a
                            className="tracked-map-pair"
                            href={`#${mapPath(map)}?${query({ tournament })}`}
                          >
                            <TeamIdentity name={map.team_a} size="sm" />
                            <TeamIdentity name={map.team_b} size="sm" />
                          </a>
                          <small className="metric-note">
                            Карта {map.map_number} ·{" "}
                            {time(map.result?.started_at_utc ?? series.starts_at_utc)}
                          </small>
                        </td>
                        <td data-mobile-label="Стадия">
                          {phaseFor(series) || "Стадия уточняется"}
                        </td>
                        <td data-mobile-label="Победитель">
                          {map.result_conflict ? (
                            "Источники расходятся"
                          ) : map.result ? (
                            <>
                              {map.result.winner === "A" ? map.team_a : map.team_b}
                              <small className="metric-note">
                                {minutes(map.result.duration_seconds)}
                              </small>
                            </>
                          ) : (
                            "Ожидается результат"
                          )}
                        </td>
                        {mapStages.map((stage) => (
                          <td key={stage} data-mobile-label={stage.toUpperCase()}>
                            <StageVerdict map={map} stage={stage} />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <Empty title="Карт по выбранным условиям нет" />
            )}
          </section>
        </>
      )}
    </>
  )
}
