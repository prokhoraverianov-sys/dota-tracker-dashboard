const assert = require("node:assert/strict")
const { chromium } = require("playwright")

async function dreamLeagueLogos(teams) {
  const rendered = await teams.evaluateAll(elements => Promise.all(elements.map(async team => {
    const name = team.querySelector(".team-identity-name")?.textContent?.trim()
    const image = team.querySelector(".team-mark > img")
    if (!image) throw new Error(`Missing logo for ${name}`)
    image.loading = "eager"
    await image.decode()
    return [name, new URL(image.src).pathname]
  })))
  for (const [name, path] of rendered) {
    assert.match(path, /\/team-logos\/dreamleague-season-30\/[a-z0-9-]+\.png$/, name)
  }
  return new Map(rendered)
}

async function main() {
  if (!process.env.SITE_URL) throw new Error("Set SITE_URL to the published dashboard URL")
  const home = new URL(process.env.SITE_URL)
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_BIN || "/usr/bin/google-chrome",
    headless: true,
  })
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
    page.setDefaultTimeout(60_000)
    const errors = []
    page.on("pageerror", (error) => errors.push(error.message))

    home.hash = "/maps/116?tournament=1win-essence-3"
    await page.goto(home.href, { waitUntil: "domcontentloaded" })
    await page.locator(".game-details > summary").click()
    const result = page.getByRole("region", { name: "Результат и прогнозы" })
    await result.getByText("PARIVISION · 34:10", { exact: true }).waitFor()
    const steam = result.getByRole("link", { name: /Steam Match ID 9095836436/ })
    assert.equal(await steam.getAttribute("href"), "https://www.opendota.com/matches/9095836436")
    for (const stage of ["PRE", "POST"]) {
      const block = result.locator(":scope > div").filter({
        has: page.getByRole("heading", { name: stage, exact: true }),
      })
      await block.getByText("Зашло", { exact: true }).waitFor()
      await block.getByText("Выбор модели · PARIVISION", { exact: true }).waitFor()
    }
    const odds = page.getByRole("table", { name: "Архив котировок", exact: true })
      .getByRole("row")
      .filter({ has: page.getByRole("link", { name: "Polymarket", exact: true }) })
      .filter({ hasText: "справочная цена до старта" })
    await odds.waitFor()
    const prices = await odds.getByRole("cell").allTextContents()
    assert.deepEqual(prices.map((value) => Number(value.replace(",", "."))), [2.41, 1.709])
    const heading = page.getByRole("heading", { level: 1 }).first()
    const fits = await heading.evaluate((element) => {
      const range = document.createRange()
      range.selectNodeContents(element)
      return [...range.getClientRects()].every((rect) =>
        rect.left >= -1 && rect.right <= document.documentElement.clientWidth + 1)
    })
    assert(fits, "Grand final team heading extends past the mobile viewport")

    home.hash = "/stats?tournament=1win-essence-3"
    await page.goto(home.href, { waitUntil: "domcontentloaded" })
    await page.locator(".bank-summary").getByText(/Карт 66 · Старт/).waitFor()
    await page.getByRole("button",{name:"Ещё разделы и таблицы"}).click()
    const summary = page.getByRole("table", { name: "Результаты прогнозов на сыгранных картах" })
    const workbookNav = page.getByRole("navigation", { name: "Турнирные таблицы" })
    for (const [name, target] of [
      ["BLAST Slam IX", "1I-3A7ba_GCofTMm1rZTjP24k_5GlHt-xCaX6RxSisc0/edit#gid=1204429685"],
      ["1win Essence III", "1IIQflogtraP8L-Jl8ZL8Q_ltMJm4TgWzM5XTHxqNAz8/edit#gid=1204429685"],
      ["1win Essence III · Play-In", "1IIQflogtraP8L-Jl8ZL8Q_ltMJm4TgWzM5XTHxqNAz8/edit#gid=2026112602"],
      ["PARI Universe", "1MB3IqnQjt7GzjwRHnKq_kaAGbBpU6kNTPU_0veq8UG8/edit#gid=1204429685"],
      ["DreamLeague Season 30", "1meenYKzCtREZED1X6RPIns48oNSYvphFA2dNQWLODWk/edit#gid=8210"],
    ]) {
      const link = workbookNav.getByRole("link", { name, exact: true })
      assert.equal(await link.getAttribute("href"), `https://docs.google.com/spreadsheets/d/${target}`)
      assert.equal(await link.getAttribute("target"), "_blank")
    }
    await page.keyboard.press("Escape")
    const bankHelp = summary.locator(".metric-help").filter({ hasText: "Банк" })
    const bankNote = bankHelp.getByText(/Условный остаток от \$100/)
    assert.equal(await bankNote.isVisible(), false)
    await bankHelp.getByRole("button").press("Enter")
    await bankNote.waitFor()
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1))
    await bankHelp.getByRole("button").press("Escape")
    await bankNote.waitFor({ state: "hidden" })
    await page.locator(".calculation-notes summary").click()
    const accuracyHelp = page.locator(".calculation-notes .metric-help").filter({ hasText: "Оригиналы" })
    await accuracyHelp.getByRole("button").click()
    await accuracyHelp.getByText(/записанных в подтверждённом окне/).waitFor()
    await page.keyboard.press("Escape")
    for (const [label, wins, losses] of [
      ["PRE", 42, 24], ["POST · 0,25", 45, 21], ["POST · 0,5", 45, 21],
      ["POST · 1,0", 43, 23], ["POST · 1,25", 43, 23]
    ]) {
      const row = summary.getByRole("row").filter({has: page.getByRole("rowheader", {name: label, exact: true})})
      const cells = await row.locator("td").allTextContents()
      assert.deepEqual(cells.slice(0,2), [String(wins),String(losses)])
      assert.equal(cells[3], "66")
      assert.equal(cells[6],label==="PRE"?"$137,99":label.startsWith("POST · 0")?"$161,14":"$88,40")
    }
    const maps = page.locator(".result-rows tr")
    assert.equal(await maps.count(), 66)
    assert.equal(await maps.locator('svg[aria-label="Зашло"],svg[aria-label="Не зашло"]').count(),132)
    assert.equal(await maps.getByText(/Групповой этап · Группа/).count(), 30)
    assert.equal(await maps.getByText(/^Плей-офф ·/).count(), 36)
    assert.equal(await maps.getByText("Плей-офф · Гранд-финал", { exact: true }).count(), 4)
    assert.equal(await maps.getByText("Архив",{exact:true}).count(),14)
    assert.equal(await maps.locator('td[data-label="Коэф."]').filter({hasText:/\d,\d{2}/}).count(),66)
    await summary.getByRole("button",{name:"PRE",exact:true}).click()
    assert.equal(await maps.locator('td[data-label="Коэф."]').filter({hasText:/\d,\d{2}/}).count(),66)
    await page.getByLabel("Выборка для сравнения").selectOption("common")
    assert.equal(await maps.count(),52)
    await page.getByLabel("Выборка для сравнения").selectOption("all")

    home.hash = "/schedule?tournament=1win-essence-3&view=groups"
    await page.goto(home.href)
    await page.getByRole("region", { name: "Группа D", exact: true }).waitFor()
    assert.equal(await page.locator(".schedule-groups .playin-group").count(), 4)
    const group = page.getByRole("region", { name: "Группа B", exact: true })
    await group.getByRole("button", { name: "GamerLegion", exact: true }).click()
    assert.equal(await page.locator(".tracker-series").count(), 2)
    const aurora = page.locator(".tracker-series").filter({ hasText: "Aurora Gaming" })
    assert.deepEqual(await aurora.locator(".tracker-series-side > strong").allTextContents(), ["1", "2"])
    await aurora.locator("summary").click()
    await aurora.getByRole("link", { name: /Карта 2/ }).click()
    await page.getByRole("heading", { level: 1 }).getByText("Aurora Gaming").waitFor()

    home.hash = "/schedule?tournament=pari-universe&view=markets"
    await page.goto(home.href)
    await page.getByRole("heading", { name: "Котировки до старта карты" }).waitFor()
    await page.getByRole("searchbox", { name: "Поиск котировок" }).fill("9056215433")
    const recovered = page.locator(".tournament-price-rows > tr")
    assert.equal(await recovered.count(), 1)
    await recovered.getByRole("link", { name: "Polymarket ↗" }).waitFor()
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1))

    home.hash = "/schedule?tournament=1win-essence-3-play-in&view=markets"
    await page.goto(home.href)
    await page.getByText("55 из 55 карт с ценой · Polymarket 55 из 55", { exact: true }).waitFor()
    await page.getByRole("button", { name: "Группы", exact: true }).click()
    await page.getByRole("heading", { name: "Группа A", exact: true }).waitFor()
    await page.reload()
    await page.getByRole("heading", { name: "Группа B", exact: true }).waitFor()
    assert.equal(await page.locator(".playin-group tbody tr").count(), 10)

    await page.getByRole("button", { name: "PARI Universe", exact: true }).click()
    await page.locator(".schedule-groups").getByRole("region", { name: "Группа B", exact: true }).waitFor()
    assert.equal(await page.locator(".schedule-groups .playin-group").count(), 2)
    assert.equal(await page.locator(".schedule-groups tbody tr").count(), 10)

    const fresh = await browser.newPage()
    await fresh.route("**/data/verified-results.json", async (route) => {
      const original = await route.fetch()
      const data = await original.json()
      data.tournaments["new-tournament-group-test"] = {
        name: "Тестовый турнир",
        series: {
          "cs-1234-5678": {
            group: { id: "9501", name: "Группа Z" },
            phase: "Групповой этап · Группа Z",
            team_a: "Test Team Alpha",
            team_b: "Test Team Beta",
            starts_at_utc: "2099-01-01T12:00:00Z",
            best_of: 3,
            finished: false,
            maps: [],
          },
        },
      }
      await route.fulfill({ response: original, json: data })
    })
    home.hash = "/schedule?tournament=new-tournament-group-test"
    await fresh.goto(home.href)
    const futureGroup = fresh.getByRole("region", { name: "Группа Z", exact: true })
    await futureGroup.getByRole("button", { name: "Test Team Alpha", exact: true }).waitFor()
    await futureGroup.getByRole("button", { name: "Test Team Beta", exact: true }).waitFor()
    assert.equal(await futureGroup.getByText("сыграно 0", { exact: true }).count(), 2)
    await fresh.close()

    home.hash = "/series/cs-10003480-10100672/maps/3?tournament=blast-slam-ix"
    await page.goto(home.href)
    await page.locator(".game-details > summary").click()
    const blastResult = page.getByRole("region", { name: "Результат и прогнозы" })
    await blastResult.getByText("Xtreme Gaming · 26:54", { exact: true }).waitFor()
    await blastResult.getByRole("link", { name: /Steam Match ID 9100301435/ }).waitFor()
    assert.equal(await blastResult.getByText("Ретроспективный расчёт", { exact: true }).count(), 2)

    home.hash = "/stats?tournament=blast-slam-ix"
    await page.goto(home.href)
    const blastStats = page.getByRole("table", { name: "Результаты прогнозов на сыгранных картах" })
    await blastStats.getByRole("rowheader", { name: "POST · 1,25", exact: true }).waitFor()
    assert.equal(await blastStats.getByRole("rowheader").count(), 5)
    await page.locator(".bank-summary").getByText(/Карт 84 · Старт/).waitFor()
    assert.equal(await page.locator(".result-rows tr").count(),84)
    await blastStats.getByText("$192,81",{exact:true}).waitFor()
    await page.locator(".calculation-notes summary").click()
    await page.locator(".calculation-notes tbody tr").first().getByText("11 из 23",{exact:true}).waitFor()

    home.hash = "/series/cs-10003480-10100694/maps/2?tournament=blast-slam-ix"
    await page.goto(home.href)
    await page.locator(".game-details > summary").click()
    const corrected = page.getByRole("region", { name: "Результат и прогнозы" })
    await corrected.getByRole("link", { name: /Steam Match ID 9109229252/ }).waitFor()
    await corrected.getByText("1w Team · 36:00", { exact: true }).waitFor()
    await corrected.getByText("Ретроспективный расчёт", { exact: true }).waitFor()
    assert.equal(await corrected.getByText(/Steam Match ID 9109105100/).count(), 0)

    home.hash = "/series/cs-10003480-10100697/maps/5?tournament=blast-slam-ix"
    await page.goto(home.href)
    await page.locator(".game-details > summary").click()
    const final = page.getByRole("region", { name: "Результат и прогнозы" })
    await final.getByRole("link", { name: /Steam Match ID 9111239590/ }).waitFor()
    await final.getByText("Team Liquid · 45:42", { exact: true }).waitFor()
    assert.equal(await final.getByText("Окно PRE не подтверждено", { exact: true }).count(), 0)

    home.hash = "/schedule?tournament=blast-slam-ix&view=groups"
    await page.goto(home.href)
    await page.locator(".schedule-groups").getByRole("region", { name: "Группа D", exact: true }).waitFor()
    assert.equal(await page.locator(".schedule-groups .playin-group").count(), 4)

    await page.getByRole("button", { name: "Плей-офф", exact: true }).click()
    const bracket = page.locator(".playoff-bracket")
    await bracket.getByRole("heading", { name: "Сетка плей-офф", exact: true }).waitFor()
    assert.equal(await bracket.getByRole("article").count(), 10)
    const grandFinal = bracket.getByRole("article", { name: "Гранд-финал", exact: true })
    await grandFinal.getByText("BO5", { exact: true }).waitFor()
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1))
    const opening = bracket.getByRole("article", { name: "Четвертьфинал верхней сетки 1", exact: true })
    await opening.getByText("GamerLegion", { exact: true }).waitFor()
    await opening.getByText("Aurora Gaming", { exact: true }).waitFor()
    await opening.getByRole("link", { name: "Карта 1", exact: true }).click()
    const openingHeading = page.getByRole("heading", { level: 1 })
    await openingHeading.getByText("GamerLegion").waitFor()
    await openingHeading.getByText("Aurora Gaming").waitFor()
    await page.locator(".game-details > summary").click()
    const openingOutcome = page.getByRole("region", { name: "Результат и прогнозы" })
    await openingOutcome.getByRole("link", { name: /Steam Match ID 9106031971/ }).waitFor()
    await openingOutcome.getByText(/Изменение котировок PRE → POST.*ретроспектива/s).waitFor()
    const historicalPost = openingOutcome.getByText(/Ретроспективная котировка 2,20 · Polymarket/)
    await historicalPost.waitFor()
    assert.equal(await historicalPost.locator("time").getAttribute("datetime"), "2026-11-26T10:10:07.000Z")
    await openingOutcome.getByText("Прогноз записан после подтверждённого окна POST", { exact: true }).waitFor()

    home.hash = "/schedule?tournament=dreamleague-season-30"
    await page.goto(home.href)
    await page.getByRole("heading", { name: "DreamLeague Season 30", exact: true }).waitFor()
    await page.getByRole("button", { name: "Швейцарский этап", exact: true }).click()
    const swiss = page.getByRole("region", { name: "Таблица швейцарского этапа", exact: true })
    await swiss.getByRole("button", { name: "Xtreme Gaming", exact: true }).waitFor()
    assert.equal(await swiss.locator("tbody tr").count(), 24)
    const finishedSeries = page.locator(".schedule-groups .report-counts > div").filter({
      has: page.getByText("серий завершено", { exact: true }),
    })
    assert.match((await finishedSeries.locator("strong").innerText()).trim(), /^[1-9]\d*\s*\/\s*\d+$/)
    const swissLogos = await dreamLeagueLogos(swiss.locator(".team-identity"))
    assert.equal(swissLogos.size, 24)
    assert.equal(new Set(swissLogos.values()).size, 24)
    assert.match(swissLogos.get("LEGION"), /\/legion\.png$/)
    assert.match(swissLogos.get("Froglings"), /\/froglings\.png$/)
    await page.getByRole("button", { name: "Команды и составы", exact: true }).click()
    const rosters = page.locator(".event-teams li")
    await rosters.filter({ hasText: "Froglings" }).getByText(/Jikroy.*GH/).waitFor()
    assert.equal(await rosters.count(), 24)
    assert((await rosters.locator(".muted").allTextContents()).every((lineup) => lineup.split(" · ").length === 5))
    const rosterLogos = await dreamLeagueLogos(rosters.locator(".team-identity"))
    assert.equal(rosterLogos.get("IC x Insanity · Inner Circle"), swissLogos.get("Inner Circle"))
    assert.deepEqual(new Set(rosterLogos.values()), new Set(swissLogos.values()))
    await page.getByRole("button", { name: "Плей-офф", exact: true }).click()
    await page.getByRole("heading", { name: "Матчи плей-офф", exact: true }).waitFor()
    await page.getByRole("button", { name: "Все матчи", exact: true }).click()
    const roundFour = page.locator(".tracker-series").filter({
      has: page.locator("summary").filter({ hasText: /Раунд 4.*OG.*Aurora Gaming/s }),
    })
    await roundFour.locator("summary").getByText("PRE 2/2", { exact: true }).waitFor()
    await roundFour.locator("summary").click()
    const roundFourFirst = roundFour.getByRole("link", { name: /Карта 1/ })
    await roundFourFirst.getByText("PRE · Aurora Gaming", { exact: true }).waitFor()
    await roundFourFirst.getByText("Победа · OG", { exact: true }).waitFor()
    const roundFourDecider = page.locator(".tracker-series").filter({
      has: page.locator("summary").filter({ hasText: /Раунд 4.*PARIVISION.*1w Team/s }),
    })
    await roundFourDecider.locator("summary").getByText("PRE 2/3", { exact: true }).waitFor()
    await roundFourDecider.locator("summary").click()
    await roundFourDecider
      .getByRole("link", { name: /Карта 3/ })
      .getByText("PRE · PARIVISION · ретроспектива", { exact: true })
      .waitFor()
    const dreamLeagueOpener = page.locator(".tracker-series").filter({
      hasText: /Xtreme Gaming.*Team Nemesis/s,
    }).first()
    await dreamLeagueOpener.getByText("Швейцарский этап · Раунд 1", { exact: true }).waitFor()
    assert.deepEqual(await dreamLeagueOpener.locator(".tracker-series-side > strong").allTextContents(), ["1", "2"])
    assert.deepEqual(await dreamLeagueLogos(page.locator(".tracker-series summary .team-identity")), swissLogos)
    await dreamLeagueOpener.locator("summary").click()
    await dreamLeagueOpener.getByRole("link", { name: /Карта 1/ }).click()
    const openerHeading = page.getByRole("heading", { level: 1 })
    await openerHeading.getByText("Team Nemesis").waitFor()
    assert.deepEqual(await dreamLeagueLogos(openerHeading.locator(".team-identity")), new Map([
      ["Xtreme Gaming", swissLogos.get("Xtreme Gaming")],
      ["Team Nemesis", swissLogos.get("Team Nemesis")],
    ]))
    await page.getByRole("button", { name: "Результаты", exact: true }).click()
    const dreamLeagueStats = page.getByRole("table", { name: "Результаты прогнозов на сыгранных картах" })
    await dreamLeagueStats.getByRole("rowheader", { name: "POST · 1,25", exact: true }).waitFor()
    assert.equal(await dreamLeagueStats.getByRole("rowheader").count(), 5)
    await page.getByRole("searchbox", { name: "Поиск по картам" }).fill("10100977")
    const statsCards = page.locator(".result-rows .team-identity")
    await statsCards.first().waitFor()
    assert.deepEqual(await dreamLeagueLogos(statsCards), new Map([
      ["Xtreme Gaming", swissLogos.get("Xtreme Gaming")],
      ["Team Nemesis", swissLogos.get("Team Nemesis")],
    ]))
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1))

    const archive = await browser.newPage({ viewport: { width: 390, height: 844 } })
    await archive.route("**/api/v1/auth/mode", (route) => route.abort())
    home.hash = "/stats?tournament=blast-slam-ix"
    await archive.goto(home.href)
    const archiveWorkbooks = archive.getByRole("navigation", { name: "Турнирные таблицы" })
    await archiveWorkbooks.getByRole("link", { name: "BLAST Slam IX", exact: true }).waitFor()
    assert.equal(await archiveWorkbooks.getByRole("link").count(), 5)
    const archiveBankHelp = archive.locator(".bank-summary > table .metric-help").filter({ hasText: "Банк" })
    await archiveBankHelp.getByRole("button").click()
    await archiveBankHelp.getByText(/Условный остаток от \$100/).waitFor()
    await archive.close()

    assert.deepEqual(errors, [], "Unhandled application error on the published site")
    console.log("Dashboard passed: 1win and BLAST results, DreamLeague schedule, statistics links and help, exact map forecasts and mobile layout.")
  } finally {
    await browser.close()
  }
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
