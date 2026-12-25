import crypto from 'node:crypto';

export const MAX_ENVELOPE_BYTES = 5 * 1024 * 1024; // 5 MB hard cap
export const MIN_PBKDF2_ITERATIONS = 600_000;

export interface IncomingVaultEnvelope {
  version: number;
  vaultId: string;
  cipher: string;
  kdf: string;
  iterations: number;
  createdAt?: string;
  updatedAt?: string;
  keyFingerprint: string;
  totpEnabled: boolean;
  passphraseWrap: { salt: string; iv: string; ciphertext: string };
  recoveryWrap: { salt: string; iv: string; ciphertext: string };
  payload: { iv: string; ciphertext: string };
}

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store, no-cache, must-revalidate, private',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
    },
  });
}

export function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export function hashClientIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for') || '';
  const ip = forwarded.split(',')[0]?.trim() || 'unknown';
  const salt = process.env.AUDIT_IP_SALT || process.env.VAULT_API_TOKEN || 'lankalife-ip-salt';
  return sha256Hex(`${salt}:${ip}`).slice(0, 32);
}

export function getShortUserAgent(request: Request): string {
  return (request.headers.get('user-agent') || 'unknown').slice(0, 120);
}

export function verifyBearerToken(request: Request): { ok: true } | { ok: false; status: number; error: string } {
  const expected = process.env.VAULT_API_TOKEN;
  if (!expected || expected.length < 16) {
    return { ok: false, status: 503, error: 'Server auth is not configured (set VAULT_API_TOKEN in Vercel).' };
  }

  const header = request.headers.get('authorization') || '';
  if (!header.startsWith('Bearer ')) {
    return { ok: false, status: 401, error: 'Missing Bearer authorization token.' };
  }

  const provided = header.slice('Bearer '.length).trim();
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');

  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { ok: false, status: 401, error: 'Invalid authorization token.' };
  }

  return { ok: true };
}

function isNonEmptyString(value: unknown, maxLen = 4_000_000): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= maxLen;
}

export function validateVaultEnvelope(raw: unknown): {
  ok: true;
  envelope: IncomingVaultEnvelope;
  bytes: number;
} | {
  ok: false;
  error: string;
} {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Envelope must be a JSON object.' };
  }

  const serialized = JSON.stringify(raw);
  const bytes = Buffer.byteLength(serialized, 'utf8');
  if (bytes <= 0 || bytes > MAX_ENVELOPE_BYTES) {
    return { ok: false, error: `Envelope size exceeds ${MAX_ENVELOPE_BYTES} bytes.` };
  }

  const e = raw as Partial<IncomingVaultEnvelope>;
  if (e.version !== 2) return { ok: false, error: 'Unsupported vault envelope version.' };
  if (e.cipher !== 'AES-256-GCM') return { ok: false, error: 'Only AES-256-GCM envelopes are accepted.' };
  if (e.kdf !== 'PBKDF2-SHA256') return { ok: false, error: 'Only PBKDF2-SHA256 KDF is accepted.' };
  if (typeof e.iterations !== 'number' || e.iterations < MIN_PBKDF2_ITERATIONS) {
    return { ok: false, error: `PBKDF2 iterations must be >= ${MIN_PBKDF2_ITERATIONS}.` };
  }
  if (!isNonEmptyString(e.vaultId, 128) || !/^[a-f0-9]+$/i.test(e.vaultId)) {
    return { ok: false, error: 'Invalid vaultId format.' };
  }
  if (!isNonEmptyString(e.keyFingerprint, 64)) {
    return { ok: false, error: 'Missing keyFingerprint.' };
  }
  if (typeof e.totpEnabled !== 'boolean') {
    return { ok: false, error: 'Missing totpEnabled boolean.' };
  }
  if (
    !e.passphraseWrap ||
    !isNonEmptyString(e.passphraseWrap.salt, 512) ||
    !isNonEmptyString(e.passphraseWrap.iv, 512) ||
    !isNonEmptyString(e.passphraseWrap.ciphertext, 4096)
  ) {
    return { ok: false, error: 'Invalid passphraseWrap object.' };
  }
  if (
    !e.recoveryWrap ||
    !isNonEmptyString(e.recoveryWrap.salt, 512) ||
    !isNonEmptyString(e.recoveryWrap.iv, 512) ||
    !isNonEmptyString(e.recoveryWrap.ciphertext, 4096)
  ) {
    return { ok: false, error: 'Invalid recoveryWrap object.' };
  }
  if (
    !e.payload ||
    !isNonEmptyString(e.payload.iv, 512) ||
    !isNonEmptyString(e.payload.ciphertext, MAX_ENVELOPE_BYTES)
  ) {
    return { ok: false, error: 'Invalid encrypted payload blob.' };
  }

  return { ok: true, envelope: e as IncomingVaultEnvelope, bytes };
}
