import { useEffect, useMemo, useState } from 'react'
import { getIssueSource, type IssueSource } from '@/data/source'
import { applySnappedCoords, loadSnappedCoords } from '@/lib/snappedCoords'
import type { Issue } from '@/types/issue'

export function useIssueCatalog(): { issues: readonly Issue[]; source: IssueSource } {
  const source = getIssueSource()
  const base = useMemo(() => source.loadIssues(), [source])
  const [issues, setIssues] = useState<readonly Issue[]>(base)

  useEffect(() => {
    let cancelled = false
    loadSnappedCoords().then((snapped) => {
      if (cancelled) return
      setIssues(applySnappedCoords(base, snapped))
    })
    return () => {
      cancelled = true
    }
  }, [base])

  return { issues, source }
}
