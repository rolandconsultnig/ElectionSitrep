import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Bar } from 'react-chartjs-2'
import { chartColors, chartTooltipTheme } from '../../charts/register'
import { ElectionResultsView } from '../../components/ElectionResultsView'
import { NigeriaMap } from '../../components/NigeriaMap'
import { apiJson } from '../../lib/api'

const card = 'sr-card'

interface DashboardSummary {
  kpis: {
    registeredPus: number
    activeFieldOfficers: number
    pendingApprovals: number
    partiesRegistered: number
  }
  chart: { labels: string[]; submissions: number[]; incidents: number[] }
  readiness: { items: { label: string; status: string }[]; readinessPercent: number }
}

interface ElectionOption {
  slug: string
  name: string
  status: string
}

interface ElectionResultsPayload {
  election: { slug: string; name: string }
  nationalByParty: { partyId: string; abbreviation: string; name: string; votes: number; voteShare: number }[]
  meta: { reportingPollingUnits: number; totalVotes: number }
  official: {
    lgas: { name: string; registeredVoters: number | null; accreditedVoters: number | null }[]
  } | null
}

interface IncidentDto {
  id: number
  typeLabel: string
  severity: string
  isFlash: boolean
  title: string
  status: string
  location: { stateName: string | null; lat: number | null; lng: number | null }
}

interface IncidentsSummary {
  activeBySeverity: Record<string, number>
  last24hByType: { label: string; n: number }[]
  open: number
  slaBreached: number
  activeFlash: number
}

interface Sitrep {
  id: string
  kind: string
  severity: string
  title: string
  body: string
  status: string
  createdAt: string
  author: string
  state: string | null
  lga: string | null
  puCode: string | null
}

interface SafetyOfficer {
  userId: string
  username: string
  name: string | null
  serviceNumber: string | null
  post: string | null
  lgaName: string | null
  stateName: string | null
  status: 'sos' | 'missed' | 'due' | 'not_started' | 'ok'
  lastOkAt: string | null
  nextDueAt: string | null
  batteryPct: number | null
  network: string | null
}

const sevColor = (sev: string) =>
  sev === 'critical' || sev === 'high' ? chartColors.red : sev === 'medium' ? chartColors.amber : chartColors.green

const sevPin = (sev: string): 'red' | 'amber' | 'green' =>
  sev === 'critical' || sev === 'high' ? 'red' : sev === 'medium' ? 'amber' : 'green'

const barOptions = {
  responsive: true,
  plugins: { legend: { display: false }, tooltip: chartTooltipTheme() },
  scales: {
    x: { ticks: { color: chartColors.muted }, grid: { display: false as const } },
    y: { ticks: { color: chartColors.muted }, grid: { color: chartColors.border } },
  },
} as const

/** First active election, else newest. */
function useResultsElection() {
  const { data: elections } = useQuery({
    queryKey: ['mgmt-elections'],
    queryFn: () => apiJson<{ elections: ElectionOption[] }>('/api/igp/elections'),
    staleTime: 60_000,
  })
  const list = elections?.elections ?? []
  return (list.find((e) => e.status === 'active') ?? list[0])?.slug ?? null
}

