import { neon } from '@neondatabase/serverless';
import {
  getShortUserAgent,
  hashClientIp,
  jsonResponse,
  validateVaultEnvelope,
  verifyBearerToken,
} from './_lib/auth';

const RATE_LIMIT_MAX_ATTEMPTS = 60;
const RATE_LIMIT_WINDOW_SECONDS = 60;
const RATE_LIMIT_BLOCK_SECONDS = 300;

function getSql() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error('DATABASE_URL is not configured.');
  }
  return neon(url);
}

async function checkRateLimit(sql: ReturnType<typeof neon>, ipHash: string): Promise<boolean> {
  const bucketKey = `vault_api:${ipHash}`;
  const rows = await sql`
    SELECT attempt_count, window_start, blocked_until
    FROM api_rate_limits
    WHERE bucket_key = ${bucketKey}
  `;

  const now = new Date();
  if (rows.length === 0) {
    await sql`
      INSERT INTO api_rate_limits (bucket_key, attempt_count, window_start, blocked_until)
      VALUES (${bucketKey}, 1, ${now.toISOString()}, NULL)
    `;
    return true;
  }

  const row = rows[0] as { attempt_count: number; window_start: string; blocked_until: string | null };
  if (row.blocked_until && new Date(row.blocked_until) > now) {
    return false;
  }

  const elapsedSec = (now.getTime() - new Date(row.window_start).getTime()) / 1000;
  if (elapsedSec > RATE_LIMIT_WINDOW_SECONDS) {
    await sql`
      UPDATE api_rate_limits
      SET attempt_count = 1, window_start = ${now.toISOString()}, blocked_until = NULL
      WHERE bucket_key = ${bucketKey}
    `;
    return true;
  }

  const nextCount = row.attempt_count + 1;
  const blockedUntil =
    nextCount > RATE_LIMIT_MAX_ATTEMPTS
      ? new Date(now.getTime() + RATE_LIMIT_BLOCK_SECONDS * 1000).toISOString()
      : null;

  await sql`
    UPDATE api_rate_limits
    SET attempt_count = ${nextCount}, blocked_until = ${blockedUntil}
    WHERE bucket_key = ${bucketKey}
  `;

  return nextCount <= RATE_LIMIT_MAX_ATTEMPTS;
}

export async function GET(request: Request): Promise<Response> {
  if (!process.env.DATABASE_URL) {
    return jsonResponse({ error: 'DATABASE_URL is not configured.' }, 503);
  }

  const ipHash = hashClientIp(request);
  const ua = getShortUserAgent(request);
  const sql = getSql();

  const allowed = await checkRateLimit(sql, ipHash);
  if (!allowed) {
    return jsonResponse({ error: 'Too many requests. Try again later.' }, 429);
  }

  const auth = verifyBearerToken(request);
  if (!auth.ok) {
    await sql`
      INSERT INTO vault_audit_events (event_type, severity, ip_hash, user_agent, detail)
      VALUES ('api_auth_failed', 'warning', ${ipHash}, ${ua}, ${auth.error})
    `;
    return jsonResponse({ error: auth.error }, auth.status);
  }

  const url = new URL(request.url);
  const vaultId = url.searchParams.get('vaultId');

  const rows = vaultId
    ? await sql`
        SELECT vault_id, envelope_json, revision, ciphertext_bytes, updated_at
        FROM vaults
        WHERE vault_id = ${vaultId}
        LIMIT 1
      `
    : await sql`
        SELECT vault_id, envelope_json, revision, ciphertext_bytes, updated_at
        FROM vaults
        ORDER BY updated_at DESC
        LIMIT 1
      `;

  if (rows.length === 0) {
    return jsonResponse({ error: 'No encrypted vault found.' }, 404);
  }

  const row = rows[0] as {
    vault_id: string;
    envelope_json: unknown;
    revision: string | number;
    ciphertext_bytes: number;
    updated_at: string;
  };

  await sql`
    INSERT INTO vault_audit_events (vault_id, event_type, severity, ip_hash, user_agent, detail)
    VALUES (${row.vault_id}, 'vault_fetched', 'info', ${ipHash}, ${ua}, 'Encrypted envelope retrieved.')
  `;

  return jsonResponse({
    vaultId: row.vault_id,
    envelope: row.envelope_json,
    revision: Number(row.revision),
    ciphertextBytes: row.ciphertext_bytes,
    updatedAt: row.updated_at,
  });
}

