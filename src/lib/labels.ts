import type { IssueSeverity, IssueStatus } from '@/types/issue'

export const STATUS_META: Record<IssueStatus, { label: string; className: string }> = {
  reported: { label: 'Reported', className: 'bg-status-reported text-status-reported-fg' },
  acknowledged: {
    label: 'Acknowledged',
    className: 'bg-status-acknowledged text-status-acknowledged-fg',
  },
  in_progress: {
    label: 'In progress',
    className: 'bg-status-progress text-status-progress-fg',
  },
  scheduled: { label: 'Scheduled', className: 'bg-status-scheduled text-status-scheduled-fg' },
  resolved: { label: 'Resolved', className: 'bg-status-resolved text-status-resolved-fg' },
}

export const SEVERITY_META: Record<IssueSeverity, { label: string; dot: string }> = {
  low: { label: 'Low', dot: '#8a847a' },
  medium: { label: 'Medium', dot: '#c4842a' },
  high: { label: 'High', dot: '#c2410c' },
}

export function confirmingLabel(count: number): string {
  return count === 1 ? '1 resident confirming' : `${count} residents confirming`
}

export function similarLabel(count: number): string {
  if (count === 0) return 'No similar reports within 350 metres'
  if (count === 1) return '1 similar report nearby'
  return `${count} similar reports nearby`
}