export function MgmtDashboard() {
  const { data: summary } = useQuery({
    queryKey: ['mgmt-dashboard-summary'],
    queryFn: () => apiJson<DashboardSummary>('/api/igp/dashboard-summary'),
    refetchInterval: 30_000,
  })
  const { data: incSummary } = useQuery({
    queryKey: ['mgmt-incidents-summary'],
    queryFn: () => apiJson<IncidentsSummary>('/api/incidents/summary'),
    refetchInterval: 30_000,
  })
  const { data: critical } = useQuery({
    queryKey: ['mgmt-critical-incidents'],
    queryFn: () => apiJson<{ incidents: IncidentDto[] }>('/api/incidents?severity=critical&status=active&limit=4'),
    refetchInterval: 30_000,
  })
  const slug = useResultsElection()
  const { data: results } = useQuery({
    queryKey: ['mgmt-election-results', slug],
    enabled: Boolean(slug),
    queryFn: () => apiJson<ElectionResultsPayload>(`/api/igp/election-results/${encodeURIComponent(slug!)}`),
    refetchInterval: 30_000,
  })

  const parties = (results?.nationalByParty ?? []).slice(0, 6)
  const openIncidents = incSummary?.open ?? 0
  const tally = {
    labels: parties.map((p) => p.abbreviation),
    datasets: [
      {
        label: 'Votes',
        data: parties.map((p) => p.votes),
        backgroundColor: [chartColors.red, chartColors.blue, chartColors.amber, chartColors.purple, chartColors.green, chartColors.border],
        borderRadius: 6,
      },
    ],
  }

  const k = summary?.kpis
  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-(--font-syne) text-2xl font-bold text-[var(--portal-fg)]">Command dashboard</h1>
        <p className="mt-1 text-sm text-[var(--portal-muted)]">
          Jurisdiction-scoped aggregates — CP sees state · DIG sees zone · API-enforced
        </p>
      </header>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Registered PUs" value={(k?.registeredPus ?? 0).toLocaleString()} hint="Geo hierarchy" tone="green" />
        <Kpi label="Field officers" value={(k?.activeFieldOfficers ?? 0).toLocaleString()} hint="Provisioned" tone="blue" />
        <Kpi label="Active incidents" value={String(openIncidents)} hint={incSummary?.activeFlash ? `${incSummary.activeFlash} FLASH` : 'Open nationwide'} tone="amber" />
        <Kpi label="PUs reporting" value={(results?.meta.reportingPollingUnits ?? 0).toLocaleString()} hint={results ? results.election.name : 'No election'} tone="red" />
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <div className={`lg:col-span-2 ${card}`}>
          <div className="mb-3 font-(--font-syne) text-sm font-semibold text-[var(--portal-fg)]">
            {results ? `Live tally — ${results.election.name}` : 'Election tally'}
          </div>
          {parties.length ? (
            <Bar data={tally} options={barOptions} />
          ) : (
            <div className="py-10 text-center text-sm text-[var(--portal-dim)]">
              No polling-unit tallies received yet{slug ? '' : ' — no election configured'}.
            </div>
          )}
        </div>
        <div className={card}>
          <div className="mb-3 font-(--font-syne) text-sm font-semibold text-[var(--portal-fg)]">Red alerts</div>
          {critical?.incidents?.length ? (
            <ul className="space-y-3 text-[13px] text-[var(--portal-muted)]">
              {critical.incidents.map((i) => (
                <li key={i.id} className="rounded-lg border border-[#EF4444]/25 bg-[#EF4444]/10 px-3 py-2">
                  <span className="text-[#EF4444]">{i.location.stateName ?? '—'}</span> — {i.title}
                </li>
              ))}
            </ul>
          ) : (
            <div className="py-6 text-center text-sm text-[var(--portal-dim)]">No active critical incidents.</div>
          )}
        </div>
      </div>
    </div>
  )
}

function Kpi({ label, value, hint, tone }: { label: string; value: string; hint: string; tone: string }) {
  const c =
    tone === 'green'
      ? 'text-[#d9b64a]'
      : tone === 'blue'
        ? 'text-[#3B82F6]'
        : tone === 'amber'
          ? 'text-[#F59E0B]'
          : 'text-[#EF4444]'
  return (
    <div className={card}>
      <div className="font-(--font-mono) text-[10px] uppercase text-[var(--portal-muted)]">{label}</div>
      <div className={`mt-2 font-(--font-syne) text-3xl font-bold ${c}`}>{value}</div>
      <div className="mt-1 text-xs text-[var(--portal-dim)]">{hint}</div>
    </div>
  )
}

export function MgmtMap() {
  const { data } = useQuery({
    queryKey: ['mgmt-map-incidents'],
    queryFn: () => apiJson<{ incidents: IncidentDto[] }>('/api/incidents?limit=200'),
    refetchInterval: 30_000,
  })
  const pins = (data?.incidents ?? [])
    .filter((i) => i.location.lat != null && i.location.lng != null)
    .map((i) => ({
      lat: i.location.lat as number,
      lng: i.location.lng as number,
      label: `${i.typeLabel}${i.location.stateName ? ` — ${i.location.stateName}` : ''}`,
      severity: sevPin(i.severity),
    }))

  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-(--font-syne) text-2xl font-bold text-[var(--portal-fg)]">Operations map</h1>
        <p className="mt-1 text-sm text-[var(--portal-muted)]">Geo-tagged incidents · severity-coded pins</p>
      </header>
      <NigeriaMap pins={pins} height="380px" hint="Leaflet + OSM tiles · pins severity-coded" />
    </div>
  )
}

