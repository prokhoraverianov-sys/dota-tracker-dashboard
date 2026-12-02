const assert = require("node:assert/strict")
const Module = require("node:module")
const path = require("node:path")
const { buildSync } = require("esbuild")
const registry = require("../public/data/verified-results.json")
const archive = require("../public/data/completed-forecasts.json")
const prices = require("../src/polymarket-api-prices.json")
const phases = require("../src/tournament-phases.json")
const config = require("./tournaments.json")

const key = "blast-slam-ix"
const event = registry.tournaments[key]
assert.equal(event.name, "BLAST Slam IX")
assert.equal(config.find((stage) => stage.key === key).best_of_overrides["10100697"], 5)

// Reconciled with the organizer's results through Last Chance on 25 November.
const expected = Object.fromEntries([
  ["10100664", [9097783398, 9097870389]], ["10100665", [9097940178, 9098054405, 9098169261]],
  ["10100666", [9099625641, 9099798925]], ["10100667", [9099748911, 9099903959, 9100004430]],
  ["10100668", [9102538823, 9102638098]], ["10100669", [9097789980, 9097868416]],
  ["10100670", [9097973005, 9098067582]], ["10100671", [9099515151, 9099614690]],
  ["10100672", [9099951595, 9100047324, 9100301435]], ["10100673", [9102537211, 9102662210]],
  ["10100674", [9098185996, 9098298585]], ["10100675", [9098273104, 9098373280]],
  ["10100676", [9101190574, 9101312905, 9101479361]], ["10100677", [9101188899, 9101299342, 9101476409]],
  ["10100678", [9102753849, 9102844753]], ["10100679", [9099278768, 9099376074, 9099504624]],
  ["10100680", [9099277554, 9099401953]], ["10100681", [9101574910, 9101675886, 9101771071]],
  ["10100682", [9101577619, 9101661529]], ["10100683", [9102778505, 9102872629]],
  ["10100684", [9103792288, 9103887230, 9103988169]], ["10100685", [9103792148, 9103896435]],
  ["10100686", [9104081844, 9104185540, 9104260611]], ["10100687", [9104002501, 9104082306, 9104215841]],
])
const seen = new Set()
for (const [sid, source] of Object.entries(expected)) {
  const seriesId = `cs-10003480-${sid}`
  const series = event.series[seriesId]
  assert.ok(series.finished, seriesId)
  assert.deepEqual(series.maps.map((row) => Number(row.steam_match_id)), source, seriesId)
  for (const fact of series.maps) {
    const replay = archive[seriesId].find((card) => card.map_number === fact.map_number)
    assert.equal(replay.team_a, series.team_a)
    assert.equal(replay.team_b, series.team_b)
    assert.notEqual(replay.external_id, undefined)
    assert.ok(!seen.has(fact.steam_match_id))
    seen.add(fact.steam_match_id)
    const steam = `steam:${fact.steam_match_id}`
    assert.equal(replay.pre, null)
    assert.equal(replay.post, null)
    for (const stage of [replay.retrospective_pre, replay.retrospective_post]) {
      assert.equal(stage.external_game_id, steam)
      assert.ok(Date.parse(stage.created_at_utc) > Date.parse(fact.started_at_utc))
      assert.equal(stage.analysis.metadata.status, "prediction")
      assert.ok(stage.analysis.shadow_forecast.winner_probability_team_a > 0)
    }
    const post = replay.retrospective_post
    for (const [fields, n] of [[[post.heroes_a, post.heroes_b], 10], [[post.players_a, post.players_b], 10]]) {
      assert.equal(new Set(fields.flat()).size, n, steam)
      assert.ok(fields.every((items) => items.length === 5), steam)
    }
    const row = prices[`${seriesId}/${fact.map_number}`]
    if (row) {
      assert.deepEqual([row.steam, row.team_a, row.team_b], [fact.steam_match_id, series.team_a, series.team_b])
      for (const quote of row.quotes) {
        assert.ok(Number(quote.team_a) > 1 && Number(quote.team_b) > 1)
        if (quote.scope === "map" || quote.scope === "series_at_1_1") {
          assert.ok(Date.parse(quote.at) < Date.parse(fact.started_at_utc))
        }
        if (quote.scope.startsWith("series_at_1_1")) {
          assert.equal(fact.map_number, 3)
          assert.notEqual(series.maps[0].winner, series.maps[1].winner)
        }
      }
    }
  }
}
assert.equal(seen.size, 58)
const spirit = event.series["cs-10003480-10100672"].maps[2]
assert.equal(spirit.duration_seconds, 1614)
assert.equal(spirit.winner, "B")
console.log("BLAST Slam IX: 58 exact result and retrospective forecast bindings verified")

