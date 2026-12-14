const assert = require("node:assert/strict")
const { once } = require("node:events")
const { chromium } = require("playwright")
const archive = require("../public/data/completed-forecasts.json")

const completed = archive["e3-g-b1"].find((card) => card.map_id === 43)
const savedRetrospective = completed.retrospective_post
const { heroes_a, heroes_b, players_a, players_b } = savedRetrospective
const draft = {
  team_a: { players: players_a, heroes: heroes_a },
  team_b: { players: players_b, heroes: heroes_b },
  winner_prices: "",
  total_prices: "",
}
const finishedCard = { ...completed, retrospective_post: null }
const marketUrl = "https://polymarket.com/event/active-regression-game2"
const activeCard = {
  ...finishedCard,
  map_id: 100043,
  series_id: "active-regression",
  map_number: 2,
  series_best_of: 3,
  revision: 0,
  tournament: "Тестовый турнир",
  result: null,
  pre: {
    ...completed.pre,
    map_id: 100043,
    analysis: { shadow_forecast: { winner_probability_team_a: 0.61 } },
    pre_decision_at_utc: "2026-11-12T12:55:10Z",
    pre_quote_status: "captured",
    pre_phase_checked_at_utc: "2026-11-12T12:55:10Z",
    pre_phase_source_url: "https://cybersport.ru/fixture",
    pre_draft_quotes: [{
      market_scope: "map", provider: "polymarket", source_url: marketUrl,
      observed_at_utc: "2026-11-12T12:55:08Z", winner: { team_a: "1.80", team_b: "2.20" },
    }],
  },
  retrospective_pre: null,
}
const fullDraftAt = "2026-11-12T13:12:16Z"
const postPriceAt = "2026-11-12T13:12:20Z"
const forecast = {
  ...completed.pre,
  map_id: activeCard.map_id,
  snapshot_id: "fixture-post-100043",
  stage: "post_draft",
  analysis: { shadow_forecast: {
    winner_probability_team_a: 0.61,
    post_draft_scenarios: [[0.25, 0.61], [0.5, 0.57], [1, 0.48], [1.25, 0.42]].map(
      ([draft_weight, winner_probability_team_a]) => ({ draft_weight, winner_probability_team_a }),
    ),
  } },
  heroes_a,
  heroes_b,
  players_a,
  players_b,
  candidates: [],
  draft_observed_at_utc: "2026-11-12T13:12:19Z",
  draft_completed_at_utc: fullDraftAt,
  post_draft_quote_status: "captured",
  post_draft_quotes: [{
    market_scope: "map",
    provider: "polymarket",
    observed_at_utc: postPriceAt,
    provider_quote_at_utc: "2026-11-12T13:12:15Z",
    observation_method: "polymarket_rest_book",
    request_started_at_utc: "2026-11-12T13:12:19Z",
    source_url: marketUrl,
    quote_id: "post-quote-for-map-2",
    winner: { team_a: "1.95", team_b: "1.99" },
  }],
}
const missing = {
  status: "empty",
  provider: "polymarket",
  source_url: null,
  observed_at_utc: null,
  phase: "in_play",
  market_scope: "map",
  winner: null,
  duration_lines: [],
  notice: "",
}

