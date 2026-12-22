import { AppData, SecurityConfig, VaultPayload, VaultSecurityState } from '../types';

export const VAULT_STORAGE_KEY = 'lankalife_vault_v2';
export const LOCKOUT_STORAGE_KEY = 'lankalife_auth_guard_v1';
export const LEGACY_STORAGE_KEY = 'lankalife_tracker_data_v1';

export const VAULT_VERSION = 2;
export const PBKDF2_ITERATIONS = 600_000; // OWASP recommended minimum for PBKDF2-HMAC-SHA256
export const BACKUP_FORMAT = 'lankalife-encrypted-vault';

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const RECOVERY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // Excludes ambiguous 0, O, 1, I

export const DEFAULT_SECURITY_CONFIG: SecurityConfig = {
  autoLockMinutes: 5,
  lockOnTabHide: false,
  blurOnWindowBlur: true,
  defaultPrivacyMask: false,
  maxFailedAttemptsBeforeWipe: 0, // Disabled by default for safety
};

export interface WrappedKey {
  salt: string;
  iv: string;
  ciphertext: string;
}

export interface EncryptedBlob {
  iv: string;
  ciphertext: string;
}

export interface VaultEnvelope {
  version: typeof VAULT_VERSION;
  vaultId: string;
  cipher: 'AES-256-GCM';
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  createdAt: string;
  updatedAt: string;
  keyFingerprint: string;
  totpEnabled: boolean;
  passphraseWrap: WrappedKey;
  recoveryWrap: WrappedKey;
  payload: EncryptedBlob;
}

export interface EncryptedBackupEnvelope {
  format: typeof BACKUP_FORMAT;
  version: 2;
  cipher: 'AES-256-GCM';
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  exportedAt: string;
  salt: string;
  iv: string;
  ciphertext: string;
}

export interface LockoutState {
  failedAttempts: number;
  lockedUntil: number; // epoch ms
  lastFailedAt: number | null;
  maxAttemptsBeforeWipe: number; // mirrored only when explicitly enabled by user
}

export interface StorageAuditResult {
  clean: boolean;
  totalKeys: number;
  vaultBytes: number;
  legacyPresent: boolean;
  flaggedKeys: string[];
  checkedAt: string;
}

export interface PassphraseAnalysis {
  score: number; // 0..100
  entropyBits: number;
  label: 'Weak' | 'Fair' | 'Strong' | 'Fortress';
  crackTime: string;
  checks: {
    length: boolean;
    upper: boolean;
    lower: boolean;
    number: boolean;
    symbol: boolean;
    noCommon: boolean;
  };
}

const COMMON_WEAK_PATTERNS = [
  'password',
  '123456',
  'qwerty',
  'admin',
  'lanka',
  'letmein',
  'welcome',
  'monkey',
  'abc123',
  'iloveyou',
  'pass123',
  '000000',
];

function getSubtle(): SubtleCrypto {
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    throw new Error('Web Crypto API is unavailable. Open this app over HTTPS or localhost.');
  }
  return crypto.subtle;
}

function toArrayBuffer(u8: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(u8.byteLength);
  copy.set(u8);
  return copy.buffer;
}

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

