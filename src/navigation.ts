import { useLayoutEffect, useState } from "react"
import { DREAMLEAGUE } from "./dreamleague"

const prefix = "tracker:view:2:"
export const homeRoute = `/schedule?tournament=${DREAMLEAGUE.key}`
const isList = (path: string) => /^\/(schedule|history|stats)(\?|$)/.test(path)
const isCard = (path: string) => /^\/(maps|series)\//.test(path)
export function currentRoute() {
  return window.location.hash.slice(1) || homeRoute
}

function read(key: string) {
  try {
    return sessionStorage.getItem(prefix + key)
  } catch {
    return null
  }
}
function remember(key: string, value: string) {
  try {
    sessionStorage.setItem(prefix + key, value)
  } catch {
    /* Private browsing can disable storage. */
  }
}

// Scope preferences to the tab, tournament and section. No API payloads or account details in storage.
export function useViewChoice(key: string, initial = "") {
  const storageKey = `${currentRoute()}:${key}`
  const [value, setValue] = useState(() => read(storageKey) ?? initial)
  return [
    value,
    (next: string) => {
      remember(storageKey, next)
      setValue(next)
    },
  ] as const
}
export function savedExpansion(id: string) {
  const key = `${currentRoute()}:expanded:${id}`
  return {
    open: read(key) === "1",
    onToggle: (event: React.SyntheticEvent<HTMLDetailsElement>) =>
      remember(key, event.currentTarget.open ? "1" : "0"),
  }
}
export function recordRoute(previous: string, next: string) {
  if (isList(previous)) {
    remember(`scroll:${previous}`, String(window.scrollY))
    if (isCard(next)) remember(`from:${next}`, previous)
  } else if (isCard(previous) && isCard(next)) {
    const from = read(`from:${previous}`)
    if (from) remember(`from:${next}`, from)
  }
  if (isList(next)) remember("last", next)
}
export function sourceList() {
  const from = read(`from:${currentRoute()}`)
  return from && isList(from) ? from : null
}
export function useListPosition(ready: boolean) {
  const route = currentRoute()
  useLayoutEffect(() => {
    if (!ready) return
    const y = Number(read(`scroll:${route}`))
    if (y > 0) window.scrollTo(0, y)
    const save = () => remember(`scroll:${route}`, String(window.scrollY))
    window.addEventListener("pagehide", save)
    return () => window.removeEventListener("pagehide", save)
  }, [ready, route])
}
export function landingRoute() {
  const last = read("last")
  return last && isList(last) ? last : homeRoute
}