async function mockApi(page, home, initialCard) {
  await page.route("**/config.json", (route) => route.fulfill({ json: { apiUrl: home.origin } }))
  // Reproduce map 43 before an archived retrospective could satisfy the UI.
  await page.route("**/data/completed-forecasts.json", (route) => route.fulfill({ json: {} }))
  const fixture = { odds: missing, oddsReads: 0, writes: [], unexpected: [] }
  let active = initialCard
  const activePath = `/maps/${initialCard.map_id}`
  const oddsPath = `/series/${initialCard.series_id}/maps/${initialCard.map_number}/odds`
  fixture.receivePost = (post = forecast) => { active = { ...active, revision: 1, post } }
  fixture.setPreWindow = (status, score) => {
    active = { ...active, pre_status: status, verified_series_score: score }
  }
  fixture.delayCardProjection = false
  fixture.postResponse = forecast
  await page.route("**/api/v1/**", async (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname.slice("/api/v1".length)
    if (request.method() === "GET") {
      if (path === "/auth/mode") return route.fulfill({ json: { public_access: true } })
      if (path === "/status") {
        const ready = { status: "ready", checked_at_utc: null, notice: "" }
        return route.fulfill({
          json: { source: ready, model: ready, polling_enabled: false, polling_active: false },
        })
      }
      if (path === "/catalog")
        return route.fulfill({ json: { teams: [], heroes: [...heroes_a, ...heroes_b], timezone: "Asia/Bangkok" } })
      if (path === "/schedule") return route.fulfill({ json: {
        tournament: "1win Essence III", refreshed_at_utc: null, dates: [], series: [],
      } })
      if (path === "/maps/43") return route.fulfill({ json: finishedCard })
      if (path === activePath) return route.fulfill({ json: active })
      if (path === "/series/e3-g-b1/maps/1/odds") return route.fulfill({ json: missing })
      if (path === oddsPath) {
        fixture.oddsReads++
        return route.fulfill({ json: fixture.odds })
      }
    }
    if (request.method() === "POST") {
      fixture.writes.push({ path, body: request.postDataJSON() })
      if (path === "/maps/43/live" || path === `${activePath}/live`)
        return route.fulfill({
          json: {
            status: "ok",
            checked_at_utc: savedRetrospective.created_at_utc,
            source_url: savedRetrospective.source_url,
            input: draft,
            conflicts: [],
            notice: "",
          },
        })
      if (path === "/maps/43/retrospective-post")
        return route.fulfill({ json: savedRetrospective.analysis })
      if (path === `${activePath}/forecasts/pre_match`) {
        const pre = { ...initialCard.pre, ...completed.pre, map_id: initialCard.map_id }
        active = { ...active, revision: 1, pre }
        return route.fulfill({ json: { map: active, forecast: pre, replayed: false } })
      }
      if (path === `${activePath}/forecasts/post_draft`) {
        const savedPost = fixture.postResponse
        fixture.receivePost(fixture.delayCardProjection ? { ...savedPost, post_draft_quotes: [] } : savedPost)
        return route.fulfill({ json: { map: active, forecast: savedPost, replayed: false } })
      }
    }
    fixture.unexpected.push(request.method() + " " + path)
    return route.fulfill({ status: 404, json: {} })
  })
  return fixture
}

async function openCard(browser, home, path, run, withManualDraft = false, initialCard = activeCard, automatic = false) {
  const page = await browser.newPage()
  page.setDefaultTimeout(8_000)
  try {
    const fixture = await mockApi(page, home, initialCard)
    if (withManualDraft) {
      const key = `dota-draft:${initialCard.series_id}:${initialCard.map_number}`
      await page.addInitScript(({ key, saved }) => localStorage.setItem(key, JSON.stringify(saved)), { key, saved: draft })
    }
    await page.clock.install()
    await page.goto(new URL("#" + path, home).href)
    await page.locator(".game-header").waitFor()
    assert.equal(await page.getByText("Получить данные источника",{exact:true}).count(),0)
    assert.equal(await page.locator(".current-odds").isVisible(),false)
    if (!automatic) await page.locator(".game-details > summary").click()
    if(withManualDraft && await page.locator(".game-manual").count())await page.locator(".game-manual > summary").click()
    await run(page, fixture)
    assert.deepEqual(fixture.unexpected, [])
  } finally {
    await page.close()
  }
}

async function verifyVisiblePostPrice(page) {
  const pre = page.locator(".forecast-card.pre")
  const post = page.locator(".forecast-card.post")
  await pre.getByText(/61[,.]0%/).waitFor()
  await post.locator(".probability-pair").getByText(/61[,.]0%/).waitFor()
  const visibleQuote = post.getByRole("region", { name: "Котировки POST", exact: true })
  await visibleQuote.locator(`time[datetime="${postPriceAt}"]`).waitFor()
  assert.match(await visibleQuote.innerText(), /1\.95.+1\.99.+13:12:20 UTC.+через 4 с после последнего пика/s)
  assert.equal(await visibleQuote.getByRole("link", { name: "Рынок ↗" }).getAttribute("href"), marketUrl)
  const weights = post.getByRole("table", { name: "Сценарии POST по весу драфта" })
  assert.deepEqual(await weights.getByRole("rowheader").allTextContents(), ["0,25", "0,5", "1,0", "1,25"])
  await weights.getByRole("row").filter({ has: page.getByRole("rowheader", { name: "1,25", exact: true }) })
    .getByText("42.0%", { exact: true }).waitFor()
  await page.getByText(/Изменение котировок PRE → POST · Polymarket.+\+0,15.+-0,21/).waitFor()
}

