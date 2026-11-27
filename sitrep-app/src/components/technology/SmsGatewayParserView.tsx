import React from 'react'
import { useQuery } from '@tanstack/react-query'
import { apiJson } from '../../lib/api'

interface SmsInboundMessage {
  id: number
  sender_phone: string
  channel: 'SMS' | 'USSD' | 'RADIO_PACKET'
  raw_message: string
  parsed_command: string | null
  parsed_pu_code: string | null
  parsed_payload: Record<string, any>
  parsing_status: 'pending' | 'parsed' | 'malformed' | 'processed' | 'rejected'
  created_at: string
}

export const SmsGatewayParserView: React.FC<{ electionSlug?: string }> = () => {
  // 1. Fetch Inbound Queue
  const { data, isLoading } = useQuery({
    queryKey: ['sms-gateway-queue'],
    queryFn: async () => {
      return apiJson<{
        summary: {
          totalReceived: number
          smsCount: number
          ussdCount: number
          processed: number
          malformed: number
        }
        messages: SmsInboundMessage[]
      }>('/api/technology/sms-gateway/queue')
    },
    refetchInterval: 10000,
  })

  const messages: SmsInboundMessage[] = data?.messages || []
  const summary = data?.summary || {
    totalReceived: messages.length,
    smsCount: messages.filter((m) => m.channel === 'SMS').length,
    ussdCount: messages.filter((m) => m.channel === 'USSD').length,
    processed: messages.filter((m) => m.parsing_status === 'processed').length,
    malformed: messages.filter((m) => m.parsing_status === 'malformed').length,
  }

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="relative overflow-hidden rounded-2xl border border-slate-700/60 bg-gradient-to-br from-slate-900 via-sky-950/30 to-slate-900 p-6 shadow-xl backdrop-blur-md">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-sky-500/20 text-sky-400 ring-1 ring-sky-500/40 shadow-inner text-2xl font-bold">
              ✉
            </div>
            <div>
              <h2 className="text-xl font-bold tracking-tight text-white flex items-center gap-2">
                Low-Bandwidth SMS & USSD Ingestion Bridge
                <span className="rounded-full bg-sky-500/20 px-2.5 py-0.5 text-xs font-semibold text-sky-300 border border-sky-500/30">
                  Phase 5
                </span>
              </h2>
              <p className="text-sm text-slate-400 mt-0.5">
                Zero-internet offline fallback: automated parsing of encrypted SMS, USSD sessions, and emergency shortcodes
              </p>
            </div>
          </div>
        </div>

        {/* Metrics Grid */}
        <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 gap-4 border-t border-slate-800/80 pt-5">
          <div className="rounded-xl border border-slate-800 bg-slate-950/40 p-3.5">
            <span className="text-xs font-medium text-slate-400 flex items-center gap-1.5">
              <span>✉</span>
              Total Fallback Ingested
            </span>
            <div className="mt-1 text-2xl font-bold text-white tracking-tight">
              {summary.totalReceived} Messages
            </div>
          </div>
          <div className="rounded-xl border border-sky-900/30 bg-sky-950/20 p-3.5">
            <span className="text-xs font-medium text-sky-300 flex items-center gap-1.5">
              <span>📱</span>
              SMS Cellular Transmissions
            </span>
            <div className="mt-1 text-2xl font-bold text-sky-200 tracking-tight">
              {summary.smsCount} SMS
            </div>
          </div>
          <div className="rounded-xl border border-emerald-900/30 bg-emerald-950/20 p-3.5">
            <span className="text-xs font-medium text-emerald-300 flex items-center gap-1.5">
              <span>✓</span>
              Parsed & Dispatched
            </span>
            <div className="mt-1 text-2xl font-bold text-emerald-200 tracking-tight">
              {summary.processed} Valid
            </div>
          </div>
          <div className="rounded-xl border border-purple-900/30 bg-purple-950/20 p-3.5">
            <span className="text-xs font-medium text-purple-300 flex items-center gap-1.5">
              <span>⚡</span>
              USSD Shortcode Sessions
            </span>
            <div className="mt-1 text-2xl font-bold text-purple-200 tracking-tight">
              {summary.ussdCount} Sessions
            </div>
          </div>
        </div>
      </div>

      {/* Inbound Queue Logs */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 shadow-lg backdrop-blur-md space-y-4">
        <h3 className="text-base font-semibold text-white flex items-center gap-2 border-b border-slate-800 pb-3">
          <span>📋</span>
          Ingested SMS & USSD Queue Log
        </h3>

        {isLoading ? (
          <div className="py-12 text-center text-slate-400 text-sm">Loading low-bandwidth inbound logs...</div>
        ) : messages.length === 0 ? (
          <div className="py-12 text-center text-slate-500 text-sm">
            No inbound SMS or USSD messages in queue.
          </div>
        ) : (
          <div className="space-y-3">
            {messages.map((msg) => {
              const isSOS = msg.parsed_command === 'SOS'
              const isProcessed = msg.parsing_status === 'processed'

              return (
                <div
                  key={msg.id}
                  className={`rounded-xl border p-4 transition-all space-y-2 ${
                    isSOS
                      ? 'border-rose-500/50 bg-rose-950/20'
                      : 'border-slate-800 bg-slate-950/60'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span className="rounded-md bg-slate-800 px-2 py-0.5 text-xs font-bold text-sky-400 font-mono">
                        {msg.channel}
                      </span>
                      <span className="font-mono text-xs font-bold text-slate-300">
                        {msg.sender_phone}
                      </span>
                      {msg.parsed_command && (
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                            isSOS
                              ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                              : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                          }`}
                        >
                          Command: {msg.parsed_command}
                        </span>
                      )}
                      {msg.parsed_pu_code && (
                        <span className="text-xs text-slate-400">
                          PU: <strong className="text-white font-mono">{msg.parsed_pu_code}</strong>
                        </span>
                      )}
                    </div>

                    <span className="text-xs text-slate-500 font-mono">
                      {new Date(msg.created_at).toLocaleTimeString()}
                    </span>
                  </div>

                  <div className="rounded-lg bg-slate-900 border border-slate-800 p-2.5 font-mono text-xs text-slate-200">
                    {msg.raw_message}
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1">
                    <span>
                      Parsing Status:{' '}
                      <strong className={isProcessed ? 'text-emerald-400' : 'text-amber-400'}>
                        {msg.parsing_status.toUpperCase()}
                      </strong>
                    </span>
                    <span className="font-mono text-slate-500">
                      Payload: {JSON.stringify(msg.parsed_payload)}
                    </span>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
