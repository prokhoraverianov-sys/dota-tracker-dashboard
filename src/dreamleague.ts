import { tournamentPhase } from "./tournament-phase"

export const DREAMLEAGUE = {
  key: "dreamleague-season-30",
  name: "DreamLeague Season 30",
  source: "https://pro.eslgaming.com/dreamleague/",
  rosterSource:
    "https://www.cybersport.ru/tournaments/dota-2/dreamleague-season-30?bracket=10011697",
  scheduleEndsAt: Date.parse("2026-12-14T00:00:00Z"),
}

// Announced opening rosters in position order. Individual map cards use their own lineups.
export const dreamLeagueRosters = [
  ["1w Team", "Pure~", "bzm", "33", "Ari", "Whitemon"],
  ["Aurora Gaming", "Skiter", "Mikoto", "Ws", "Mira", "Kaori"],
  ["CyberHero", "WoE", "Ainkrad", "Bb3px", "Wein", "Htrd"],
  ["DO KONCA", "Kiritych", "kiyotaka", "MieRo", "Save-", "Kataomi"],
  ["Froglings", "Jikroy", "Stojkov", "SabeRLight-", "xsvampire", "GH"],
  ["GamerLegion", "Yuma", "RCY", "Fayde", "Bignum", "Speeed"],
  ["HULIGANI", "TA2000", "Mirage", "elmo^^", "queezy", "Rein"],
  ["Inner Circle", "yowaai", "Ethereal", "Norma", "Fernans", "Hyugadoto"],
  ["LEGION", "DarkLord^", "Copy", "Malik", "Zayac", "Xakoda"],
  ["LGD Gaming", "Wits", "SumaiL", "Davai", "Thiolicor", "Sneyking"],
  ["Natus Vincere", "gotthejuice", "Niku", "pma", "Daze", "Riddys"],
  ["OG", "Natsumi", "Topson", "SSS", "OneJey", "Skem"],
  ["PARIVISION", "Satanic", "No[o]ne", "Noticed", "9Class", "Dukalis"],
  ["PlayTime", "Parker", "SLATEM$", "Frank", "Asao", "MoOz"],
  ["RISE Esports", "Ghost", "MidOne", "woMy", "Tims", "xNova"],
  ["Team Liquid", "miCKe", "Malr1ne", "Wisper", "Boxi", "tOfu"],
  ["Team Lynx", "v1olent-", "mellojul", "VladikTheHtiviy", "QBFY", "kreker"],
  ["Team Nemesis", "JaCkky", "Ken", "Jabz", "Jhocam", "NARMAN"],
  ["Team Resilience", "poyoyo", "Echo", "niu", "TK", "zzq"],
  ["Team Spirit", "Yatoro", "Larl", "Batyuk", "not me", "rue"],
  ["Team Tidebound", "shiro", "NothingToSay", "Yang", "Pyw", "y`"],
  ["Team Yandex", "Watson", "Chira JUNIOR", "ATF", "Saksa", "Malady"],
  ["Xtreme Gaming", "Ame", "Xm", "zeal", "XinQ", "BoBoKa"],
  ["Yellow Submarine", "rincyq", "Rain", "Corrupted", "mrls", "aik"],
] as const

export function dreamLeaguePhase(id: string, start: string, bestOf: number, source = "") {
  const phase = tournamentPhase(id, source)
  if (phase.startsWith("Плей-офф")) return phase
  if (bestOf === 5) return "Плей-офф · Гранд-финал"
  const utc = Date.parse(start)
  if (utc >= Date.parse("2026-12-08T00:00:00Z")) return "Плей-офф"
  if (/тай-?брейк|переигров|tie.?break/i.test(source)) return "Швейцарский этап · Тай-брейк"
  // Swiss rounds follow the organizer's CET dates, even when a series starts after midnight in Bangkok.
  const firstDay = Date.parse("2026-12-01T23:00:00Z")
  const round = Math.floor((utc - firstDay) / 86_400_000) + 1
  return round >= 1 && round <= 6 ? `Швейцарский этап · Раунд ${round}` : "Швейцарский этап"
}