async function verifyActiveCard(browser, home) {
  await openCard(browser, home, "/maps/100043", async (page, fixture) => {
    const provider = page.getByRole("article", { name: "Polymarket · Карта 2", exact: true })
    await provider.getByText("Нет котировок", { exact: true }).waitFor()
    for (const [a, b, at] of [
      ["1.73", "2.24", "2026-11-12T13:12:00Z"],
      ["1.91", "2.03", "2026-11-12T13:12:15Z"],
    ]) {
      const reads = fixture.oddsReads
      fixture.odds = {
        ...missing,
        status: "fresh",
        source_url: marketUrl,
        observed_at_utc: at,
        winner: { team_a: a, team_b: b },
      }
      await page.clock.fastForward(15_000)
      await provider.locator(`time[datetime="${at}"]`).waitFor()
      assert(fixture.oddsReads > reads, "active quotes were not fetched again")
      assert.equal(await provider.getByRole("link", { name: "Открыть рынок Polymarket" }).getAttribute("href"), marketUrl)
      assert.deepEqual(await provider.locator("dt").allTextContents(), [activeCard.team_a, activeCard.team_b])
      const prices = await provider.locator("dd").allTextContents()
      assert.deepEqual(prices.map((value) => Number(value.replace(",", "."))), [Number(a), Number(b)])
    }
    await page.locator(".game-manual:not([open]) > summary").click()
    await page.getByRole("button", { name: "Загрузить драфт и рассчитать POST", exact: true }).click()
    await verifyVisiblePostPrice(page)
    assert.deepEqual(fixture.writes.map((write) => write.path), [
      "/maps/100043/live",
      "/maps/100043/forecasts/post_draft",
    ])
    assert.deepEqual(fixture.writes[1].body, { expected_revision: 0, input: draft })
  })
}

async function verifyManualPost(browser, home) {
  await openCard(browser, home, "/maps/100043", async (page, fixture) => {
    fixture.delayCardProjection = true
    await page.getByRole("button", { name: "Рассчитать POST", exact: true }).click()
    await verifyVisiblePostPrice(page)
    assert.deepEqual(fixture.writes.map((write) => write.path), ["/maps/100043/forecasts/post_draft"])
    const refreshed = page.waitForResponse((response) => response.url().endsWith("/api/v1/maps/100043"))
    await page.clock.fastForward(15_000)
    await refreshed
    await page.evaluate(() => new Promise(requestAnimationFrame))
    await verifyVisiblePostPrice(page)
  }, true)
}

async function verifyAutomaticPost(browser, home) {
  await openCard(browser, home, "/maps/100043", async (page, fixture) => {
    await page.locator(".game-forecasts tbody tr").nth(1).getByText("Ожидание").waitFor()
    fixture.receivePost()
    const refreshed = page.waitForResponse((response) => response.url().endsWith("/api/v1/maps/100043"), { timeout: 1_500 })
    await page.clock.fastForward(2_000)
    await refreshed
    await page.locator('.game-timing time[datetime="'+postPriceAt+'"]').waitFor()
    assert.equal(await page.locator(".game-forecasts tbody tr").count(),5)
    assert.equal(await page.locator(".game-player img").count(),10)
    assert.deepEqual(fixture.writes, [])
    await page.locator(".game-details > summary").click()
    await verifyVisiblePostPrice(page)
  },false,activeCard,true)
}