export function MgmtSitRepFeed() {
  const { data, isLoading } = useQuery({
    queryKey: ['mgmt-sitreps'],
    queryFn: () => apiJson<{ sitreps: Sitrep[] }>('/api/sitreps?limit=25'),
    refetchInterval: 15_000,
  })
  const sitreps = data?.sitreps ?? []

  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-(--font-syne) text-2xl font-bold text-[var(--portal-fg)]">Live SitRep feed</h1>
        <p className="mt-1 text-sm text-[var(--portal-muted)]">Jurisdiction-scoped unified feed · refreshes every 15s</p>
      </header>
      <div className={`${card} space-y-4`}>
        {isLoading ? (
          <div className="py-8 text-center text-sm text-[var(--portal-dim)]">Loading feed…</div>
        ) : sitreps.length === 0 ? (
          <div className="py-8 text-center text-sm text-[var(--portal-dim)]">No situation reports received yet.</div>
        ) : (
          sitreps.map((s) => (
            <div key={s.id} className="flex gap-3 border-b border-[color:var(--portal-border)] pb-4 last:border-0">
              <span
                className="mt-1 size-2 shrink-0 rounded-full"
                style={{ background: sevColor(s.severity) }}
              />
              <div className="flex-1">
                <div className="text-sm text-[var(--portal-fg)]">{s.title}</div>
                {s.body && <div className="mt-0.5 text-xs text-[var(--portal-muted)] line-clamp-2">{s.body}</div>}
                <div className="font-(--font-mono) text-[11px] text-[var(--portal-dim)]">
                  {new Date(s.createdAt).toLocaleTimeString()} · {[s.puCode, s.lga ?? s.state].filter(Boolean).join(' · ') || '—'} · {s.author}
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  )
}

export function MgmtResults() {
  return (
    <ElectionResultsView
      heading="Live results tracker"
      subheading="INEC official declaration where available, plus jurisdiction-scoped EC8 roll-up (§M21)"
    />
  )
}

export function MgmtIncidents() {
  const { data, isLoading } = useQuery({
    queryKey: ['mgmt-incidents-summary'],
    queryFn: () => apiJson<IncidentsSummary>('/api/incidents/summary'),
    refetchInterval: 30_000,
  })

  const byType = data?.last24hByType ?? []
  const chart = {
    labels: byType.map((t) => t.label),
    datasets: [
      {
        label: 'Count (last 24h)',
        data: byType.map((t) => t.n),
        backgroundColor: byType.map((_, i) => [chartColors.red, chartColors.amber, chartColors.blue, chartColors.purple, chartColors.green, chartColors.border][i % 6]),
        borderRadius: 6,
      },
    ],
  }

  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-(--font-syne) text-2xl font-bold text-[var(--portal-fg)]">Incident tracker</h1>
        <p className="mt-1 text-sm text-[var(--portal-muted)]">
          {data
            ? `${data.open} open · ${data.activeFlash} FLASH · ${data.slaBreached} SLA-breached`
            : 'Escalation audit trail · category breakdown'}
        </p>
      </header>
      <div className={card}>
        {isLoading ? (
          <div className="py-10 text-center text-sm text-[var(--portal-dim)]">Loading incident summary…</div>
        ) : byType.length ? (
          <Bar data={chart} options={barOptions} />
        ) : (
          <div className="py-10 text-center text-sm text-[var(--portal-dim)]">No incidents in the last 24 hours.</div>
        )}
      </div>
    </div>
  )
}

export function MgmtTurnout() {
  const slug = useResultsElection()
  const { data, isLoading } = useQuery({
    queryKey: ['mgmt-election-results', slug],
    enabled: Boolean(slug),
    queryFn: () => apiJson<ElectionResultsPayload>(`/api/igp/election-results/${encodeURIComponent(slug!)}`),
    refetchInterval: 60_000,
  })

  const lgas = (data?.official?.lgas ?? [])
    .filter((l) => l.registeredVoters && l.accreditedVoters != null)
    .map((l) => ({ name: l.name, turnout: Math.round((Number(l.accreditedVoters) / Number(l.registeredVoters)) * 100) }))
    .sort((a, b) => b.turnout - a.turnout)
    .slice(0, 10)

  const chart = {
    labels: lgas.map((l) => l.name),
    datasets: [
      {
        label: 'Accreditation turnout %',
        data: lgas.map((l) => l.turnout),
        backgroundColor: lgas.map((l) => (l.turnout >= 70 ? chartColors.green : l.turnout >= 40 ? chartColors.amber : chartColors.red)),
        borderRadius: 6,
      },
    ],
  }

  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-(--font-syne) text-2xl font-bold text-[var(--portal-fg)]">Turnout analysis</h1>
        <p className="mt-1 text-sm text-[var(--portal-muted)]">
          {data ? `INEC-declared accreditation vs registered voters — ${data.election.name}` : 'Declared LGA turnout where official results exist'}
        </p>
      </header>
      <div className={card}>
        {isLoading ? (
          <div className="py-10 text-center text-sm text-[var(--portal-dim)]">Loading turnout data…</div>
        ) : lgas.length ? (
          <Bar data={chart} options={barOptions} />
        ) : (
          <div className="py-10 text-center text-sm text-[var(--portal-dim)]">
            No declared turnout data for this election yet — accreditation figures appear once official LGA results are loaded.
          </div>
        )}
      </div>
    </div>
  )
}

export function MgmtOrders() {
  const queryClient = useQueryClient()
  const [title, setTitle] = useState('')
  const [directiveBody, setDirectiveBody] = useState('')
  const [priority, setPriority] = useState('OPERATIONAL_ORDER')
  const [commandLevel, setCommandLevel] = useState('STATE_HQ')
  const [targetScope, setTargetScope] = useState('nationwide')
  const [targetStateId, setTargetStateId] = useState<number | ''>('')
  const [notice, setNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const { data: statesData } = useQuery({
    queryKey: ['geo-states-list'],
    queryFn: () => apiJson<{ states?: { id: number; name: string }[] }>('/api/geography/states'),
    staleTime: 300_000,
  })

  const broadcast = useMutation({
    mutationFn: () =>
      apiJson('/api/coordination/directives', {
        method: 'POST',
        body: JSON.stringify({
          title,
          directiveBody,
          priority,
          commandLevel,
          targetScope,
          targetStateId: targetScope === 'state' && targetStateId !== '' ? targetStateId : null,
          requireAcknowledgment: true,
        }),
      }),
    onSuccess: () => {
      setNotice('Order broadcast to all targeted commands.')
      setError(null)
      setTitle('')
      setDirectiveBody('')
      queryClient.invalidateQueries({ queryKey: ['command-directives'] })
      setTimeout(() => setNotice(null), 5000)
    },
    onError: (e: Error) => {
      setError(e.message || 'Broadcast failed')
      setNotice(null)
    },
  })

  const input =
    'mt-1 w-full rounded-lg border border-[color:var(--portal-border)] bg-[var(--portal-input-bg)] px-3 py-2 text-[var(--portal-fg)]'
  const label = 'font-(--font-mono) text-[10px] uppercase text-[var(--portal-muted)]'

  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-(--font-syne) text-2xl font-bold text-[var(--portal-fg)]">Issue operational orders</h1>
        <p className="mt-1 text-sm text-[var(--portal-muted)]">
          Broadcast via the command directives channel · acknowledgment tracked in Directives hub
        </p>
      </header>
      <div className={`${card} space-y-4`}>
        {notice && (
          <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-300">{notice}</div>
        )}
        {error && (
          <div className="rounded-lg border border-[#EF4444]/40 bg-[#EF4444]/10 px-3 py-2 text-sm text-[#EF4444]">{error}</div>
        )}
        <label className="block text-[13px]">
          <span className={label}>Title</span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} className={input} placeholder="e.g. Secure all LGA collation centres" />
        </label>
        <div className="grid gap-4 sm:grid-cols-3">
          <label className="block text-[13px]">
            <span className={label}>Priority</span>
            <select value={priority} onChange={(e) => setPriority(e.target.value)} className={input}>
              <option value="FLASH_SIGNAL">FLASH_SIGNAL</option>
              <option value="OPERATIONAL_ORDER">OPERATIONAL_ORDER</option>
              <option value="SECURITY_DIRECTIVE">SECURITY_DIRECTIVE</option>
              <option value="STAND_DOWN">STAND_DOWN</option>
            </select>
          </label>
          <label className="block text-[13px]">
            <span className={label}>Command level</span>
            <select value={commandLevel} onChange={(e) => setCommandLevel(e.target.value)} className={input}>
              <option value="DPO">DPO</option>
              <option value="AREA_COMMAND">Area Command</option>
              <option value="STATE_HQ">State HQ</option>
              <option value="ZONAL_HQ">Zonal HQ</option>
              <option value="FHQ_IGP">Force HQ</option>
            </select>
          </label>
          <label className="block text-[13px]">
            <span className={label}>Target scope</span>
            <select
              value={targetScope}
              onChange={(e) => setTargetScope(e.target.value)}
              className={input}
            >
              <option value="nationwide">Nationwide</option>
              <option value="state">Single state</option>
            </select>
          </label>
        </div>
        {targetScope === 'state' && (
          <label className="block text-[13px]">
            <span className={label}>Target state</span>
            <select
              value={targetStateId}
              onChange={(e) => setTargetStateId(e.target.value === '' ? '' : Number(e.target.value))}
              className={input}
            >
              <option value="">Select state…</option>
              {(statesData?.states ?? []).map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </label>
        )}
        <label className="block text-[13px]">
          <span className={label}>Message</span>
          <textarea
            rows={4}
            value={directiveBody}
            onChange={(e) => setDirectiveBody(e.target.value)}
            className={input}
            placeholder="Operational order text…"
          />
        </label>
        <button
          type="button"
          disabled={!title.trim() || !directiveBody.trim() || broadcast.isPending}
          onClick={() => broadcast.mutate()}
          className="rounded-lg bg-[#d9b64a] px-4 py-2 text-sm font-semibold text-[#0a1510] disabled:opacity-50"
        >
          {broadcast.isPending ? 'Broadcasting…' : 'Broadcast order'}
        </button>
      </div>
    </div>
  )
}

const UNIT_STATUS: Record<SafetyOfficer['status'], { label: string; cls: string }> = {
  sos: { label: 'SOS', cls: 'bg-[#EF4444]/20 text-[#EF4444] border-[#EF4444]/40' },
  missed: { label: 'Missed check-in', cls: 'bg-[#F59E0B]/20 text-[#F59E0B] border-[#F59E0B]/40' },
  due: { label: 'Check-in due', cls: 'bg-[#3B82F6]/20 text-[#3B82F6] border-[#3B82F6]/40' },
  not_started: { label: 'Not started', cls: 'bg-slate-700/40 text-slate-300 border-slate-600/40' },
  ok: { label: 'OK', cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' },
}

export function MgmtUnits() {
  const { data, isLoading } = useQuery({
    queryKey: ['mgmt-safety-overview'],
    queryFn: () => apiJson<{ officers: SafetyOfficer[]; intervalMinutes: number }>('/api/safety/overview'),
    refetchInterval: 30_000,
  })
  const officers = data?.officers ?? []
  const flagged = officers.filter((o) => o.status === 'sos' || o.status === 'missed').length

  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-(--font-syne) text-2xl font-bold text-[var(--portal-fg)]">Field unit status</h1>
        <p className="mt-1 text-sm text-[var(--portal-muted)]">
          {data ? `${officers.length} officers · check-in every ${data.intervalMinutes}m · ${flagged} flagged` : 'Last report time · non-reporting flags'}
        </p>
      </header>
      <div className={card}>
        {isLoading ? (
          <div className="py-8 text-center text-sm text-[var(--portal-dim)]">Loading unit roster…</div>
        ) : officers.length === 0 ? (
          <div className="py-8 text-center text-sm text-[var(--portal-dim)]">No field officers provisioned yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead>
                <tr className="border-b border-[color:var(--portal-border)] font-(--font-mono) text-[10px] uppercase text-[var(--portal-muted)]">
                  <th className="py-2 pr-4">Officer</th>
                  <th className="py-2 pr-4">Post</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2 pr-4">Last check-in</th>
                  <th className="py-2 pr-4">Next due</th>
                  <th className="py-2">Battery</th>
                </tr>
              </thead>
              <tbody>
                {officers.map((o) => {
                  const s = UNIT_STATUS[o.status]
                  return (
                    <tr key={o.userId} className="border-b border-[color:var(--portal-border)]/60 last:border-0">
                      <td className="py-2.5 pr-4">
                        <div className="font-medium text-[var(--portal-fg)]">{o.name ?? o.username}</div>
                        <div className="font-(--font-mono) text-[11px] text-[var(--portal-dim)]">{o.serviceNumber ?? o.username}</div>
                      </td>
                      <td className="py-2.5 pr-4 text-[var(--portal-muted)]">{o.post ?? (`${o.lgaName ?? ''} ${o.stateName ?? ''}`.trim() || '—')}</td>
                      <td className="py-2.5 pr-4">
                        <span className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${s.cls}`}>{s.label}</span>
                      </td>
                      <td className="py-2.5 pr-4 text-[var(--portal-muted)]">{o.lastOkAt ? new Date(o.lastOkAt).toLocaleTimeString() : '—'}</td>
                      <td className="py-2.5 pr-4 text-[var(--portal-muted)]">{o.nextDueAt ? new Date(o.nextDueAt).toLocaleTimeString() : '—'}</td>
                      <td className="py-2.5 text-[var(--portal-muted)]">{o.batteryPct != null ? `${o.batteryPct}%` : '—'}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
