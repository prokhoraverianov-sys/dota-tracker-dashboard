// Presentation-only team assets. Sources: public/team-logos/sources.json.
// Previous team names are not automatically treated as current identity aliases.
import { DREAMLEAGUE } from "./dreamleague"

type TeamAsset = {
  readonly key: string
  readonly aliases: readonly string[]
  readonly file?: string
  readonly explicitKeyOnly?: boolean
}

const teams: readonly TeamAsset[] = [
  { key: "1win", aliases: ["1win", "1w Team", "1win Team"], file: "1win.png" },
  { key: "aurora", aliases: ["Aurora Gaming", "Aurora"], file: "aurora.png" },
  { key: "gamerlegion", aliases: ["GamerLegion", "Gamer Legion"], file: "gamerlegion.png" },
  { key: "lgd", aliases: ["LGD Gaming", "LGD"], file: "lgd.png" },
  { key: "parivision", aliases: ["PARIVISION"], file: "parivision.png" },
  { key: "team-liquid", aliases: ["Team Liquid", "Liquid"], file: "team-liquid.png" },
  { key: "team-spirit", aliases: ["Team Spirit", "Spirit"], file: "team-spirit.png" },
  { key: "betboom", aliases: ["BetBoom Team", "BetBoom"], file: "betboom.png" },
  { key: "og", aliases: ["OG"], file: "og.png" },
  { key: "team-yandex", aliases: ["Team Yandex", "Yandex"], file: "team-yandex.png" },
  { key: "power-rangers", aliases: ["Power Rangers"], file: "power-rangers.png" },
  { key: "cyxariki", aliases: ["Ka4kanarskie cyxariki", "cyxariki"], file: "cyxariki.png" },
  { key: "xipto", aliases: ["Xipto Esports", "Xipto"], file: "xipto.png" },
  { key: "yellow-submarine", aliases: ["Yellow Submarine"], file: "yellow-submarine.png" },
  // A historical LEGION roster became Froglings. Only its explicit current key
  // can select the current LEGION logo; a bare historical name stays neutral.
  { key: "legion", aliases: [], file: "legion.png", explicitKeyOnly: true },
  { key: "playtime", aliases: ["PlayTime"], file: "playtime.png" },
  { key: "cyberhero", aliases: ["CyberHero"], file: "cyberhero.png" },
  { key: "huligani", aliases: ["HULIGANI"], file: "huligani.png" },
  { key: "froglings", aliases: ["Froglings"] },
  { key: "angry-birds", aliases: ["Angry Birds"] },
  { key: "astra-invicta", aliases: ["Astra Invicta"] },
  { key: "do-konca", aliases: ["DO KONCA"] },
]

// These marks follow the organizer's current entrant list for this event.
const dreamLeagueTeams = {
  "1win": ["1w Team", "1win Team", "1w"],
  aurora: ["Aurora Gaming"],
  cyberhero: [],
  "do-konca": [],
  froglings: [],
  gamerlegion: [],
  huligani: [],
  "inner-circle": ["IC x Insanity", "Inner Circle x Insanity", "IC x Insanity · Inner Circle"],
  legion: [],
  lgd: ["LGD Gaming"],
  "natus-vincere": ["NAVI", "Na’Vi"],
  og: [],
  parivision: [],
  playtime: [],
  rise: ["RISE Esports"],
  "team-liquid": ["Liquid"],
  "team-lynx": ["Lynx"],
  "team-nemesis": ["Nemesis"],
  "team-resilience": ["Resilience"],
  "team-spirit": ["Spirit"],
  "team-tidebound": ["Tidebound"],
  "team-yandex": ["Yandex"],
  "xtreme-gaming": ["Xtreme"],
  "yellow-submarine": ["YeS"],
}

function normalize(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, "")
}

const byKey = new Map(teams.map((team) => [normalize(team.key), team]))
const byName = new Map(
  teams.flatMap((team) =>
    team.explicitKeyOnly ? [] : team.aliases.map((name) => [normalize(name), team] as const),
  ),
)
const dreamLeagueByName = new Map(
  Object.entries(dreamLeagueTeams).flatMap(([key, aliases]) =>
    [key, ...aliases].map((alias) => [normalize(alias), `${DREAMLEAGUE.key}/${key}.png`] as const),
  ),
)

export function teamLogo(name: string, teamKey?: string, tournament?: string): string | undefined {
  const scoped = tournament === DREAMLEAGUE.key ? dreamLeagueByName.get(normalize(name)) : undefined
  const team = (teamKey ? byKey.get(normalize(teamKey)) : undefined) ?? byName.get(normalize(name))
  const file = scoped ?? team?.file
  if (!file) return undefined
  const base = import.meta.env?.BASE_URL ?? "/dota-tracker-dashboard/"
  return `${base}team-logos/${file}`
}

export function teamInitials(name: string): string {
  const words = name
    .trim()
    .split(/[\s_.-]+/)
    .filter(Boolean)
  if (!words.length) return "?"
  const first = words[0] ?? ""
  const second = words[1]
  return (second ? first.slice(0, 1) + second.slice(0, 1) : first.slice(0, 2)).toUpperCase()
}
