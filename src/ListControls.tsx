export function SortMaps({ value, change }: { value: string; change: (value: string) => void }) {
  return (
    <select aria-label="Сортировка карт" value={value} onChange={(e) => change(e.target.value)}>
      <option value="new">Сначала новые</option>
      <option value="old">Сначала старые</option>
      <option value="long">Сначала длинные</option>
      <option value="short">Сначала короткие</option>
    </select>
  )
}
export function TeamFilter({
  teams,
  value,
  change,
}: {
  teams: string[]
  value: string
  change: (value: string) => void
}) {
  return (
    <select aria-label="Команда" value={value} onChange={(e) => change(e.target.value)}>
      <option value="">Все команды</option>
      {[...new Set([...teams, value].filter(Boolean))]
        .sort((a, b) => a.localeCompare(b))
        .map((name) => (
          <option key={name}>{name}</option>
        ))}
    </select>
  )
}
