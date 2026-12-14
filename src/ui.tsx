import {
  Activity,
  ArrowLeft,
  CalendarDays,
  ChartNoAxesCombined,
  History,
  LogOut,
  Swords,
  Wallet,
} from "lucide-react"
import { type ReactNode, useId } from "react"
import { homeRoute, sourceList } from "./navigation"
import { TeamLogoTournament } from "./VisualIdentity"

export function Notice({
  children,
  error = false,
}: {
  readonly children: ReactNode
  readonly error?: boolean
}) {
  return (
    <div className={`notice ${error ? "error" : ""}`} role={error ? "alert" : "status"}>
      {children}
    </div>
  )
}
export function Empty({
  title,
  children,
}: {
  readonly title: string
  readonly children?: ReactNode
}) {
  return (
    <div className="empty">
      <Activity size={28} />
      <h2>{title}</h2>
      {children && <p>{children}</p>}
    </div>
  )
}
export function Header({
  title,
  subtitle,
  children,
}: {
  readonly title: ReactNode
  readonly subtitle: string
  readonly children?: ReactNode
}) {
  return (
    <header className="page-heading">
      <div>
        <h1>{title}</h1>
        <p className="muted">{subtitle}</p>
      </div>
      {children}
    </header>
  )
}
export function Shell({
  route,
  navigate,
  logout,
  children,
}: {
  readonly route: string
  readonly navigate: (route: string) => void
  readonly logout?: (() => void) | undefined
  readonly children: ReactNode
}) {
  const mainId = useId()
  const links = [
    { path: "/schedule", label: "Расписание", icon: CalendarDays },
    { path: "/history", label: "История", icon: History },
    { path: "/stats", label: "Статистика", icon: ChartNoAxesCombined },
  ]
  const section = route.split("?")[0]
  const tournament =
    new URLSearchParams(route.split("?")[1]).get("tournament") ??
    (section === "/schedule" ? "pari-universe" : "")
  const source = sourceList()
  const active =
    source?.split("?")[0] ??
    (section === "/history" || section === "/stats" ? section : "/schedule")
  return (
    <div className="app-shell">
      <a
        className="skip"
        href={`#${mainId}`}
        onClick={(event) => {
          event.preventDefault()
          document.getElementById(mainId)?.focus()
        }}
      >
        К содержимому
      </a>
      <header className="topbar">
        <div className="topbar-inner">
          <button
            type="button"
            className="brand brand-home"
            aria-label="Dota Tracker · к матчам"
            onClick={() => navigate(source?.startsWith("/schedule") ? source : homeRoute)}
          >
            <span className="brand-mark">
              <Swords size={22} />
            </span>
            <span>Dota Tracker</span>
          </button>
          <nav aria-label="Основная навигация">
            {links.map((item) => (
              <button
                type="button"
                key={item.path}
                className={active === item.path ? "nav-item active" : "nav-item"}
                aria-current={active === item.path ? "page" : undefined}
                onClick={() =>
                  navigate(
                    source && active === item.path
                      ? source
                      : tournament
                        ? `${item.path}?tournament=${encodeURIComponent(tournament)}`
                        : item.path,
                  )
                }
              >
                <item.icon size={18} />
                {item.label}
              </button>
            ))}
            <a className="nav-item" href="https://execution.13-50-21-185.sslip.io/">
              <Wallet size={18} /> Исполнение
            </a>
          </nav>
          <div className="topbar-meta">
            {logout && (
              <button type="button" className="nav-item" aria-label="Выйти" onClick={logout}>
                <LogOut size={17} />
                Выйти
              </button>
            )}
          </div>
        </div>
      </header>
      <main id={mainId} tabIndex={-1}>
        <TeamLogoTournament.Provider value={tournament}>{children}</TeamLogoTournament.Provider>
      </main>
    </div>
  )
}
export function Back({ onClick }: { readonly onClick: () => void }) {
  const source = sourceList()
  return (
    <button
      type="button"
      className="text-button"
      onClick={() => {
        if (source) window.location.hash = source
        else onClick()
      }}
    >
      <ArrowLeft size={16} />
      {source?.startsWith("/history")
        ? "К истории"
        : source?.startsWith("/stats")
          ? "К статистике"
          : "К расписанию"}
    </button>
  )
}
