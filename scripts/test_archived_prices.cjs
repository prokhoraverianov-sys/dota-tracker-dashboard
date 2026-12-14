const assert = require("node:assert/strict")
const Module = require("node:module")
const path = require("node:path")
const { buildSync } = require("esbuild")
const React = require("react")
const { renderToStaticMarkup } = require("react-dom/server")

const root = path.resolve(__dirname, "..")
const output = buildSync({
  absWorkingDir: root,
  entryPoints: ["src/ArchivedPrices.tsx"],
  bundle: true,
  write: false,
  jsx: "automatic",
  platform: "node",
  format: "cjs",
  packages: "external",
}).outputFiles[0]
const component = new Module(__filename, module)
component.filename = __filename
component.paths = module.paths
component._compile(output.text, __filename)
const data = require("../public/data/verified-results.json")
const recovered = require("../src/polymarket-api-prices.json")
const seriesById = Object.assign({}, ...Object.values(data.tournaments).map((event) => event.series))
for (const [key, entry] of Object.entries(recovered)) {
  const [seriesId, number] = key.split("/")
  const series = seriesById[seriesId]
  const fact = series?.maps.find((map) => map.map_number === Number(number))
  assert(fact?.steam_match_id && fact.started_at_utc, key)
  assert.deepEqual([entry.steam, entry.team_a, entry.team_b],
                   [fact.steam_match_id, series.team_a, series.team_b], key)
  for (const quote of entry.quotes) {
    const address = new URL(quote.url)
    const market = address.searchParams.get("marketSlug")
    assert.equal(address.hostname, "polymarket.com", key)
    assert.equal(quote.source, "polymarket", key)
    const quotedAt = Date.parse(quote.at)
    const start = Date.parse(fact.started_at_utc)
    const late = quote.scope === "series_at_1_1_late" || quote.scope === "during"
    if (late) {
      assert(seriesId.startsWith("cs-10003480-"), key)
      assert(quotedAt >= start && quotedAt < start + fact.duration_seconds * 1000, key)
    } else {
      assert(quotedAt < start, key)
    }
    assert([quote.team_a, quote.team_b].every((value) => Number.isFinite(+value) && +value > 1), key)
    if (quote.scope === "series_at_1_1" || quote.scope === "series_at_1_1_late") {
      assert.equal(number, "3", key)
      assert.equal(series.best_of, 3, key)
      assert.notEqual(series.maps[0].winner, series.maps[1].winner, key)
      assert.equal(market, address.pathname.split("/").at(-1), key)
    } else {
      assert(["map", "during"].includes(quote.scope), key)
      assert(market?.endsWith(`-game${number}`), key)
    }
  }
}
assert(Object.keys(recovered).length >= 69, "Polymarket API coverage regressed")
let compared = 0
for (const event of Object.values(data.tournaments)) {
  for (const [series_id, series] of Object.entries(event.series)) {
    for (const row of series.maps) {
      const render = (a, b) =>
        renderToStaticMarkup(React.createElement(component.exports.ArchivedPrices, { map: {
          series_id, map_number: row.map_number, team_a: a, team_b: b, result: row,
        } }))
      const forward = render(series.team_a, series.team_b)
      const reverse = render(series.team_b, series.team_a)
      const prices = (html) => Array.from(html.matchAll(/<td class="numeric">([^<]*)<\/td>/g), m => m[1])
      const original = prices(forward)
      // Newly registered events can legitimately have no published archive yet.
      if (!original.length) continue
      const expected = []
      for (let index = 0; index < original.length; index += 2) {
        expected.push(original[index + 1], original[index])
      }
      assert.deepEqual(prices(reverse), expected, row.steam_match_id)
      assert.equal(forward.split('aria-label="Архив тоталов длительности"')[1],
                   reverse.split('aria-label="Архив тоталов длительности"')[1], row.steam_match_id)
      assert.equal(prices(render(series.team_a, "unrelated team")).length, 0)
      compared++
    }
  }
}
assert.ok(compared >= 205, `only ${compared} of the initially published 205 maps have archive quotes`)
console.log(`Verified ordered and reversed winner prices on ${compared} maps`)

// Independent totals from the tournament workbooks, frozen on 2026-12-14.
// Each entry is [wins, losses, bets, profit in cents], PRE then four POST weights.
const expectedBooks = {"p26-":[[59,25,84,21834],[59,25,84,19912],[59,25,84,19912],[60,24,84,24213],[60,24,84,24500]],
  "e3-":[[42,24,66,3799],[45,21,66,6114],[45,21,66,6114],[43,23,66,-1160],[43,23,66,-1160]],
  "e3pi-":[[23,32,55,-9884],[27,28,55,13032],[27,28,55,13032],[28,27,55,16954],[28,27,55,16954]],
  "cs-10003480-":[[53,31,84,9281],[52,32,84,3193],[52,32,84,3193],[51,33,84,-2441],[49,35,84,-9493]],
  "cs-10003743-":[[120,84,174,-25929],[119,85,161,-24148],[118,86,161,-29411],[115,89,161,-36575],[114,90,161,-36575]]}
const analysis = new Module(__filename, module)
analysis.filename = __filename
analysis.paths = module.paths
analysis._compile(buildSync({
  absWorkingDir: root, entryPoints: ["src/results.ts"], bundle: true, write: false,
  platform: "node", format: "cjs", packages: "external",
}).outputFiles[0].text, __filename)
const { matchRecord, resultsFor, summarize } = analysis.exports
const records = Object.entries(require("../src/tournament-ledger.json"))
assert.equal(records.length, 493)
for (const [prefix, totals] of Object.entries(expectedBooks)) {
  const rows = records.filter(([, rec]) => rec.series.startsWith(prefix)).map(([id, rec]) => {
    const map = { team_a: rec.a, team_b: rec.b, map_number:rec.number,series_id:rec.series,
      result:{steam_match_id:id, winner:rec.winner} }
    const forward = resultsFor(map)
    assert(forward.fromBook, id)
    const swapped = {...map,team_a:rec.b,team_b:rec.a}
    assert.equal(matchRecord(swapped),null,id+" reversed names without winner")
    assert.equal(matchRecord({...map,map_number:rec.number+1}),null,id)
    assert.equal(matchRecord({...map,result_conflict:"conflict"}),null,id)
    assert.equal(matchRecord({...map,play_status:"unplayed"}),null,id)
    const reverse = resultsFor({...swapped,result:{...map.result,winner:rec.winner==="A"?"B":"A"}})
    assert(reverse.fromBook,id)
    const outcomes = row => row.picks.map(p=>[p.team,p.price,p.won,p.profit])
    assert.deepEqual(outcomes(reverse),outcomes(forward),id)
    if (rec.archive) assert(!forward.paired&&!forward.pre&&!forward.post,id)
    return forward
  })
  for (let i=0;i<5;i++) {
    const v = summarize(rows,i)
    assert.deepEqual([v.wins,v.losses,v.bets,v.profit],totals[i],prefix+" scenario "+i)
    assert.equal(v.bank,10000+totals[i][3])
  }
}
console.log("493 maps, 2465 scenario results and 25 workbook totals verified in both team orders")
