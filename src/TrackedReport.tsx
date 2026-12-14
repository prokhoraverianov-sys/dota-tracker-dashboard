import { useEffect, useId, useState } from "react"
import type { Api } from "./api"
import { coverage, scenarioChange } from "./comparison"
import { type MapDTO, message, postDraftWeights } from "./contracts"
import { mapPath, percent, query, time } from "./domain"
import { DREAMLEAGUE, dreamLeaguePhase } from "./dreamleague"
import { SortMaps, TeamFilter } from "./ListControls"
import { StageVerdict } from "./MapOutcome"
import { compareCards, matchesSearch, matchesVerdict } from "./map-list"
import { evaluateMap, mapStages, stageNames } from "./map-outcome"
import { useListPosition, useViewChoice } from "./navigation"
import { postForecastLabel } from "./post-forecast-label"
import { decimalPrice, reportPrice } from "./report-price"
import { minutes } from "./reporting"
import { MetricHelp } from "./StatsHelp"
import { loadSchedule, recentSchedule } from "./schedule-cache"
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
      <p className="stats-rule">
        Старт $100 · ставка $20 (20% от старта) · без порога. Число ставок указано под средним
        коэффициентом. В общий счёт входят поздние и восстановленные прогнозы.
      </p>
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
                <MetricHelp label="Средний коэффициент">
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
              <th scope="col">
                <MetricHelp label="Прибыль">
                  Условная прибыль и доходность к стартовым $100. Без цены карта не участвует в
                  расчёте денег.
                </MetricHelp>
              </th>
              <th scope="col">
                <MetricHelp label="Без оценки">
                  Карты без проверяемого выбора, включая пропуски и неподтверждённые драфты. Они
                  исключены из попаданий и промахов.
                </MetricHelp>
              </th>
              <th scope="col">
                <MetricHelp label="Смена выбора">
                  Сколько раз POST исправил ошибку PRE или заменил верный выбор на ошибочный.
                  Учитываются только карты с обоими выборами.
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
              const delta = stage === "pre" ? null : scenarioChange(maps, stage)
              return (
                <tr key={stage}>
                  <th scope="row">{label}</th>
                  <td data-name="Зашло">{wins + losses > 0 ? wins : "—"}</td>
                  <td data-name="Не зашло">{wins + losses > 0 ? losses : "—"}</td>
                  <td data-name="Коэф. · ставки">
                    {mean != null
                      ? decimalPrice(mean)
                      : `Котировки ${stageNames[phase]} не подтверждены`}
                    <small className="metric-note">
                      {prices.length} из {maps.length} карт
                      {restoredPrices > 0 && ` · из истории рынка: ${restoredPrices}`}
                    </small>
                  </td>
                  <td data-name="Банк">
                    {prices.length || showStartingBank
                      ? `$${decimalPrice(100 + profitCents / 100)}`
                      : "—"}
                  </td>
                  <td data-name="Оригиналы">
                    {scored.length ? percent(hits / scored.length).replace(".", ",") : "—"}
                    <small className="metric-note">
                      {hits} из {scored.length}
                    </small>
                  </td>
                  <td data-name="Прибыль">
                    {prices.length ? (
                      <>
                        <strong
                          className={
                            profitCents > 0 ? "hit-text" : profitCents < 0 ? "miss-text" : ""
                          }
                        >
                          {profitCents > 0 ? "+" : profitCents < 0 ? "−" : ""}
                          {"$"}
                          {decimalPrice(Math.abs(profitCents) / 100)}
                        </strong>
                        <small className="metric-note">{decimalPrice(profitCents / 100)}%</small>
                      </>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td data-name="Без оценки">{maps.length - wins - losses}</td>
                  <td data-name="Смена выбора">
                    {delta?.compared ? (
                      <>
                        <span className="hit-text">+{delta.helped}</span> /{" "}
                        <span className="miss-text">−{delta.hurt}</span>
                        <small className="metric-note">из {delta.compared} карт</small>
                      </>
                    ) : (
                      "—"
                    )}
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
  const [data, setData] = useState(() => recentSchedule(api, tournament))
  useListPosition(!!data)
  const [error, setError] = useState("")
  const [search, setSearch] = useViewChoice("search", initialSearch)
  const [team, setTeam] = useViewChoice("team")
  const [stage, setStage] = useViewChoice("phase")
  const [verdict, setVerdict] = useViewChoice("verdict")
  const [order, setOrder] = useViewChoice("sort", "new")
  const [scope, setScope] = useViewChoice("scope", "all")
  useEffect(() => {
    let active = true
    let pending = false
    async function refresh() {
      if (pending) return
      pending = true
      try {
        const next = await loadSchedule(api, tournament)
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
  const livePhases = new Map(data?.event?.slots.map((slot) => [slot.series_id, slot.phase]))
  const dreamLeague = tournament === DREAMLEAGUE.key
  const phaseFor = (series: (typeof all)[number]["series"]) => {
    const source = series.phase ?? livePhases.get(series.series_id) ?? series.group?.name
    return dreamLeague
      ? dreamLeaguePhase(series.series_id, series.starts_at_utc, series.best_of, source)
      : tournamentPhase(series.series_id, source)
  }
  const stages = [...new Set(playable.map(({ series }) => phaseFor(series)).filter(Boolean))].sort(
    (a, b) => a.localeCompare(b, "ru", { numeric: true }),
  )
  const filtered = playable.filter(
    ({ map, series }) =>
      (!team || [map.team_a, map.team_b].includes(team)) &&
      (!stage || phaseFor(series) === stage || phaseFor(series).startsWith(`${stage} · `)) &&
      matchesSearch(map, search, phaseFor(series)) &&
      matchesVerdict(map, verdict),
  )
  const played = filtered.filter(({ map }) => map.result && !map.result_conflict)
  const prices = stats ? played.map(({ map }) => coverage(map)) : []
  const common = played.filter((_, i) => prices[i]?.comparable)
  const comparing = stats && scope === "common"
  const visible = [...(comparing ? common : filtered)].sort((a, b) =>
    compareCards(a.map, b.map, order, a.series.starts_at_utc, b.series.starts_at_utc),
  )
  const filteredOn = team || stage || search || verdict || order !== "new" || comparing
  return (
    <>
      {error && <Notice error>{error}</Notice>}
      {!data ? (
        !error && <Empty title="Загружаем карты турнира…" />
      ) : (
        <>
          <div className="list-controls">
            <input
              aria-label="Поиск по картам"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Команды, этап, Steam ID или № карты"
            />
            <TeamFilter
              teams={playable.flatMap(({ map }) => [map.team_a, map.team_b])}
              value={team}
              change={setTeam}
            />
            <select
              value={stage}
              aria-label="Этап турнира"
              onChange={(e) => setStage(e.target.value)}
            >
              <option value="">Все этапы</option>
              {[...new Set(stages.flatMap((name) => [name.split(" · ")[0] ?? name, name]))].map(
                (name) => (
                  <option key={name}>{name}</option>
                ),
              )}
            </select>
            {!stats && (
              <select
                value={verdict}
                aria-label="Результат прогноза"
                onChange={(e) => setVerdict(e.target.value)}
              >
                <option value="">Все прогнозы</option>
                <option value="pre-win">PRE · Зашло</option>
                <option value="pre-loss">PRE · Не зашло</option>
                <option value="post-win">POST · Зашло</option>
                <option value="post-loss">POST · Не зашло</option>
                <option value="changed">POST сменил выбор</option>
                <option value="missing">Без оценки PRE или POST</option>
              </select>
            )}
            <SortMaps value={order} change={setOrder} />
            {filteredOn && (
              <button
                type="button"
                className="text-button"
                onClick={() => {
                  setSearch("")
                  setTeam("")
                  setStage("")
                  setVerdict("")
                  setOrder("new")
                  setScope("all")
                }}
              >
                Сбросить
              </button>
            )}
          </div>
          {stats && (
            <>
              <div className="report-counts coverage-counts">
                <div>
                  <strong>{played.length}</strong>
                  <MetricHelp label="карт с результатом">
                    Сыгранные карты с подтверждённым результатом по выбранным фильтрам. Слоты,
                    отпавшие по счёту, исключены.
                  </MetricHelp>
                </div>
                <div>
                  <strong>{prices.filter((p) => p.pre).length}</strong>
                  <span>котировки PRE</span>
                </div>
                <div>
                  <strong>{prices.filter((p) => p.post).length}</strong>
                  <span>котировки POST</span>
                </div>
                <div>
                  <strong>{prices.filter((p) => p.paired).length}</strong>
                  <span>обе фазы на одном рынке</span>
                </div>
              </div>
              <div className="comparison-toggle">
                <fieldset className="view-tabs" aria-label="Выборка для сравнения">
                  <button
                    type="button"
                    className="secondary"
                    aria-pressed={!comparing}
                    onClick={() => setScope("all")}
                  >
                    Все карты · {played.length}
                  </button>
                  <button
                    type="button"
                    className="secondary"
                    aria-pressed={comparing}
                    onClick={() => setScope("common")}
                  >
                    Общие карты · {common.length}
                  </button>
                </fieldset>
                <p className="muted">
                  {comparing
                    ? "Один рынок Polymarket, обе фазы и выбор всех пяти сценариев."
                    : "Для прямого сравнения выберите общие карты."}
                </p>
              </div>
              {comparing && !common.length ? (
                <Empty title="Нет карт с обеими ценами и пятью выборами" />
              ) : (
                <StageStats
                  maps={(comparing ? common : played).map((item) => item.map)}
                  showStartingBank={dreamLeague}
                />
              )}
            </>
          )}
          <section className="panel history-panel">
            <div className="panel-heading">
              <div>
                <h2>
                  {stats ? "Карты в выборке" : "Карты турнира"} · {visible.length} из{" "}
                  {playable.length}
                </h2>
                <p className="muted">
                  {!stats && (
                    <>
                      С результатом {played.length} · без результата{" "}
                      {filtered.length - played.length} ·{" "}
                    </>
                  )}
                  Отпали по счёту в турнире {all.length - playable.length}
                  {data.refreshed_at_utc && <> · Обновлено {time(data.refreshed_at_utc)} UTC+7</>}
                </p>
              </div>
              {stats && (
                <MetricHelp label="Как читать прогнозы по картам">
                  Здесь показан основной POST каждой карты. Его вес и поправки могут отличаться от
                  отдельных сценариев в сводке. На странице карты можно проверить полный драфт и все
                  веса.
                </MetricHelp>
              )}
            </div>
            {visible.length ? (
              <div className="table-scroll">
                <table className="report-table">
                  <thead>
                    <tr>
                      <th>Матч</th>
                      <th>Стадия</th>
                      <th>Победитель</th>
                      <th>PRE</th>
                      <th>POST · основной</th>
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
                          <small className="metric-note">
                            {map.map_id != null && <>№{map.map_id} · </>}
                            {map.result?.steam_match_id && <>Steam {map.result.steam_match_id}</>}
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
                            {stage === "post" &&
                              postForecastLabel(evaluateMap(map, "post").forecast?.analysis) !==
                                "POST" && (
                                <small className="muted">
                                  {postForecastLabel(evaluateMap(map, "post").forecast?.analysis)}
                                </small>
                              )}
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