async function verifyLeonMapThree(browser, home) {
  const map = { ...activeCard, map_id: 100044, map_number: 3, pre: { ...activeCard.pre, map_id: 100044 } }
  const source = "https://leon.bet/bets/esport/dota-2/blast-slam-ix/875421-active-regression"
  await openCard(browser, home, "/maps/100044", async (page, fixture) => {
    fixture.postResponse = {
      ...forecast,
      map_id: map.map_id,
      snapshot_id: "fixture-leon-post-map3",
      polymarket_quotes: [],
      polymarket_diagnostics: [],
      post_draft_quotes: [{
        market_scope: "map",
        provider: "LEON",
        event_id: "875421",
        observed_at_utc: postPriceAt,
        provider_quote_at_utc: null,
        request_started_at_utc: "2026-11-12T13:12:19Z",
        observation_method: "leon_event_line",
        source_url: source,
        quote_id: "leon:875421:map3:2026-11-12T13:12:20Z",
        winner: { team_a: "1.83", team_b: "2.12" },
      }],
    }
    const identity = page.locator(".map-number")
    await identity.filter({ hasText: /^Карта 3$/ }).waitFor()
    await page.getByRole("button", { name: "Рассчитать POST", exact: true }).click()
    const pre = page.locator(".forecast-card.pre")
    const post = page.locator(".forecast-card.post")
    await pre.getByText(/61[,.]0%/).waitFor()
    await post.locator(".probability-pair").getByText(/61[,.]0%/).waitFor()
    const quote = post.getByRole("region", { name: "Котировки POST", exact: true })
    await quote.getByRole("heading", { name: "Котировки POST · карта 3", exact: true }).waitFor()
    await quote.locator(`time[datetime="${postPriceAt}"]`).waitFor()
    assert.match(await quote.innerText(), /LEON.+1\.83.+2\.12.+13:12:20 UTC.+через 4 с после последнего пика/s)
    assert.equal(await quote.getByText("Polymarket", { exact: true }).count(), 0)
    assert.equal(await quote.getByRole("link", { name: "Рынок ↗" }).getAttribute("href"), source)
    assert.equal(await identity.innerText(), "Карта 3")
    assert.deepEqual(fixture.writes.map((write) => write.path), ["/maps/100044/forecasts/post_draft"])
  }, true, map)
}

async function verifyDeciderPreGate(browser, home) {
  const map = { ...activeCard, map_id: 100045, map_number: 3, pre: null, pre_status: "waiting_for_decider" }
  await openCard(browser, home, "/maps/100045", async (page, fixture) => {
    const form = page.locator(".calculate-bar")
    const pre = form.getByRole("button", { name: "Рассчитать PRE", exact: true })
    await form.getByText("PRE карты 3 открывается при подтверждённом счёте 1:1.", { exact: true }).waitFor()
    assert(await pre.isDisabled())
    fixture.setPreWindow("phase_unverified", [1, 1])
    await page.clock.fastForward(2_000)
    await form.getByText("Источник ещё не подтвердил, что драфт не начался.", { exact: true }).waitFor()
    assert(await pre.isDisabled())
    assert.deepEqual(fixture.writes, [])
    fixture.setPreWindow("before_decider_draft", [1, 1])
    await page.clock.fastForward(2_000)
    await pre.click()
    await form.getByRole("button", { name: "PRE сохранён", exact: true }).waitFor()
    assert.deepEqual(fixture.writes.map((write) => write.path), ["/maps/100045/forecasts/pre_match"])
  }, true, map)
}

async function verifySettledDeciderHistory(browser, home) {
  const mapId = 100046
  const source = "https://polymarket.com/event/active-regression-game3"
  const map = {
    ...activeCard, map_id: mapId, map_number: 3, pre: null, pre_status: "draft_started",
    pre_window_start_utc: "2026-11-12T13:06:00Z",
    draft_started_at_utc: "2026-11-12T13:11:00Z",
    archived_pre: {
      ...activeCard.pre, map_id: mapId, created_at_utc: "2026-11-12T12:55:10Z",
      pre_quote_status: null,
      pre_decision_quotes: [{ ...activeCard.pre.pre_draft_quotes[0], source_url: source }],
    },
    result: {
      winner: "A", duration_seconds: 1800, steam_match_id: "9106039999",
      started_at_utc: "2026-11-12T13:09:00Z", settled_at_utc: "2026-11-12T13:42:00Z",
    },
  }
  await openCard(browser, home, `/maps/${mapId}`, async (page, fixture) => {
    const result = page.getByRole("region", { name: "Результат и прогнозы" })
    const quote = result.getByText(/Ретроспективная котировка 1,80 · Polymarket/)
    await quote.waitFor()
    assert.equal(await quote.getByRole("link", { name: "Рынок ↗" }).getAttribute("href"), source)
    const pre = page.locator(".forecast-card.pre")
    await pre.getByText("Архивная запись", { exact: true }).waitFor()
    await pre.getByText("До драфта", { exact: true }).waitFor()
    assert.equal(await pre.count(), 1)
    assert.deepEqual(fixture.writes, [])
  }, false, map)
}