// Organizer map order and winners, cross-checked with OpenDota durations.
const playoff = {
  10100688: [[9106031971, "A", 2822], [9106095670, "A", 2734]],
  10100689: [[9106185090, "B", 3476], [9106299101, "B", 2526]],
  10100690: [[9107528607, "A", 1793], [9107641265, "A", 1932]],
  10100691: [[9107740595, "B", 2577], [9107847360, "A", 3508], [9107983470, "B", 2094]],
  10100692: [[9106419982, "A", 1946], [9106504478, "A", 2676]],
  10100693: [[9107297741, "B", 2873], [9107359353, "A", 3064], [9107450956, "B", 1408]],
  10100694: [[9109105100, "A", 2378], [9109229252, "A", 2160]],
  10100695: [[9108830554, "B", 3155], [9108943260, "B", 3276]],
  10100696: [[9110288553, "B", 2943], [9110425693, "A", 4745], [9110595705, "A", 1704]],
  10100697: [[9110755125, "A", 3294], [9110886933, "A", 2849], [9111004946, "B", 2106],
    [9111100243, "B", 4995], [9111239590, "A", 2742]],
}
for (const [sid, source] of Object.entries(playoff)) {
  const seriesId = `cs-10003480-${sid}`
  const series = event.series[seriesId]
  assert.ok(series.finished, seriesId)
  assert.equal(series.phase, phases[seriesId], seriesId)
  assert.deepEqual(series.maps.map((row) => row.map_number), source.map((_, i) => i + 1), seriesId)
  assert.deepEqual(series.maps.map((row) => [Number(row.steam_match_id), row.winner, row.duration_seconds]), source, seriesId)
  for (const row of series.maps) {
    assert.ok(!seen.has(row.steam_match_id), row.steam_match_id)
    seen.add(row.steam_match_id)
  }
}
assert.equal(Object.keys(event.series).length, 34)
assert.equal(seen.size, 84)
assert.equal(event.series["cs-10003480-10100697"].best_of, 5)
console.log("BLAST Slam IX: all 84 maps in 34 series, including 26 exact playoff results verified")

function compile(entryPoint) {
  const compiled = new Module(__filename, module)
  compiled.paths = module.paths
  compiled._compile(buildSync({
    absWorkingDir: path.resolve(__dirname, ".."),
    entryPoints: [entryPoint],
    bundle: true, write: false, platform: "node", format: "cjs", packages: "external",
    define: { "import.meta.env.BASE_URL": '"/"' },
  }).outputFiles[0].text, __filename)
  return compiled.exports
}

const { blastPlayoffBracket } = compile("src/playoff-bracket.ts")
const slot = (number) => `cs-10003480-${number}`
const lookup = (bracket, number) => bracket.find((item) => item.id === slot(number))
const startingBracket = blastPlayoffBracket([])
assert.equal(startingBracket.length, 10)
assert.deepEqual(lookup(startingBracket, 10100692).teams.map((team) => team.name), ["Team Yandex", null])
assert.equal(lookup(startingBracket, 10100691).teams[0].source, "Проигравший · Полуфинал верхней сетки 2")
assert.equal(lookup(startingBracket, 10100691).title, "Четвертьфинал нижней сетки 1")
assert.equal(lookup(startingBracket, 10100690).title, "Четвертьфинал нижней сетки 2")
assert.equal(lookup(startingBracket, 10100697).bestOf, 5)

