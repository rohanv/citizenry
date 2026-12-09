import { issues } from '@/data/issues'
import type { Issue } from '@/types/issue'

/**
 * The only seam the map uses to read reports.
 *
 * A later live feed — council API, FixMyStreet-style import, or an AI
 * triage service — should implement IssueSource and be returned from
 * getIssueSource(). Components should not import the mock array directly.
 */
export interface IssueSource {
  id: string
  label: string
  loadIssues(): readonly Issue[]
}

export const localIssueSource: IssueSource = {
  id: 'local-simulated',
  label: 'Simulated Greater London reports',
  loadIssues: () => issues,
}

export function getIssueSource(): IssueSource {
  return localIssueSource
}
