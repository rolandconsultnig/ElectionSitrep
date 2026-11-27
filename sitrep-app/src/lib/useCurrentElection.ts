import { useQuery } from '@tanstack/react-query'
import { apiJson } from './api'

interface ElectionOption {
  slug: string
  name: string
  status: string
  electionDate: string | null
}

/**
 * Resolves the election a command view should bind to: the explicit slug if
 * given, otherwise the active election, else the most recently dated one.
 */
export function useCurrentElectionSlug(preferred?: string): string {
  const { data } = useQuery({
    queryKey: ['current-election-list'],
    queryFn: () =>
      apiJson<{ elections?: ElectionOption[] }>('/api/elections').then((d) => d.elections ?? []),
    staleTime: 60_000,
  })
  if (preferred) return preferred
  const active = data?.find((e) => e.status === 'active')
  return (active ?? data?.[0])?.slug ?? 'presidential-2026'
}
