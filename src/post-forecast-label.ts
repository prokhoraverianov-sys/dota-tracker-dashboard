import type { Forecast } from "./contracts"

const primaryPostReason = "primary_post_lane="

export function postForecastLabel(analysis: Forecast["analysis"] | undefined) {
  const shadow = analysis?.shadow_forecast
  const reasons = shadow?.reasons?.filter((reason) => reason.startsWith(primaryPostReason))
  const [reason] = reasons ?? []
  if (reasons?.length !== 1 || !reason || shadow?.winner_probability_team_a == null) return "POST"
  const weighted = shadow.post_draft_scenarios?.filter((row) => row.draft_weight === 0.5)
  const [scenario] = weighted ?? []
  try {
    const policy = JSON.parse(reason.slice(primaryPostReason.length))
    return policy?.version === "post-0.5-lanes-75-v1" &&
      policy.lane_applied === true &&
      policy.draft_weight === 0.5 &&
      policy.lane_share === 0.75 &&
      weighted?.length === 1 &&
      scenario?.winner_probability_team_a === shadow.winner_probability_team_a
      ? "POST 0,5 + 75% линий"
      : "POST"
  } catch {
    return "POST"
  }
}
