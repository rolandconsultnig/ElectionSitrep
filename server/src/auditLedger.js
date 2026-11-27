import { createHash } from 'node:crypto'

const ZERO_HASH = '0'.repeat(64)

/**
 * Appends a SHA-256-chained block to cryptographic_audit_ledger. Writers are
 * serialized with a transaction-scoped advisory lock so concurrent appends
 * can never fork the chain.
 */
export async function appendAuditLedgerBlock(
  pool,
  { eventType, actorId = null, actorUsername = null, actorRole = null, payloadSummary = {} },
) {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    await client.query(`SELECT pg_advisory_xact_lock(hashtext('cryptographic_audit_ledger'))`)
    const tip = await client.query(
      `SELECT block_index, current_block_hash FROM cryptographic_audit_ledger ORDER BY block_index DESC LIMIT 1`,
    )
    const blockIndex = tip.rows.length ? Number(tip.rows[0].block_index) + 1 : 1
    const previousHash = tip.rows[0]?.current_block_hash ?? ZERO_HASH
    const createdAt = new Date()
    const hashInput = [
      previousHash,
      blockIndex,
      eventType,
      actorId ?? '',
      JSON.stringify(payloadSummary ?? {}),
      createdAt.toISOString(),
    ].join(':')
    const currentHash = createHash('sha256').update(hashInput).digest('hex')
    const { rows } = await client.query(
      `INSERT INTO cryptographic_audit_ledger
         (block_index, previous_block_hash, current_block_hash, event_type, actor_id, actor_username, actor_role, payload_summary, tamper_seal_valid, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, true, $9)
       RETURNING *`,
      [
        blockIndex,
        previousHash,
        currentHash,
        String(eventType).slice(0, 48),
        actorId,
        actorUsername,
        actorRole,
        JSON.stringify(payloadSummary ?? {}),
        createdAt,
      ],
    )
    await client.query('COMMIT')
    return rows[0]
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {})
    throw e
  } finally {
    client.release()
  }
}

/** Fire-and-forget append — never throws into the caller's request path. */
export function appendAuditLedgerBlockSafe(pool, entry) {
  appendAuditLedgerBlock(pool, entry).catch((e) => console.error('[audit-ledger] append failed:', e))
}