async function verifyExpiredPostQuote(browser, home) {
  await openCard(browser, home, "/maps/100043", async (page, fixture) => {
    const post = page.locator(".forecast-card.post")
    await post.getByText("Прогноз ещё не сохранён", { exact: true }).waitFor()
    fixture.receivePost({
      ...forecast, post_draft_quote_status: "window_missed", post_draft_quotes: [{
        ...forecast.post_draft_quotes[0], request_started_at_utc: "2026-11-12T13:12:15Z",
      }],
      polymarket_quotes: [{
        market_scope: "map", observed_at_utc: "2026-11-12T13:12:15Z", source_url: marketUrl,
        winner: { team_a: "1.91", team_b: "2.03" },
      }],
    })
    await page.clock.fastForward(2_000)
    const postQuote = post.getByRole("region", { name: "Котировки POST", exact: true })
    await postQuote.getByText("Котировки POST в подтверждённом окне не найдены.", { exact: true }).waitFor()
    assert.equal(await postQuote.locator("time").count(), 0)
    const reference = post.getByRole("region", { name: "Справочный снимок Polymarket" })
    await reference.getByText(/фаза POST не подтверждена/).waitFor()
    await reference.locator('time[datetime="2026-11-12T13:12:15Z"]').waitFor()
  })
}

async function verifyPostQuoteAfterLineReopens(browser, home) {
  await openCard(browser, home, "/maps/100043", async (page, fixture) => {
    const pre = page.locator(".forecast-card.pre")
    const post = page.locator(".forecast-card.post")
    const quote = post.getByRole("region", { name: "Котировки POST", exact: true })
    await post.getByText("Прогноз ещё не сохранён", { exact: true }).waitFor()
    fixture.receivePost({ ...forecast, post_draft_quote_status: "waiting_for_line", post_draft_quotes: [] })
    await page.clock.fastForward(2_000)
    await quote.getByText("Ждём котировки победителя карты после драфта.", { exact: true }).waitFor()
    const preQuotes = pre.getByRole("region", { name: "Котировки PRE", exact: true })
    const preQuote = preQuotes.locator('time[datetime="2026-11-12T12:55:08Z"]')
    await preQuote.waitFor()
    assert.equal(await quote.locator("time").count(), 0)
    const reopenedAt = "2026-11-12T13:12:34Z"
    fixture.receivePost({ ...forecast, post_draft_quote_within_target: false, post_draft_quotes: [{
      ...forecast.post_draft_quotes[0], observed_at_utc: reopenedAt, provider_quote_at_utc: reopenedAt,
      winner: { team_a: "2.10", team_b: "1.89" },
    }] })
    await page.clock.fastForward(2_000)
    await quote.locator(`time[datetime="${reopenedAt}"]`).waitFor()
    assert.match(await quote.innerText(), /2\.10.+1\.89.+через 18 с после последнего пика/s)
    assert.equal(await quote.getByRole("link", { name: "Рынок ↗" }).getAttribute("href"), marketUrl)
    await preQuote.waitFor()
    await pre.getByText(/1\.80.+2\.20/).waitFor()
    await pre.getByText(/61[,.]0%/).waitFor()
    await post.locator(".probability-pair").getByText(/61[,.]0%/).waitFor()
    await page.getByText(/Изменение котировок PRE → POST · Polymarket.+\+0,30.+-0,31/).waitFor()
    assert.deepEqual(fixture.writes, [])
  })
}

