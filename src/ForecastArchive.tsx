import { Download, RefreshCw } from "lucide-react"
import { useEffect, useState } from "react"
import type { Api } from "./api"
import { historySchema, type MapDTO, message } from "./contracts"
import { mapPath, percent, time } from "./domain"
import { historyCsv, projectHistory } from "./history-results"
import { SortMaps, TeamFilter } from "./ListControls"
import { compareCards, localDate, mapDate, matchesSearch } from "./map-list"
import { useListPosition, useViewChoice } from "./navigation"
import { resultsFor } from "./results"
import { recentSchedule } from "./schedule-cache"
import { Empty, Notice } from "./ui"
import { TeamIdentity } from "./VisualIdentity"
import { loadVerifiedResults } from "./verified-results"

const recent = new WeakMap<Api, { at: number; items: MapDTO[] }>()
const pageSize = 30
export function ForecastArchive({ api, navigate }: { api: Api; navigate: (path: string) => void }) {
  const [team, setTeam] = useViewChoice("archive-team")
  const [from, setFrom] = useViewChoice("archive-from")
  const [to, setTo] = useViewChoice("archive-to")
  const [order, setOrder] = useViewChoice("archive-sort", "new")
  const [search, setSearch] = useViewChoice("archive-search")
  const [page, setPage] = useViewChoice("archive-page", "1")
  const [event, setEvent] = useViewChoice("archive-event")
  const [items, setItems] = useState<MapDTO[]>(() => recent.get(api)?.items ?? [])
  const [keys, setKeys] = useState(new Map<string, string>())
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(true)
  const [attempt, setAttempt] = useState(0)
  const [preview, setPreview] = useState(!recent.has(api))
  useListPosition(!preview || !!error)
  useEffect(() => {
    let active = true
    const saved = recent.get(api)
    setError("")
    setBusy(true)
    const register = loadVerifiedResults()
    register
      .then(async ([facts, snapshots]) => {
        if (!active || !facts) return
        const entries = Object.entries(facts.tournaments)
        setKeys(new Map(entries.map(([key, v]) => [v.name, key])))
        if (saved) return
        const preview = entries.flatMap(
          ([key, t]) =>
            recentSchedule(api, key)?.series.flatMap((s) => s.maps) ??
            Object.keys(t.series).flatMap((id) => snapshots?.[id] ?? []),
        )
        const projected = await projectHistory(preview, register)
        if (active && !recent.has(api))
          setItems(
            projected.filter(
              (m) =>
                m.play_status !== "unplayed" &&
                (m.pre || m.post || m.retrospective_pre || m.retrospective_post || m.result),
            ),
          )
      })
      .catch(() => {
        /* The full history remains available independently. */
      })
    if (!attempt && saved && Date.now() - saved.at < 60000) {
      setBusy(false)
      return () => {
        active = false
      }
    }
    api
      .request("/history", historySchema)
      .then((data) => projectHistory(data.items, register))
      .then((cards) => {
        if (!active) return
        const items = cards.filter((m) => m.play_status !== "unplayed")
        recent.set(api, { items, at: Date.now() })
        setItems(items)
        setPreview(false)
      })
      .catch((err) => {
        if (active) setError(`Полный архив недоступен. ${message(err)}`)
      })
      .finally(() => {
        if (active) setBusy(false)
      })
    return () => {
      active = false
    }
  }, [api, attempt])
  const invalid = !!from && !!to && from > to
  const visible = items
    .filter((m) => {
      const day = localDate(mapDate(m))
      return (
        (!team || m.team_a === team || m.team_b === team) &&
        (!event || event === m.tournament) &&
        (!from || day >= from) &&
        (!to || (!!day && day <= to)) &&
        matchesSearch(m, search)
      )
    })
    .sort((a, b) => compareCards(a, b, order))
  const pages = Math.max(1, Math.ceil(visible.length / pageSize))
  const current = Math.min(Number(page) || 1, pages)
  const first = (current - 1) * pageSize
  function download() {
    const url = URL.createObjectURL(
      new Blob(["\uFEFF", historyCsv(visible)], { type: "text/csv;charset=utf-8" }),
    )
    const link = document.createElement("a")
    link.href = url
    link.download = "dota-history.csv"
    link.click()
    URL.revokeObjectURL(url)
  }
  function change(set: (v: string) => void) {
    return (value: string) => {
      set(value)
      setPage("1")
    }
  }
  return (
    <>
      <div className="list-controls">
        <input
          type="search"
          aria-label="Поиск в архиве"
          placeholder="Команды или ID"
          value={search}
          onChange={(e) => change(setSearch)(e.target.value)}
        />
        <select
          aria-label="Турнир архива"
          value={event}
          onChange={(e) => change(setEvent)(e.target.value)}
        >
          <option value="">Все турниры</option>
          {[...new Set([...items.map((m) => m.tournament), event])].filter(Boolean).map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
        <TeamFilter
          value={team}
          teams={items.flatMap((m) => [m.team_a, m.team_b])}
          change={change(setTeam)}
        />
        <SortMaps value={order} change={change(setOrder)} />
        <label>
          С{" "}
          <input
            type="date"
            aria-label="С даты"
            value={from}
            onChange={(e) => change(setFrom)(e.target.value)}
          />
        </label>
        <label>
          По{" "}
          <input
            type="date"
            aria-label="По дату"
            value={to}
            onChange={(e) => change(setTo)(e.target.value)}
          />
        </label>
        <button
          type="button"
          className="text-button"
          onClick={() => {
            setEvent("")
            setTeam("")
            setSearch("")
            setFrom("")
            setTo("")
            setOrder("new")
            setPage("1")
          }}
        >
          Сбросить
        </button>
      </div>
      {error && <Notice error>{error}</Notice>}
      {invalid && <Notice error>Начало периода должно быть не позже конца.</Notice>}
      <section className="panel history-panel">
        <div className="panel-heading archive-heading">
          <div>
            <h2>
              {visible.length} из {items.length} карт
            </h2>
            <p className="muted" aria-live="polite">
              {preview ? "Часть архива из сохранённых данных. " : ""}
              {busy
                ? "Загружаем полный архив…"
                : error
                  ? "Обновление не удалось."
                  : "UTC+7 · Вероятности первой команды до драфта и после него при весе 0,5."}
            </p>
          </div>
          <div className="actions">
            <button
              type="button"
              className="secondary"
              disabled={busy}
              aria-label="Обновить архив"
              onClick={() => setAttempt((n) => n + 1)}
            >
              <RefreshCw size={16} />
            </button>
            <button
              type="button"
              className="secondary"
              disabled={!visible.length || preview || busy}
              onClick={download}
            >
              <Download size={16} /> CSV · {visible.length}
            </button>
          </div>
        </div>
        {visible.length > 0 && (
          <>
            <div className="archive-pages">
              <button
                type="button"
                className="secondary"
                disabled={current <= 1}
                onClick={() => setPage(String(current - 1))}
              >
                Назад
              </button>
              <span>
                {first + 1}–{Math.min(first + pageSize, visible.length)} из {visible.length}
              </span>
              <button
                type="button"
                className="secondary"
                disabled={current >= pages}
                onClick={() => setPage(String(current + 1))}
              >
                Далее
              </button>
            </div>
            <div className="table-scroll">
              <table className="report-table">
                <thead>
                  <tr>
                    <th>Карта</th>
                    <th>Победитель</th>
                    <th>Изменение A</th>
                    <th>PRE · A</th>
                    <th>POST 0,5 · A</th>
                  </tr>
                </thead>
                <tbody className="tracked-map-rows">
                  {visible.slice(first, first + pageSize).map((map) => {
                    const { picks } = resultsFor(map)
                    const a = picks[0]?.probability
                    const b = picks[2]?.probability
                    const key = keys.get(map.tournament ?? "")
                    const path =
                      mapPath(map) + (key ? `?tournament=${encodeURIComponent(key)}` : "")
                    return (
                      <tr key={path}>
                        <td>
                          <a
                            className="tracked-map-pair"
                            href={`#${path}`}
                            onClick={(e) => {
                              if (!e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey) {
                                e.preventDefault()
                                navigate(path)
                              }
                            }}
                          >
                            <TeamIdentity name={map.team_a} size="sm" />
                            <TeamIdentity name={map.team_b} size="sm" />
                          </a>
                          <small className="metric-note">
                            {map.tournament} · Карта {map.map_number ?? map.map_id}
                          </small>
                          <small className="metric-note">{time(mapDate(map))}</small>
                        </td>
                        <td data-mobile-label="Победитель">
                          {map.result_conflict
                            ? "Требует сверки"
                            : map.result
                              ? map.result.winner === "A"
                                ? map.team_a
                                : map.team_b
                              : "Ожидается результат"}
                          {map.result?.steam_match_id && !map.result_conflict && (
                            <small className="metric-note">Steam {map.result.steam_match_id}</small>
                          )}
                        </td>
                        <td data-mobile-label="Изменение A">
                          {a == null || b == null
                            ? "—"
                            : `${b > a ? "+" : ""}${((b - a) * 100).toFixed(2).replace(".", ",")} п.п.`}
                        </td>
                        {[0, 2].map((index) => {
                          const pick = picks[index]
                          return (
                            <td
                              key={index}
                              data-mobile-label={index === 0 ? "PRE · A" : "POST 0,5 · A"}
                            >
                              {percent(pick?.probability)}
                              <small
                                className={
                                  pick?.won == null ? "muted" : pick.won ? "hit-text" : "miss-text"
                                }
                              >
                                {pick?.team}
                                {pick?.won != null && (pick.won ? " · Зашло" : " · Не зашло")}
                              </small>
                            </td>
                          )
                        })}
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
        {!busy && !visible.length && !invalid && !error && (
          <Empty title="Карт по выбранным условиям нет">Измените команду или период.</Empty>
        )}
      </section>
    </>
  )
}
