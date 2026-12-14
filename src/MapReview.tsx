import type { Draft, MapDTO } from "./contracts"
import { percent, time } from "./domain"
import { observedPostDraftQuotes } from "./report-price"
import { minutes } from "./reporting"
import { labels, resultsFor } from "./results"
import { HeroPortrait, TeamIdentity } from "./VisualIdentity"
import "./map-review.css"

export function MapReview({ map, phase, draft }: { map: MapDTO; phase: string; draft: Draft }) {
  const { result } = map
  const played = result && !map.result_conflict
  const winner = played ? (result.winner === "A" ? map.team_a : map.team_b) : null
  const data = resultsFor(map)
  const quote =
    !result &&
    map.post?.post_draft_quote_status === "captured" &&
    observedPostDraftQuotes(map.post, map)[0]
  const unplayed = map.play_status === "unplayed"
  const format = (p: number) => percent(p).replace(".", ",")
  return (
    <>
      <header className="game-header">
        <div className="game-meta">
          <span>{[map.tournament, phase].filter(Boolean).join(" · ")}</span>
          <b className="map-number">Карта {map.map_number ?? map.map_id}</b>
          {result?.started_at_utc && <span>{time(result.started_at_utc)} UTC+7</span>}
        </div>
        <h1>
          <TeamIdentity name={map.team_a} size="lg" />
          <span className="versus">vs</span>
          <TeamIdentity name={map.team_b} size="lg" />
        </h1>
        {winner && result ? (
          <div className="game-result">
            <span>
              Победа · <strong>{winner}</strong>
            </span>
            {minutes(result.duration_seconds)}
            {result.steam_match_id && /^\d+$/.test(result.steam_match_id) && (
              <a
                href={`https://www.opendota.com/matches/${result.steam_match_id}`}
                target="_blank"
                rel="noreferrer"
              >
                Steam {result.steam_match_id} ↗
              </a>
            )}
          </div>
        ) : (
          !unplayed && (
            <p aria-live="polite">
              {map.result_conflict
                ? "Источники расходятся"
                : map.post
                  ? "Драфт получен · ожидаем результат"
                  : map.pre
                    ? "PRE готов · ожидаем драфт"
                    : "Ожидаем данные карты"}
            </p>
          )
        )}
      </header>
      {!unplayed && (
        <>
          <div className="game-analysis">
            <section className="game-forecasts">
              <h2>Прогнозы {data.fromBook && <small>По турнирной таблице</small>}</h2>
              <table aria-label="Прогнозы по сценариям">
                <thead>
                  <tr>
                    <th>Сценарий</th>
                    <th>Выбор</th>
                    <th>Шанс</th>
                    <th>{played ? "Итог" : "Статус"}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.picks.map((v, i) => {
                    const p = v.probability
                    const side = p == null || p === 0.5 ? null : p > 0.5 ? map.team_a : map.team_b
                    const pick = v.team ?? (!result ? side : null)
                    return (
                      <tr key={labels[i]}>
                        <th scope="row">{labels[i]}</th>
                        <td>{pick ?? "—"}</td>
                        <td>{p != null && pick ? format(pick === map.team_a ? p : 1 - p) : "—"}</td>
                        <td className={v.won == null ? "" : v.won ? "hit-text" : "miss-text"}>
                          {v.won == null
                            ? result
                              ? "Нет оценки"
                              : pick
                                ? "Готов"
                                : "Ожидание"
                            : v.won
                              ? "Зашло"
                              : "Не зашло"}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
              {played && (
                <p className="game-timing">
                  PRE · {data.picks[0]?.note || "Своевременный оригинал"}
                  <br />
                  {data.picks[1]?.note !== data.picks[2]?.note ? (
                    <>
                      POST 0,25 · {data.picks[1]?.note}
                      <br />
                      POST 0,5–1,25 · {data.picks[2]?.note}
                    </>
                  ) : (
                    <>POST · {data.picks[1]?.note || "Своевременный оригинал"}</>
                  )}
                </p>
              )}
              {!result && (
                <p className="game-timing" aria-live="polite">
                  {quote ? (
                    <span>
                      POST · {quote.winner.team_a} / {quote.winner.team_b} ·{" "}
                      <time dateTime={quote.observed_at_utc}>
                        {time(quote.observed_at_utc)} UTC+7
                      </time>
                    </span>
                  ) : map.post?.post_draft_quote_status === "waiting_for_line" ? (
                    "Ждём открытия линии POST"
                  ) : (
                    "Обновляется автоматически"
                  )}
                </p>
              )}
            </section>
            <section className="game-rosters">
              <h2>Драфт</h2>
              <div>
                {(["team_a", "team_b"] as const).map((side) => (
                  <div key={side}>
                    <h3>{map[side]}</h3>
                    {draft[side].players.map((player, i) => {
                      const hero = draft[side].heroes[i] ?? ""
                      return (
                        <div key={`${side}-${i + 1}`} className="game-player">
                          {hero ? (
                            <HeroPortrait name={hero} size="md" />
                          ) : (
                            <span className="empty-portrait">{i + 1}</span>
                          )}
                          <div>
                            <strong>{player || `Позиция ${i + 1}`}</strong>
                            <small>{hero || "—"}</small>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                ))}
              </div>
            </section>
          </div>
        </>
      )}
    </>
  )
}
