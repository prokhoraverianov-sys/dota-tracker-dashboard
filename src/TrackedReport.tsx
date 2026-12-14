import { Check, X } from "lucide-react"
import { useEffect, useMemo, useState } from "react"
import type { Api } from "./api"
import { message } from "./contracts"
import { mapPath, query, time } from "./domain"
import { DREAMLEAGUE, dreamLeaguePhase } from "./dreamleague"
import { SortMaps, TeamFilter } from "./ListControls"
import { compareCards, matchesSearch } from "./map-list"
import { savedExpansion, useListPosition, useViewChoice } from "./navigation"
import { decimalPrice } from "./report-price"
import { minutes } from "./reporting"
import { labels, type MapResults, money, resultsFor, summarize } from "./results"
import { MetricHelp } from "./StatsHelp"
import { loadSchedule, recentSchedule } from "./schedule-cache"
import { tournamentPhase } from "./tournament-phase"
import { Empty, Notice } from "./ui"
import { TeamIdentity } from "./VisualIdentity"
import "./results.css"

function Summary({
  rows,
  selected,
  choose,
}: {
  rows: MapResults[]
  selected: number
  choose: (i: number) => void
}) {
  const metrics = labels.map((_, i) => summarize(rows, i))
  const old = rows.filter((r) => r.archive).length
  return (
    <section className="bank-summary">
      <table aria-label="Результаты прогнозов на сыгранных картах">
        <thead>
          <tr>
            <th>Сценарий</th>
            <th>Зашло</th>
            <th>
              <span>Не зашло</span>
            </th>
            <th className="wide">Точность</th>
            <th className="wide">Ставок</th>
            <th className="wide">Ср. коэф.</th>
            <th>Прибыль</th>
            <th>
              <MetricHelp label="Банк">
                Условный остаток от $100. Каждый сценарий начинает с $100 и ставит по $20 без
                порога. При попадании прибыль равна $20 × (коэффициент − 1), при промахе −$20. Без
                цены учитываем только исход.
              </MetricHelp>
            </th>
          </tr>
        </thead>
        <tbody>
          {metrics.map((m, i) => (
            <tr key={labels[i]} className={selected === i ? "chosen" : ""}>
              <th scope="row">
                <button type="button" aria-pressed={selected === i} onClick={() => choose(i)}>
                  {labels[i]}
                </button>
              </th>
              <td>{m.wins}</td>
              <td>{m.losses}</td>
              <td className="wide">
                {m.wins + m.losses
                  ? `${((m.wins * 100) / (m.wins + m.losses)).toFixed(1).replace(".", ",")}%`
                  : "—"}
              </td>
              <td className="wide">{m.bets}</td>
              <td className="wide">{m.mean ? decimalPrice(m.mean) : "—"}</td>
              <td className={m.profit > 0 ? "hit-text" : m.profit < 0 ? "miss-text" : ""}>
                {m.bets ? money(m.profit, true) : "—"}
              </td>
              <td>{m.bets ? money(m.bank) : "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <details className="calculation-notes" {...savedExpansion("method")}>
        <summary>
          <span>Карт {rows.length} · Старт $100 · Ставка $20</span>
          <span>Как считали</span>
        </summary>
        <p>
          Выберите строку сводки, чтобы увидеть коэффициенты и прибыль по каждой карте. Условный
          банк по всем оценённым картам, включая поздние расчёты и ретроспективу. Ставка
          фиксирована, 20% от старта, без порога. Без цены исход учитывается только в точности.
        </p>
        <p>
          Котировки PRE — {rows.filter((r) => r.pre).length}, котировки POST —{" "}
          {rows.filter((r) => r.post).length}, обе фазы на одном рынке —{" "}
          {rows.filter((r) => r.paired).length}.{" "}
          {old > 0 && (
            <>
              «Архив · фаза не подтверждена» — {old}. Для этих карт взята прежняя пара цен во всех
              пяти сценариях.
            </>
          )}
        </p>
        {rows.some((r) => r.fromBook) && (
          <p>
            Для завершённых турниров использована сверенная версия таблиц от 14 декабря 2026 года.
            Источник конкретной цены и время доступны в турнирной книге.
          </p>
        )}
        <table aria-label="Детализация расчёта">
          <thead>
            <tr>
              <th>Сценарий</th>
              <th>Ставок</th>
              <th>Ср. коэф.</th>
              <th>
                <MetricHelp label="Оригиналы">
                  Попадания среди прогнозов, записанных в подтверждённом окне фазы. Восстановленные
                  и поздние расчёты исключены.
                </MetricHelp>
              </th>
              <th>Нет оценки</th>
              <th>Смена выбора</th>
              <th>К старту</th>
            </tr>
          </thead>
          <tbody>
            {metrics.map((m, i) => (
              <tr key={labels[i]}>
                <th scope="row">{labels[i]}</th>
                <td>{m.bets}</td>
                <td>{m.mean ? decimalPrice(m.mean) : "—"}</td>
                <td>{m.original ? `${m.hits} из ${m.original}` : "—"}</td>
                <td>{rows.length - m.wins - m.losses}</td>
                <td>{i ? `+${m.helped} / −${m.hurt}` : "—"}</td>
                <td>{m.bets ? `${decimalPrice(m.profit / 100)}%` : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p>
          Смена выбора показывает, сколько ошибок PRE исправил POST (+) и сколько верных прогнозов
          заменил ошибочными (−).
        </p>
      </details>
    </section>
  )
}

function Pick({ value }: { value: MapResults["picks"][number] | undefined }) {
  if (!value?.team) return <span title={value?.note}>—</span>
  return (
    <span
      className={value.won == null ? "" : value.won ? "hit-text" : "miss-text"}
      title={[value.note, value.won == null ? "" : value.won ? "Зашло" : "Не зашло"]
        .filter(Boolean)
        .join(" · ")}
    >
      {value.won != null &&
        (value.won ? (
          <Check aria-label="Зашло" size={14} />
        ) : (
          <X aria-label="Не зашло" size={14} />
        ))}
      {value.team}
    </span>
  )
}

function matchesFilter(data: MapResults, verdict: string, post: number) {
  if (!verdict) return true
  const a = data.picks[0]?.won,
    b = data.picks[post]?.won
  if (verdict === "changed") return a != null && b != null && a !== b
  if (verdict === "missing") return a == null || b == null
  return (verdict.startsWith("pre") ? a : b) === verdict.endsWith("win")
}

export function TrackedReport({
  api,
  tournament,
  initialSearch = "",
}: {
  readonly api: Pick<Api, "request">
  readonly tournament: string
  readonly initialSearch?: string
}) {
  const [data, setData] = useState(() => recentSchedule(api, tournament))
  useListPosition(!!data)
  const [error, setError] = useState("")
  const [search, setSearch] = useViewChoice("search", initialSearch)
  const [team, setTeam] = useViewChoice("team")
  const [stage, setStage] = useViewChoice("phase")
  const [verdict, setVerdict] = useViewChoice("verdict")
  const [order, setOrder] = useViewChoice("sort", "new")
  const [scenario, choose] = useViewChoice("selectedScenario", "2")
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

  const selected = Number(scenario)
  const post = selected || 2
  const all = useMemo(() => {
    const phases = new Map(data?.event?.slots.map((slot) => [slot.series_id, slot.phase]))
    return (
      data?.series.flatMap((series) => {
        const source = series.phase ?? phases.get(series.series_id) ?? series.group?.name
        const phase =
          tournament === DREAMLEAGUE.key
            ? dreamLeaguePhase(series.series_id, series.starts_at_utc, series.best_of, source)
            : tournamentPhase(series.series_id, source)
        return series.maps
          .filter((m) => m.play_status !== "unplayed")
          .map((map) => ({ map, phase, start: series.starts_at_utc, values: resultsFor(map) }))
      }) ?? []
    )
  }, [data, tournament])
  const stages = [
    ...new Set(all.flatMap((r) => [r.phase.split(" · ")[0] ?? "", r.phase]).filter(Boolean)),
  ].sort((a, b) => a.localeCompare(b, "ru", { numeric: true }))
  const filtered = all.filter(
    ({ map, phase, values }) =>
      (!team || [map.team_a, map.team_b].includes(team)) &&
      (!stage || phase === stage || phase.startsWith(`${stage} · `)) &&
      matchesSearch(map, search, phase) &&
      matchesFilter(values, verdict, post),
  )
  const common = filtered.filter(({ values }) => values.comparable)
  const visible = (scope === "common" ? common : filtered).sort((a, b) =>
    compareCards(a.map, b.map, order, a.start, b.start),
  )
  const played = visible.filter(({ map }) => map.result && !map.result_conflict)
  const filteredOn = team || stage || search || verdict || order !== "new" || scope === "common"
  return (
    <>
      {error && <Notice error>{error}</Notice>}
      {!data ? (
        !error && <Empty title="Загружаем карты турнира…" />
      ) : (
        <>
          <div className="results-controls">
            <TeamFilter
              teams={all.flatMap(({ map }) => [map.team_a, map.team_b])}
              value={team}
              change={setTeam}
            />
            <select
              value={stage}
              aria-label="Этап турнира"
              onChange={(e) => setStage(e.target.value)}
            >
              <option value="">Все этапы</option>
              {stages.map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
            <select
              aria-label="Выборка для сравнения"
              value={scope}
              onChange={(e) => setScope(e.target.value)}
            >
              <option value="all">Все карты · {filtered.length}</option>
              <option value="common">Обе фазы · {common.length}</option>
            </select>
            <select
              value={verdict}
              aria-label="Результат прогноза"
              onChange={(e) => setVerdict(e.target.value)}
            >
              <option value="">Все прогнозы</option>
              <option value="pre-win">PRE · Зашло</option>
              <option value="pre-loss">PRE · Не зашло</option>
              <option value="post-win">{labels[post]} · Зашло</option>
              <option value="post-loss">{labels[post]} · Не зашло</option>
              <option value="changed">Смена выбора</option>
              <option value="missing">Нет оценки PRE или POST</option>
            </select>
            {filteredOn && (
              <button
                className="text-button"
                type="button"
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
          {played.length > 0 && (
            <Summary
              rows={played.map((row) => row.values)}
              selected={selected}
              choose={(i) => choose(String(i))}
            />
          )}
          <section className="results-matches">
            <header>
              <h2>
                Карты <span>{visible.length}</span>
              </h2>
              <input
                aria-label="Поиск по картам"
                type="search"
                placeholder="Команды или Steam ID"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <SortMaps value={order} change={setOrder} />
            </header>
            {visible.length ? (
              <table className="results-log">
                <thead>
                  <tr>
                    <th>UTC+7</th>
                    <th>Матч</th>
                    <th>Победитель</th>
                    <th>PRE</th>
                    <th>{labels[post]}</th>
                    <th>Коэф.</th>
                    <th>{labels[selected]} · $</th>
                  </tr>
                </thead>
                <tbody className="result-rows">
                  {visible.map(({ map, values, phase, start }) => {
                    const pick = values.picks[selected]
                    const winner = map.result?.winner === "A" ? map.team_a : map.team_b
                    return (
                      <tr key={`${map.series_id}/${map.map_number}`}>
                        <td>
                          {time(map.result?.started_at_utc ?? start).replace(",", "")}
                          <small>Карта {map.map_number}</small>
                        </td>
                        <td>
                          <a
                            className="result-pair"
                            href={`#${mapPath(map)}?${query({ tournament })}`}
                            title={`Карта ${map.map_number} · Steam ${map.result?.steam_match_id ?? "—"}`}
                          >
                            <TeamIdentity name={map.team_a} size="sm" />
                            <span>–</span>
                            <TeamIdentity name={map.team_b} size="sm" />
                          </a>
                          <small>{phase}</small>
                        </td>
                        <td data-label="Победа">
                          {map.result_conflict ? (
                            "Спорный итог"
                          ) : map.result ? (
                            <>
                              {winner}
                              <small>{minutes(map.result.duration_seconds)}</small>
                            </>
                          ) : (
                            "Ожидается"
                          )}
                        </td>
                        <td data-label="PRE">
                          <Pick value={values.picks[0]} />
                        </td>
                        <td data-label={labels[post]}>
                          <Pick value={values.picks[post]} />
                        </td>
                        <td
                          data-label="Коэф."
                          title={
                            values.archive
                              ? `Архив · фаза не подтверждена · ${values.archive.join(" · ")}`
                              : labels[selected]
                          }
                        >
                          {pick?.price ? decimalPrice(pick.price) : "—"}
                          {values.archive && <small>Архив</small>}
                        </td>
                        <td
                          data-label={labels[selected]}
                          className={
                            !pick?.profit ? "" : pick.profit > 0 ? "hit-text" : "miss-text"
                          }
                        >
                          {pick?.profit != null ? money(pick.profit, true) : "—"}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            ) : (
              <Empty title="Карт по выбранным условиям нет" />
            )}
          </section>
        </>
      )}
    </>
  )
}