export function randomBytes(length: number): Uint8Array {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return bytes;
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function sha256Hex(input: string): Promise<string> {
  const digest = await getSubtle().digest('SHA-256', toArrayBuffer(textEncoder.encode(input)));
  return bytesToHex(new Uint8Array(digest));
}

export function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function formatFingerprint(hex: string): string {
  return hex.slice(0, 16).toUpperCase().match(/.{1,4}/g)?.join(':') || hex.slice(0, 16).toUpperCase();
}

export function zeroBytes(bytes: Uint8Array | null): void {
  if (bytes) bytes.fill(0);
}

async function deriveKEK(
  secret: string,
  salt: Uint8Array,
  iterations: number = PBKDF2_ITERATIONS
): Promise<CryptoKey> {
  const subtle = getSubtle();
  const baseKey = await subtle.importKey(
    'raw',
    toArrayBuffer(textEncoder.encode(secret)),
    'PBKDF2',
    false,
    ['deriveKey']
  );

  return subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: toArrayBuffer(salt),
      iterations,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

async function importDEK(dekBytes: Uint8Array): Promise<CryptoKey> {
  return getSubtle().importKey('raw', toArrayBuffer(dekBytes), { name: 'AES-GCM' }, false, [
    'encrypt',
    'decrypt',
  ]);
}

function makeAAD(vaultId: string, purpose: 'passphrase' | 'recovery' | 'payload' | 'backup'): Uint8Array {
  return textEncoder.encode(`LankaLifeVault:v${VAULT_VERSION}:${vaultId}:${purpose}`);
}

export async function wrapDEK(
  dekBytes: Uint8Array,
  secret: string,
  vaultId: string,
  purpose: 'passphrase' | 'recovery',
  iterations: number = PBKDF2_ITERATIONS
): Promise<WrappedKey> {
  const salt = randomBytes(32); // 256-bit salt
  const iv = randomBytes(12); // 96-bit GCM nonce
  const kek = await deriveKEK(secret, salt, iterations);
  const cipherBuf = await getSubtle().encrypt(
    {
      name: 'AES-GCM',
      iv: toArrayBuffer(iv),
      additionalData: toArrayBuffer(makeAAD(vaultId, purpose)),
    },
    kek,
    toArrayBuffer(dekBytes)
  );
  return {
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(new Uint8Array(cipherBuf)),
  };
}

export async function unwrapDEK(
  wrapped: WrappedKey,
  secret: string,
  vaultId: string,
  purpose: 'passphrase' | 'recovery',
  iterations: number = PBKDF2_ITERATIONS
): Promise<Uint8Array> {
  const salt = base64ToBytes(wrapped.salt);
  const iv = base64ToBytes(wrapped.iv);
  const ciphertext = base64ToBytes(wrapped.ciphertext);
  const kek = await deriveKEK(secret, salt, iterations);
  const plainBuf = await getSubtle().decrypt(
    {
      name: 'AES-GCM',
      iv: toArrayBuffer(iv),
      additionalData: toArrayBuffer(makeAAD(vaultId, purpose)),
    },
    kek,
    toArrayBuffer(ciphertext)
  );
  return new Uint8Array(plainBuf);
}

export async function encryptPayload(
  payload: VaultPayload,
  dekBytes: Uint8Array,
  vaultId: string
): Promise<EncryptedBlob> {
  const iv = randomBytes(12);
  const dekKey = await importDEK(dekBytes);
  const plaintext = textEncoder.encode(JSON.stringify(payload));
  try {
    const cipherBuf = await getSubtle().encrypt(
      {
        name: 'AES-GCM',
        iv: toArrayBuffer(iv),
        additionalData: toArrayBuffer(makeAAD(vaultId, 'payload')),
      },
      dekKey,
      toArrayBuffer(plaintext)
    );
    return {
      iv: bytesToBase64(iv),
      ciphertext: bytesToBase64(new Uint8Array(cipherBuf)),
    };
  } finally {
    zeroBytes(plaintext);
  }
}

export async function decryptPayload(
  blob: EncryptedBlob,
  dekBytes: Uint8Array,
  vaultId: string
): Promise<VaultPayload> {
  const iv = base64ToBytes(blob.iv);
  const ciphertext = base64ToBytes(blob.ciphertext);
  const dekKey = await importDEK(dekBytes);
  const plainBuf = await getSubtle().decrypt(
    {
      name: 'AES-GCM',
      iv: toArrayBuffer(iv),
      additionalData: toArrayBuffer(makeAAD(vaultId, 'payload')),
    },
    dekKey,
    toArrayBuffer(ciphertext)
  );
  const plainBytes = new Uint8Array(plainBuf);
  try {
    const decoded = textDecoder.decode(plainBytes);
    const parsed = JSON.parse(decoded) as VaultPayload;
    if (!parsed || !parsed.data || !parsed.security) {
      throw new Error('Decrypted payload schema mismatch.');
    }
    return parsed;
  } finally {
    zeroBytes(plainBytes);
  }
}

// ============================================================
// Recovery Key & Passphrase Generation / Strength Analysis
// ============================================================

export function generateRecoveryKey(): string {
  // 40 characters from 32-char unambiguous alphabet = 200 bits of entropy
  const bytes = randomBytes(40);
  const chars: string[] = [];
  for (let i = 0; i < 40; i++) {
    chars.push(RECOVERY_ALPHABET[bytes[i] & 31]);
  }
  return chars.join('').match(/.{1,5}/g)!.join('-');
}

export function normalizeRecoveryKey(input: string): string {
  return input.replace(/[\s-]/g, '').toUpperCase();
}

export function generateStrongPassphrase(length: number = 22): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const symbols = '!@#$%^&*-_=+?';
  const all = upper + lower + digits + symbols;

  // Pick one guaranteed char from each class using CSPRNG rejection sampling
  const pick = (pool: string) => {
    const max = Math.floor(256 / pool.length) * pool.length;
    let byte = 0;
    do {
      byte = randomBytes(1)[0];
    } while (byte >= max);
    return pool[byte % pool.length];
  };

  const out: string[] = [pick(upper), pick(lower), pick(digits), pick(symbols)];
  while (out.length < length) {
    out.push(pick(all));
  }

  // Fisher-Yates shuffle with CSPRNG
  for (let i = out.length - 1; i > 0; i--) {
    const max = Math.floor(256 / (i + 1)) * (i + 1);
    let r = 0;
    do {
      r = randomBytes(1)[0];
    } while (r >= max);
    const j = r % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out.join('');
}

export function analyzePassphrase(pw: string): PassphraseAnalysis {
  const lowerPw = pw.toLowerCase();
  const checks = {
    length: pw.length >= 12,
    upper: /[A-Z]/.test(pw),
    lower: /[a-z]/.test(pw),
    number: /[0-9]/.test(pw),
    symbol: /[^A-Za-z0-9]/.test(pw),
    noCommon: pw.length > 0 && !COMMON_WEAK_PATTERNS.some((p) => lowerPw.includes(p)),
  };

  let charset = 0;
  if (checks.lower) charset += 26;
  if (checks.upper) charset += 26;
  if (checks.number) charset += 10;
  if (checks.symbol) charset += 32;

  const uniqueChars = new Set(pw).size;
  const repeatPenalty = pw.length > 0 ? Math.min(1, uniqueChars / Math.min(pw.length, 16)) : 0;
  let entropyBits = charset > 0 ? Math.round(pw.length * Math.log2(charset) * (0.6 + 0.4 * repeatPenalty)) : 0;
  if (!checks.noCommon) entropyBits = Math.max(0, Math.round(entropyBits * 0.45));

  const score = Math.min(100, Math.round((entropyBits / 100) * 100));

  let label: PassphraseAnalysis['label'] = 'Weak';
  if (entropyBits >= 90 && checks.length) label = 'Fortress';
  else if (entropyBits >= 65 && checks.length) label = 'Strong';
  else if (entropyBits >= 42) label = 'Fair';

  let crackTime = 'Instant';
  if (entropyBits >= 110) crackTime = 'Billions of years';
  else if (entropyBits >= 85) crackTime = 'Millions of years';
  else if (entropyBits >= 68) crackTime = 'Centuries';
  else if (entropyBits >= 52) crackTime = 'Years';
  else if (entropyBits >= 40) crackTime = 'Days to months';
  else if (entropyBits >= 28) crackTime = 'Minutes to hours';

  return { score, entropyBits, label, crackTime, checks };
}

// ============================================================
// RFC 6238 TOTP 2FA (Native Web Crypto HMAC-SHA1)
// ============================================================

export function base32Encode(bytes: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let output = '';
  for (let i = 0; i < bytes.length; i++) {
    value = (value << 8) | bytes[i];
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

export function base32Decode(input: string): Uint8Array {
  const clean = input.replace(/[\s=-]/g, '').toUpperCase();
  let bits = 0;
  let value = 0;
  const output: number[] = [];
  for (let i = 0; i < clean.length; i++) {
    const idx = BASE32_ALPHABET.indexOf(clean[i]);
    if (idx === -1) throw new Error('Invalid Base32 character in 2FA secret.');
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      output.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return new Uint8Array(output);
}

export function generateTotpSecret(): string {
  return base32Encode(randomBytes(20)); // 160-bit secret
}

export function formatTotpSecret(secret: string): string {
  return secret.replace(/\s+/g, '').match(/.{1,4}/g)?.join(' ') || secret;
}

export function buildOtpAuthUri(secret: string, label: string = 'Owner', issuer: string = 'LankaLife Vault'): string {
  const encodedIssuer = encodeURIComponent(issuer);
  const encodedLabel = encodeURIComponent(`${issuer}:${label}`);
  return `otpauth://totp/${encodedLabel}?secret=${secret}&issuer=${encodedIssuer}&algorithm=SHA1&digits=6&period=30`;
}

export async function generateTotpCode(secret: string, timeMs: number = Date.now(), periodSec = 30): Promise<string> {
  const keyBytes = base32Decode(secret);
  const counter = Math.floor(timeMs / 1000 / periodSec);
  const counterBuf = new ArrayBuffer(8);
  const view = new DataView(counterBuf);
  view.setUint32(0, Math.floor(counter / 0x100000000), false);
  view.setUint32(4, counter >>> 0, false);

  const key = await getSubtle().importKey(
    'raw',
    toArrayBuffer(keyBytes),
    { name: 'HMAC', hash: 'SHA-1' },
    false,
    ['sign']
  );

  const hmac = new Uint8Array(await getSubtle().sign('HMAC', key, counterBuf));
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(binary % 1_000_000).padStart(6, '0');
}

export async function verifyTotpCode(secret: string, code: string, windowSteps: number = 1): Promise<boolean> {
  const normalized = code.replace(/\D/g, '');
  if (normalized.length !== 6) return false;
  const now = Date.now();
  let match = false;
  for (let offset = -windowSteps; offset <= windowSteps; offset++) {
    const candidate = await generateTotpCode(secret, now + offset * 30_000);
    if (constantTimeEqual(candidate, normalized)) {
      match = true;
    }
  }
  return match;
}

// ============================================================
// Vault Persistence (localStorage)
// ============================================================

export function readVaultEnvelope(): VaultEnvelope | null {
  try {
    const raw = localStorage.getItem(VAULT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<VaultEnvelope>;
    if (
      parsed.version !== VAULT_VERSION ||
      parsed.cipher !== 'AES-256-GCM' ||
      parsed.kdf !== 'PBKDF2-SHA256' ||
      !parsed.vaultId ||
      !parsed.passphraseWrap ||
      !parsed.recoveryWrap ||
      !parsed.payload
    ) {
      throw new Error('Vault envelope integrity check failed: unrecognized format.');
    }
    return parsed as VaultEnvelope;
  } catch (err) {
    console.error('Vault envelope read error:', err);
    throw err;
  }
}

export function writeVaultEnvelope(envelope: VaultEnvelope): void {
  localStorage.setItem(VAULT_STORAGE_KEY, JSON.stringify(envelope));
}

export function getVaultCiphertextBytes(): number {
  const raw = localStorage.getItem(VAULT_STORAGE_KEY);
  return raw ? raw.length : 0;
}

export async function createNewVault(
  passphrase: string,
  initialData: AppData,
  options?: {
    totpSecret?: string | null;
    config?: Partial<SecurityConfig>;
    migratedLegacy?: boolean;
  }
): Promise<{ envelope: VaultEnvelope; dek: Uint8Array; recoveryKey: string; payload: VaultPayload }> {
  const vaultId = bytesToHex(randomBytes(16));
  const dek = randomBytes(32); // 256-bit random DEK
  const recoveryKey = generateRecoveryKey();
  const normalizedRecovery = normalizeRecoveryKey(recoveryKey);
  const now = new Date().toISOString();

  const [passphraseWrap, recoveryWrap] = await Promise.all([
    wrapDEK(dek, passphrase, vaultId, 'passphrase', PBKDF2_ITERATIONS),
    wrapDEK(dek, normalizedRecovery, vaultId, 'recovery', PBKDF2_ITERATIONS),
  ]);

  const fingerprintHash = await sha256Hex(`${vaultId}:${passphraseWrap.salt}`);
  const keyFingerprint = formatFingerprint(fingerprintHash);

  const auditLog: VaultSecurityState['auditLog'] = [
    {
      id: bytesToHex(randomBytes(6)),
      timestamp: now,
      action: 'vault_created',
      severity: 'info',
      detail: 'AES-256-GCM vault initialized with PBKDF2-SHA256 (600,000 iterations).',
    },
  ];
  if (options?.migratedLegacy) {
    auditLog.unshift({
      id: bytesToHex(randomBytes(6)),
      timestamp: now,
      action: 'legacy_migrated',
      severity: 'warning',
      detail: 'Existing plaintext localStorage data was encrypted and the legacy key was shredded.',
    });
  }
  if (options?.totpSecret) {
    auditLog.unshift({
      id: bytesToHex(randomBytes(6)),
      timestamp: now,
      action: 'totp_enabled',
      severity: 'info',
      detail: 'RFC 6238 TOTP two-factor authentication enabled.',
    });
  }

  const security: VaultSecurityState = {
    totpSecret: options?.totpSecret ?? null,
    totpEnabled: Boolean(options?.totpSecret),
    config: { ...DEFAULT_SECURITY_CONFIG, ...(options?.config || {}) },
    auditLog,
    lastUnlockAt: now,
  };

  const payload: VaultPayload = { data: initialData, security };
  const encryptedPayload = await encryptPayload(payload, dek, vaultId);

  const envelope: VaultEnvelope = {
    version: VAULT_VERSION,
    vaultId,
    cipher: 'AES-256-GCM',
    kdf: 'PBKDF2-SHA256',
    iterations: PBKDF2_ITERATIONS,
    createdAt: now,
    updatedAt: now,
    keyFingerprint,
    totpEnabled: security.totpEnabled,
    passphraseWrap,
    recoveryWrap,
    payload: encryptedPayload,
  };

  writeVaultEnvelope(envelope);
  return { envelope, dek, recoveryKey, payload };
}

// ============================================================
// Encrypted Backup (.llvault) Export / Import
// ============================================================

export async function createEncryptedBackup(payload: VaultPayload, backupPassphrase: string): Promise<string> {
  const salt = randomBytes(32);
  const iv = randomBytes(12);
  const key = await deriveKEK(backupPassphrase, salt, PBKDF2_ITERATIONS);
  const plaintext = textEncoder.encode(JSON.stringify(payload));
  try {
    const cipherBuf = await getSubtle().encrypt(
      {
        name: 'AES-GCM',
        iv: toArrayBuffer(iv),
        additionalData: toArrayBuffer(makeAAD('backup-file', 'backup')),
      },
      key,
      toArrayBuffer(plaintext)
    );
    const envelope: EncryptedBackupEnvelope = {
      format: BACKUP_FORMAT,
      version: 2,
      cipher: 'AES-256-GCM',
      kdf: 'PBKDF2-SHA256',
      iterations: PBKDF2_ITERATIONS,
      exportedAt: new Date().toISOString(),
      salt: bytesToBase64(salt),
      iv: bytesToBase64(iv),
      ciphertext: bytesToBase64(new Uint8Array(cipherBuf)),
    };
    return JSON.stringify(envelope, null, 2);
  } finally {
    zeroBytes(plaintext);
  }
}

export async function decryptEncryptedBackup(
  rawJson: string,
  backupPassphrase: string
): Promise<VaultPayload> {
  const parsed = JSON.parse(rawJson) as Partial<EncryptedBackupEnvelope>;
  if (
    parsed.format !== BACKUP_FORMAT ||
    parsed.cipher !== 'AES-256-GCM' ||
    !parsed.salt ||
    !parsed.iv ||
    !parsed.ciphertext ||
    !parsed.iterations
  ) {
    throw new Error('Invalid encrypted backup file (.llvault).');
  }

  const salt = base64ToBytes(parsed.salt);
  const iv = base64ToBytes(parsed.iv);
  const ciphertext = base64ToBytes(parsed.ciphertext);
  const key = await deriveKEK(backupPassphrase, salt, parsed.iterations);
  const plainBuf = await getSubtle().decrypt(
    {
      name: 'AES-GCM',
      iv: toArrayBuffer(iv),
      additionalData: toArrayBuffer(makeAAD('backup-file', 'backup')),
    },
    key,
    toArrayBuffer(ciphertext)
  );
  const plainBytes = new Uint8Array(plainBuf);
  try {
    const decoded = JSON.parse(textDecoder.decode(plainBytes)) as VaultPayload;
    if (!decoded?.data || !Array.isArray(decoded.data.tasks)) {
      throw new Error('Decrypted backup does not contain valid LankaLife data.');
    }
    return decoded;
  } finally {
    zeroBytes(plainBytes);
  }
}

export function triggerFileDownload(content: string, filename: string, mime = 'application/json'): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// ============================================================
// Brute-Force Lockout Guard
// ============================================================

export function readLockoutState(): LockoutState {
  try {
    const raw = localStorage.getItem(LOCKOUT_STORAGE_KEY);
    if (!raw) {
      return { failedAttempts: 0, lockedUntil: 0, lastFailedAt: null, maxAttemptsBeforeWipe: 0 };
    }
    const parsed = JSON.parse(raw) as Partial<LockoutState>;
    return {
      failedAttempts: Number(parsed.failedAttempts) || 0,
      lockedUntil: Number(parsed.lockedUntil) || 0,
      lastFailedAt: parsed.lastFailedAt ? Number(parsed.lastFailedAt) : null,
      maxAttemptsBeforeWipe: Number(parsed.maxAttemptsBeforeWipe) || 0,
    };
  } catch {
    return { failedAttempts: 0, lockedUntil: 0, lastFailedAt: null, maxAttemptsBeforeWipe: 0 };
  }
}

export function writeLockoutState(state: LockoutState): void {
  try {
    localStorage.setItem(LOCKOUT_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore quota errors
  }
}

export function recordFailedUnlock(): { state: LockoutState; wiped: boolean; cooldownSeconds: number } {
  const current = readLockoutState();
  const nextAttempts = current.failedAttempts + 1;
  const now = Date.now();

  if (current.maxAttemptsBeforeWipe > 0 && nextAttempts >= current.maxAttemptsBeforeWipe) {
    shredAllStorageData();
    return {
      state: { failedAttempts: 0, lockedUntil: 0, lastFailedAt: now, maxAttemptsBeforeWipe: 0 },
      wiped: true,
      cooldownSeconds: 0,
    };
  }

  let cooldownSeconds = 0;
  if (nextAttempts === 4) cooldownSeconds = 15;
  else if (nextAttempts === 5) cooldownSeconds = 30;
  else if (nextAttempts === 6) cooldownSeconds = 60;
  else if (nextAttempts === 7) cooldownSeconds = 300;
  else if (nextAttempts >= 8) cooldownSeconds = 900;

  const next: LockoutState = {
    ...current,
    failedAttempts: nextAttempts,
    lastFailedAt: now,
    lockedUntil: cooldownSeconds > 0 ? now + cooldownSeconds * 1000 : 0,
  };
  writeLockoutState(next);
  return { state: next, wiped: false, cooldownSeconds };
}

export function resetLockoutAttempts(maxAttemptsBeforeWipe?: number): void {
  const current = readLockoutState();
  writeLockoutState({
    failedAttempts: 0,
    lockedUntil: 0,
    lastFailedAt: null,
    maxAttemptsBeforeWipe: maxAttemptsBeforeWipe ?? current.maxAttemptsBeforeWipe,
  });
}

// ============================================================
// Legacy Migration, Secure Shredding & Plaintext Audit
// ============================================================

export function hasLegacyPlaintextData(): boolean {
  try {
    return Boolean(localStorage.getItem(LEGACY_STORAGE_KEY));
  } catch {
    return false;
  }
}

export function readLegacyPlaintextData(): AppData | null {
  try {
    const raw = localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AppData;
    if (parsed && Array.isArray(parsed.tasks) && Array.isArray(parsed.transactions)) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function shredStorageKey(key: string): void {
  try {
    const existing = localStorage.getItem(key);
    const wipeLen = Math.max(existing ? existing.length : 128, 256);
    // Two-pass overwrite with CSPRNG noise before removal
    for (let pass = 0; pass < 2; pass++) {
      const noise = bytesToBase64(randomBytes(Math.min(wipeLen, 16_384)));
      localStorage.setItem(key, noise);
    }
    localStorage.removeItem(key);
  } catch {
    localStorage.removeItem(key);
  }
}

export function shredAllStorageData(): void {
  shredStorageKey(VAULT_STORAGE_KEY);
  shredStorageKey(LEGACY_STORAGE_KEY);
  shredStorageKey(LOCKOUT_STORAGE_KEY);
  try {
    sessionStorage.clear();
  } catch {
    // ignore
  }
}

export function auditBrowserStorage(): StorageAuditResult {
  const flaggedKeys: string[] = [];
  const suspiciousWords = ['"diaryEntries"', '"transactions"', '"stocks"', '"totpSecret"', '"monthlyBudget"'];
  let totalKeys = 0;
  let legacyPresent = false;

  try {
    totalKeys = localStorage.length + sessionStorage.length;
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key) continue;
      if (key === LEGACY_STORAGE_KEY) {
        legacyPresent = true;
        flaggedKeys.push(`localStorage:${key}`);
        continue;
      }
      if (key === VAULT_STORAGE_KEY || key === LOCKOUT_STORAGE_KEY) continue;
      const val = localStorage.getItem(key) || '';
      if (suspiciousWords.some((w) => val.includes(w))) {
        flaggedKeys.push(`localStorage:${key}`);
      }
    }
    for (let i = 0; i < sessionStorage.length; i++) {
      const key = sessionStorage.key(i);
      if (!key) continue;
      const val = sessionStorage.getItem(key) || '';
      if (suspiciousWords.some((w) => val.includes(w))) {
        flaggedKeys.push(`sessionStorage:${key}`);
      }
    }
  } catch {
    // ignore storage errors
  }

  return {
    clean: !legacyPresent && flaggedKeys.length === 0,
    totalKeys,
    vaultBytes: getVaultCiphertextBytes(),
    legacyPresent,
    flaggedKeys,
    checkedAt: new Date().toISOString(),
  };
}