export async function PUT(request: Request): Promise<Response> {
  if (!process.env.DATABASE_URL) {
    return jsonResponse({ error: 'DATABASE_URL is not configured.' }, 503);
  }

  const ipHash = hashClientIp(request);
  const ua = getShortUserAgent(request);
  const sql = getSql();

  const allowed = await checkRateLimit(sql, ipHash);
  if (!allowed) {
    return jsonResponse({ error: 'Too many requests. Try again later.' }, 429);
  }

  const auth = verifyBearerToken(request);
  if (!auth.ok) {
    await sql`
      INSERT INTO vault_audit_events (vault_id, event_type, severity, ip_hash, user_agent, detail)
      VALUES ('unknown', 'api_auth_failed', 'warning', ${ipHash}, ${ua}, ${auth.error})
    `;
    return jsonResponse({ error: auth.error }, auth.status);
  }

  let body: { envelope?: unknown; expectedRevision?: number; createSnapshot?: boolean };
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: 'Invalid JSON request body.' }, 400);
  }

  const validated = validateVaultEnvelope(body?.envelope);
  if (!validated.ok) {
    return jsonResponse({ error: validated.error }, 400);
  }

  const { envelope, bytes } = validated;
  const existing = await sql`
    SELECT revision FROM vaults WHERE vault_id = ${envelope.vaultId} LIMIT 1
  `;

  if (existing.length === 0) {
    const inserted = await sql`
      INSERT INTO vaults (
        vault_id, version, cipher, kdf, iterations, key_fingerprint,
        totp_enabled, envelope_json, ciphertext_bytes, revision
      ) VALUES (
        ${envelope.vaultId}, ${envelope.version}, ${envelope.cipher}, ${envelope.kdf},
        ${envelope.iterations}, ${envelope.keyFingerprint}, ${envelope.totpEnabled},
        ${JSON.stringify(envelope)}::jsonb, ${bytes}, 1
      )
      RETURNING revision, updated_at
    `;

    await sql`
      INSERT INTO vault_audit_events (vault_id, event_type, severity, ip_hash, user_agent, detail)
      VALUES (${envelope.vaultId}, 'vault_created', 'info', ${ipHash}, ${ua}, 'Initial encrypted vault stored.')
    `;

    return jsonResponse(
      { ok: true, vaultId: envelope.vaultId, revision: Number(inserted[0].revision), updatedAt: inserted[0].updated_at },
      201
    );
  }

  const currentRevision = Number(existing[0].revision);
  if (typeof body.expectedRevision === 'number' && body.expectedRevision !== currentRevision) {
    return jsonResponse(
      { error: 'Revision conflict. Another device updated this vault first.', currentRevision },
      409
    );
  }

  const updated = await sql`
    UPDATE vaults
    SET
      version = ${envelope.version},
      cipher = ${envelope.cipher},
      kdf = ${envelope.kdf},
      iterations = ${envelope.iterations},
      key_fingerprint = ${envelope.keyFingerprint},
      totp_enabled = ${envelope.totpEnabled},
      envelope_json = ${JSON.stringify(envelope)}::jsonb,
      ciphertext_bytes = ${bytes},
      revision = revision + 1
    WHERE vault_id = ${envelope.vaultId}
    RETURNING revision, updated_at
  `;

  const nextRevision = Number(updated[0].revision);

  if (body.createSnapshot) {
    await sql`
      INSERT INTO vault_backups (vault_id, revision, key_fingerprint, envelope_json, ciphertext_bytes, reason)
      VALUES (
        ${envelope.vaultId}, ${nextRevision}, ${envelope.keyFingerprint},
        ${JSON.stringify(envelope)}::jsonb, ${bytes}, 'client_snapshot'
      )
    `;
  }

  await sql`
    INSERT INTO vault_audit_events (vault_id, event_type, severity, ip_hash, user_agent, detail)
    VALUES (${envelope.vaultId}, 'vault_updated', 'info', ${ipHash}, ${ua}, ${`Updated to revision ${nextRevision} (${bytes} bytes).`})
  `;

  return jsonResponse({
    ok: true,
    vaultId: envelope.vaultId,
    revision: nextRevision,
    updatedAt: updated[0].updated_at,
  });
}
