// Persists each competition's team roster (member list, leadership) across
// reloads/navigation. Without this, team-dashboard.jsx kept the roster only
// in React state, so transferring leadership or a member leaving was silently
// lost the moment you navigated away and back — the state just reset to the
// hardcoded seed in COMPETITIONS_MAP.
import { readJSON, writeJSON } from '../../utils/storage'

const TEAM_ROSTER_KEY = 'eventify_team_roster_by_competition'

export function loadTeamRoster(competitionId, seedMembers) {
    const store = readJSON(TEAM_ROSTER_KEY, {})
    return store[competitionId] || seedMembers
}

export function saveTeamRoster(competitionId, members) {
    const store = readJSON(TEAM_ROSTER_KEY, {})
    store[competitionId] = members
    writeJSON(TEAM_ROSTER_KEY, store)
}