async function verifyPostQuoteAfterObservation(browser, home) {
  await openCard(browser, home, "/maps/100043", async (page, fixture) => {
    const post = page.locator(".forecast-card.post")
    await post.getByText("Прогноз ещё не сохранён", { exact: true }).waitFor()
    fixture.receivePost({
      ...forecast,
      draft_completed_at_utc: null,
      post_draft_quote_status: "after_observation",
    })
    await page.clock.fastForward(2_000)
    const quotes = post.getByRole("region", { name: "Котировки POST", exact: true })
    await quotes.getByText(/Справочный снимок после получения драфта/).waitFor()
    await quotes.locator(`time[datetime="${postPriceAt}"]`).waitFor()
    assert.doesNotMatch(await quotes.innerText(), /с после последнего пика/)
    fixture.receivePost({
      ...forecast, draft_completed_at_utc: null,
      post_draft_pre_game_checked_at_utc: postPriceAt,
      post_draft_phase_source_url: "https://cybersport.ru/fixture",
    })
    await page.clock.fastForward(15_000)
    await quotes.getByText("Получены после подтверждения полного драфта и до начала игры.", { exact: true }).waitFor()
    assert.equal(await quotes.getByText(/Справочный снимок/).count(), 0)
    await quotes.locator(`time[datetime="${postPriceAt}"]`).waitFor()
    await page.getByText(/Изменение котировок PRE → POST · Polymarket.+\+0,15.+-0,21/).waitFor()
    const replayNotice = "Окно POST восстановлено по реплею Valve. Снимок стакана сохранён в этом окне."
    assert.equal(await quotes.getByText(replayNotice, { exact: true }).count(), 0)
    fixture.receivePost({
      ...forecast, post_draft_quote_recovered_from_replay: true,
      post_draft_game_started_at_utc: "2026-11-12T13:12:35Z",
    })
    await page.clock.fastForward(15_000)
    await quotes.getByText(replayNotice, { exact: true }).waitFor()
    await quotes.locator(`time[datetime="${postPriceAt}"]`).waitFor()
  })
}

async function verifyPrimaryPostOnMapWithoutMarket(browser, home) {
  const mapId = 100049
  const policy = { version: "post-0.5-lanes-75-v1", draft_weight: 0.5, lane_share: 0.75, lane_applied: true }
  const shadow = forecast.analysis.shadow_forecast
  const card = {
    ...activeCard, map_id: mapId, map_number: 3, pre: null, pre_status: "draft_started",
    polymarket_map_market_status: {
      status: "no_exact_market_observed", checked_at_utc: postPriceAt,
      source_url: "https://gamma-api.polymarket.com/events/slug/sample",
    },
    retrospective_post: {
      ...savedRetrospective,
      analysis: { shadow_forecast: {
        ...shadow, winner_probability_team_a: 0.57,
        reasons: ["primary_post_lane=" + JSON.stringify(policy)],
      } },
    },
  }
  await openCard(browser, home, `/maps/${mapId}`, async (page, fixture) => {
    const post = page.locator(".forecast-card.post")
    const label = "POST 0,5 + 75% линий"
    await page.getByRole("heading", { name: label, exact: true }).waitFor()
    await post.getByText(label, { exact: true }).waitFor()
    await post.getByText("Ретроспективный расчёт", { exact: true }).waitFor()
    const rows = post.getByRole("table", { name: "Сценарии POST по весу драфта" }).getByRole("row")
    assert.equal(await rows.count(), 5)
    const quote = post.getByRole("region", { name: "Котировки POST", exact: true })
    await quote.getByText("У Polymarket не найден отдельный рынок победителя этой карты.").waitFor()
    assert.equal(await quote.locator("time").count(), 0)
    assert.deepEqual(fixture.writes, [])
  }, false, card)
}

async function verifyFinishedCard(browser, home) {
  await openCard(browser, home, "/maps/43?tournament=1win-essence-3", async (page, fixture) => {
    const result = page.getByRole("region", { name: "Результат и прогнозы" })
    await result.getByRole("link", { name: /Steam Match ID 9086875606/ }).waitFor()
    const outcome = result.getByText("GamerLegion · 30:22", { exact: true })
    await outcome.waitFor()
    await page.locator(".game-manual:not([open]) > summary").click()
    await page.getByRole("button", { name: "Загрузить драфт и рассчитать ретроспективный POST" }).click()
    const post = page.locator(".forecast-card.post")
    await post.getByText("Ретроспективный расчёт", { exact: true }).waitFor()
    await post.getByText("POST", { exact: true }).waitFor()
    const probability = Math.round(savedRetrospective.analysis.shadow_forecast.winner_probability_team_a * 1000) / 10
    const displayed = await post.locator(".probability-pair strong").first().innerText()
    assert.equal(Number(displayed.replace(",", ".").replace("%", "")), probability)
    assert.deepEqual(fixture.writes.map((write) => write.path), ["/maps/43/live", "/maps/43/retrospective-post"])
    assert.deepEqual(fixture.writes[1].body, { expected_revision: finishedCard.revision, input: draft })
    await outcome.waitFor()
  })
}