function fixture(number, team_a, team_b, winners) {
  const series_id = slot(number)
  return {
    series_id, team_a, team_b, best_of: 3, starts_at_utc: "2026-11-26T10:00:00Z",
    maps: winners.map((winner, position) => ({
      series_id, map_id: null, map_number: position + 1,
      team_a: position === 0 ? team_b : team_a,
      team_b: position === 0 ? team_a : team_b,
      play_status: winner === null ? "unplayed" : null,
      result: winner === null ? null : {winner: (winner === team_a) === (position !== 0) ? "A" : "B"},
    })),
  }
}

const partial = fixture(10100688, "GamerLegion", "Aurora Gaming", ["Aurora Gaming"])
const unfinished = blastPlayoffBracket([partial])
assert.equal(lookup(unfinished, 10100688).status, "playing")
assert.equal(lookup(unfinished, 10100692).teams[1].name, null)

const played = blastPlayoffBracket([
  fixture(10100688, "GamerLegion", "Aurora Gaming", ["Aurora Gaming", "Aurora Gaming", null]),
  fixture(10100693, "PARIVISION", "Team Liquid", ["PARIVISION", "PARIVISION", null]),
  fixture(10100697, "PARIVISION", "Aurora Gaming", ["Aurora Gaming", "Aurora Gaming", "PARIVISION"]),
])
assert.deepEqual(lookup(played, 10100688).teams.map(({ score, winner }) => [score, winner]), [[0, false], [2, true]])
assert.deepEqual(lookup(played, 10100688).maps.map(({ number }) => number), [1, 2])
assert.deepEqual(lookup(played, 10100692).teams.map((team) => team.name), ["Team Yandex", "Aurora Gaming"])
assert.deepEqual(lookup(played, 10100691).teams.map((team) => team.name), ["Team Liquid", "GamerLegion"])
assert.equal(lookup(played, 10100697).status, "playing", "a 2:1 BO5 is still in progress")
console.log("BLAST playoff bracket: all slots, verified advances, cross-seeding and BO5 checked")

const { verifiedView } = compile("src/verified-results.ts")
const lowerSemi = slot(10100694)
const lowerSemiResult = event.series[lowerSemi]
const [gameOne, gameTwo] = lowerSemiResult.maps
const post = archive["e3-p-r05-m001"].find((card) => card.map_number === 4).post
const wrongMapTwo = {
  map_id: 298,
  map_number: 2,
  series_id: lowerSemi,
  revision: 2,
  label: "BLAST Slam IX · Карта 2",
  tournament: event.name,
  team_a: lowerSemiResult.team_a,
  team_b: lowerSemiResult.team_b,
  rosters: { team_a: [], team_b: [] },
  pre: null,
  post: { ...post, map_id: 298, draft_external_game_id: `steam:${gameOne.steam_match_id}` },
  result: {
    winner: gameOne.winner,
    duration_seconds: gameOne.duration_seconds,
    steam_match_id: gameOne.steam_match_id,
    settled_at_utc: gameOne.started_at_utc,
  },
}
verifiedView(`/series/${lowerSemi}/maps/2`, wrongMapTwo, Promise.resolve([registry, {}]))
  .then((projected) => {
    assert.equal(projected.result.steam_match_id, "9109229252")
    assert.equal(projected.result.duration_seconds, gameTwo.duration_seconds)
    assert.equal(projected.post, null, "map 2 must not borrow map 1's draft forecast")
    assert.equal(projected.result_conflict, undefined)
    console.log("BLAST 1win–PARIVISION map 2 displays its own result without map 1's POST")
  })
  .catch((error) => {
    console.error(error)
    process.exitCode = 1
  })
