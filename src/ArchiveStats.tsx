import { archiveMatch, tournamentArchive } from "./archive"
import { time } from "./domain"
import { type CompletedMatch, type Provenance, sheetUrl } from "./reporting"
import { MetricHelp } from "./StatsHelp"

export function ArchiveStats({
  items,
  provenance,
}: {
  readonly items: readonly CompletedMatch[]
  readonly provenance: Provenance
}) {
  const matched = items.flatMap((item) => {
    const row = archiveMatch(item, provenance)
    return row ? [row] : []
  })
  if (!matched.length) return null
  const winners = matched.filter((row) => row.priceA != null && row.priceB != null).length
  const twoSided = matched.filter(
    (row) => row.line != null && row.under != null && row.over != null,
  ).length
  const oneSided = matched.filter(
    (row) => row.line != null && (row.under == null) !== (row.over == null),
  ).length
  return (
    <>
      <section className="panel section-card archive-coverage">
        <h2>Покрытие архивных коэффициентов</h2>
        <p className="muted">
          {matched.length} из {items.length} карт выбранной выборки сопоставлены с архивом от{" "}
          {time(tournamentArchive.asOf)} (Бангкок).
        </p>
        <dl className="report-kpis">
          <div>
            <dt>
              <MetricHelp label="Цены на обе команды">
                Карты с сохранёнными коэффициентами на победу каждой команды из числа карт,
                сопоставленных с архивом.
              </MetricHelp>
            </dt>
            <dd>
              {winners} / {matched.length}
            </dd>
          </div>
          <div>
            <dt>
              <MetricHelp label="Тотал · обе стороны">
                Карты, для которых сохранены порог длительности и оба коэффициента — на «больше» и
                на «меньше».
              </MetricHelp>
            </dt>
            <dd>{twoSided}</dd>
          </div>
          <div>
            <dt>
              <MetricHelp label="Тотал · одна сторона">
                Карты с сохранённым порогом длительности и ровно одним коэффициентом на «больше» или
                «меньше».
              </MetricHelp>
            </dt>
            <dd>{oneSided}</dd>
          </div>
          <div>
            <dt>
              <MetricHelp label="Без цены на тотал">
                Карты, где архив не сохранил пригодную пару из порога и хотя бы одного коэффициента
                на длительность.
              </MetricHelp>
            </dt>
            <dd>{matched.length - twoSided - oneSided}</dd>
          </div>
        </dl>
        <p className="muted">
          В истории карты доступны источник каждого рынка, время наблюдения и фаза, если они
          подтверждены.
        </p>
      </section>
      {matched.length === tournamentArchive.mapCount && items.length === matched.length && (
        <section className="panel section-card">
          <h2>Сравнение сценариев PARI Universe</h2>
          <p className="muted">
            Пять сценариев со стартом $100 и фиксированными $20 на карту. В сводке котировки PRE
            фиксируются до первого пика или бана, а котировки POST — после полного драфта.
          </p>
          <a href={`${sheetUrl}#gid=1204429685`} target="_blank" rel="noreferrer">
            Открыть сводку турнира ↗
          </a>
        </section>
      )}
    </>
  )
}