async function verifyListNavigation(browser, home) {
  const page = await browser.newPage({viewport: {width:390,height:700}})
  page.setDefaultTimeout(10000)
  try {
    const fixture = await mockApi(page, home, completed)
    await page.route("**/data/completed-forecasts.json", route => route.fulfill({json:archive}))
    let historyReads = 0
    await page.route("**/api/v1/history*", route => {
      historyReads++
      return route.fulfill({json:{items:archive["e3-g-b1"]}})
    })
    await page.goto(new URL("#/schedule?tournament=1win-essence-3&view=all", home).href)
    await page.locator(".tracker-series").first().waitFor()
    await page.getByLabel("Команда",{exact:true}).selectOption({label:completed.team_a})
    const row = page.locator(".tracker-series").filter({has:page.locator('.map-shortcuts a[href*="/maps/43?"]')})
    await row.locator("summary").click()
    const card = row.locator('.map-button[href*="/maps/43?"]')
    await card.scrollIntoViewIfNeeded()
    const before = await page.evaluate(()=>scrollY)
    assert(before>0)
    await card.click()
    await page.locator(".game-header").waitFor()
    await page.goBack()
    await row.locator(".map-button").first().waitFor()
    assert.equal(await page.getByLabel("Команда",{exact:true}).inputValue(),completed.team_a)
    assert(Math.abs(before-await page.evaluate(()=>scrollY))<25)
    await row.locator('.map-shortcuts a[href*="/maps/43?"]').click()
    await page.getByRole("navigation",{name:"Карты серии"}).waitFor()
    await page.getByRole("button",{name:"К расписанию"}).click()
    await row.locator(".map-button").first().waitFor()
    await page.getByRole("button",{name:"Результаты",exact:true}).click()
    const cards=page.locator(".result-rows tr")
    await cards.first().waitFor()
    const newest=await cards.first().innerText()
    await page.getByLabel("Сортировка карт").selectOption("old")
    assert.notEqual(await cards.first().innerText(),newest)
    await page.getByRole("searchbox",{name:"Поиск по картам"}).fill("9086875606")
    assert.equal(await cards.count(),1)
    await cards.locator(".result-pair").click()
    await page.getByRole("button",{name:"К результатам"}).click()
    await cards.first().waitFor()
    assert.equal(await cards.count(),1)
    assert.equal(await page.getByLabel("Сортировка карт").inputValue(),"old")
    await page.getByRole("button",{name:/Архив прогнозов/}).click()
    await page.getByRole("button",{name:/CSV/}).and(page.locator(":enabled")).waitFor()
    await page.getByLabel("Команда",{exact:true}).selectOption({label:completed.team_a})
    await page.getByLabel("Поиск в архиве").fill("9086875606")
    assert.equal(await page.locator(".tracked-map-rows tr").count(),1)
    assert.equal(historyReads,1)
    assert.deepEqual(fixture.writes,[])
    assert.deepEqual(fixture.unexpected,[])
  } finally { await page.close() }
}
async function main() {
  const { preview } = await import("vite")
  const server = await preview({ preview: { host: "127.0.0.1", port: 0 } })
  try {
    const home = new URL(server.resolvedUrls.local[0])
    const browser = await chromium.launch({
      executablePath: process.env.CHROME_BIN || "/usr/bin/google-chrome",
      headless: true,
    })
    try {
      await verifyListNavigation(browser, home)
      await verifyActiveCard(browser, home)
      await verifyManualPost(browser, home)
      await verifyAutomaticPost(browser, home)
      await verifyDeciderPreGate(browser, home)
      await verifySettledDeciderHistory(browser, home)
      await verifyLeonMapThree(browser, home)
      await verifyExpiredPostQuote(browser, home)
      await verifyPostQuoteAfterLineReopens(browser, home)
      await verifyPostQuoteAfterObservation(browser, home)
      await verifyPrimaryPostOnMapWithoutMarket(browser, home)
      await verifyFinishedCard(browser, home)
      console.log("Active market refresh, delayed reopening, and exact POST quotes verified for live import, manual save, and automatic capture; retrospective map 43 verified")
    } finally {
      await browser.close()
    }
  } finally {
    const closed = once(server.httpServer, "close")
    server.httpServer.close()
    await closed
  }
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
