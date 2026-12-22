import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  AppData,
  SecurityAuditAction,
  SecurityAuditEvent,
  SecurityConfig,
  VaultPayload,
  VaultSecurityState,
} from '../types';
import {
  DEFAULT_SECURITY_CONFIG,
  LockoutState,
  PBKDF2_ITERATIONS,
  StorageAuditResult,
  VaultEnvelope,
  auditBrowserStorage,
  createEncryptedBackup,
  createNewVault,
  decryptEncryptedBackup,
  decryptPayload,
  encryptPayload,
  generateRecoveryKey,
  getVaultCiphertextBytes,
  hasLegacyPlaintextData,
  normalizeRecoveryKey,
  readLegacyPlaintextData,
  readLockoutState,
  readVaultEnvelope,
  recordFailedUnlock,
  resetLockoutAttempts,
  shredAllStorageData,
  shredStorageKey,
  LEGACY_STORAGE_KEY,
  unwrapDEK,
  verifyTotpCode,
  wrapDEK,
  writeVaultEnvelope,
  zeroBytes,
  randomBytes,
  bytesToHex,
  formatFingerprint,
  sha256Hex,
} from '../utils/crypto';
import { createEmptyData, createSampleData } from '../data/sampleData';

export type VaultStatus = 'loading' | 'uninitialized' | 'locked' | 'unlocked' | 'corrupted';

interface IntegrityResult {
  ok: boolean;
  timestamp: string;
  ciphertextBytes: number;
  message: string;
}

interface SecurityContextValue {
  status: VaultStatus;
  envelope: VaultEnvelope | null;
  decryptedData: AppData | null;
  securityState: VaultSecurityState | null;
  lockout: LockoutState;
  legacyDetected: boolean;
  privacyMasked: boolean;
  shieldActive: boolean;
  dismissShield: () => void;
  usedRecoveryToUnlock: boolean;
  dismissRecoveryBanner: () => void;
  onboardingRecoveryKey: string | null;
  finishOnboarding: () => void;
  vaultError: string | null;
  lastLockReason: string | null;
  storageAudit: StorageAuditResult;
  refreshStorageAudit: () => StorageAuditResult;
  isSaving: boolean;

  // Actions
  createVault: (
    passphrase: string,
    mode: 'migrate' | 'fresh' | 'sample',
    options?: { totpSecret?: string | null; config?: Partial<SecurityConfig> }
  ) => Promise<{ recoveryKey: string }>;
  unlockWithPassphrase: (passphrase: string, totpCode?: string) => Promise<{ ok: boolean; error?: string; wiped?: boolean }>;
  unlockWithRecoveryKey: (recoveryKey: string) => Promise<{ ok: boolean; error?: string; wiped?: boolean }>;
  lockVault: (reason?: 'manual' | 'auto' | 'tab_hide') => void;
  persistData: (nextData: AppData) => void;
  changePassphrase: (currentPassphrase: string, newPassphrase: string) => Promise<{ ok: boolean; error?: string }>;
  rotateRecoveryKey: (currentPassphrase: string) => Promise<{ ok: boolean; recoveryKey?: string; error?: string }>;
  enableTotp: (secret: string, verificationCode: string) => Promise<{ ok: boolean; error?: string }>;
  disableTotp: (currentPassphrase: string) => Promise<{ ok: boolean; error?: string }>;
  updateSecurityConfig: (patch: Partial<SecurityConfig>) => void;
  togglePrivacyMask: () => void;
  runIntegrityCheck: () => Promise<IntegrityResult>;
  exportEncryptedBackupFile: (backupPassphrase: string) => Promise<string>;
  importEncryptedBackupFile: (rawJson: string, backupPassphrase: string) => Promise<{ ok: boolean; data?: AppData; error?: string }>;
  shredVaultCompletely: () => void;
}

const MAX_AUDIT_ENTRIES = 120;

function makeAuditEvent(
  action: SecurityAuditAction,
  severity: SecurityAuditEvent['severity'],
  detail: string
): SecurityAuditEvent {
  return {
    id: bytesToHex(randomBytes(6)),
    timestamp: new Date().toISOString(),
    action,
    severity,
    detail,
  };
}

function appendAudit(log: SecurityAuditEvent[], event: SecurityAuditEvent): SecurityAuditEvent[] {
  return [event, ...log].slice(0, MAX_AUDIT_ENTRIES);
}

const SecurityContext = createContext<SecurityContextValue | null>(null);

export function SecurityProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<VaultStatus>('loading');
  const [envelope, setEnvelope] = useState<VaultEnvelope | null>(null);
  const [decryptedData, setDecryptedData] = useState<AppData | null>(null);
  const [securityState, setSecurityState] = useState<VaultSecurityState | null>(null);
  const [lockout, setLockout] = useState<LockoutState>(() => readLockoutState());
  const [legacyDetected, setLegacyDetected] = useState<boolean>(() => hasLegacyPlaintextData());
  const [privacyMasked, setPrivacyMasked] = useState<boolean>(false);
  const [shieldActive, setShieldActive] = useState<boolean>(false);
  const [usedRecoveryToUnlock, setUsedRecoveryToUnlock] = useState<boolean>(false);
  const [onboardingRecoveryKey, setOnboardingRecoveryKey] = useState<string | null>(null);
  const [vaultError, setVaultError] = useState<string | null>(null);
  const [lastLockReason, setLastLockReason] = useState<string | null>(null);
  const [storageAudit, setStorageAudit] = useState<StorageAuditResult>(() => auditBrowserStorage());
  const [isSaving, setIsSaving] = useState<boolean>(false);

  // Secret DEK bytes live strictly in a mutable ref and are overwritten with 0 on lock
  const dekRef = useRef<Uint8Array | null>(null);
  const envelopeRef = useRef<VaultEnvelope | null>(null);
  const dataRef = useRef<AppData | null>(null);
  const securityRef = useRef<VaultSecurityState | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const writeChainRef = useRef<Promise<void>>(Promise.resolve());
  const lastActivityRef = useRef<number>(Date.now());

  envelopeRef.current = envelope;
  dataRef.current = decryptedData;
  securityRef.current = securityState;

  const refreshStorageAudit = useCallback(() => {
    const res = auditBrowserStorage();
    setStorageAudit(res);
    return res;
  }, []);

  // Boot check
  useEffect(() => {
    try {
      const existing = readVaultEnvelope();
      setLegacyDetected(hasLegacyPlaintextData());
      setLockout(readLockoutState());
      if (existing) {
        setEnvelope(existing);
        setStatus('locked');
      } else {
        setEnvelope(null);
        setStatus('uninitialized');
      }
    } catch (err) {
      setVaultError(err instanceof Error ? err.message : 'Vault envelope appears corrupted or tampered.');
      setStatus('corrupted');
    }
    setStorageAudit(auditBrowserStorage());
  }, []);

  const flushWrite = useCallback(async (overridePayload?: VaultPayload, overrideEnvelope?: VaultEnvelope) => {
    const env = overrideEnvelope ?? envelopeRef.current;
    const dek = dekRef.current;
    const data = overridePayload?.data ?? dataRef.current;
    const security = overridePayload?.security ?? securityRef.current;
    if (!env || !dek || !data || !security) return;

    const job = async () => {
      setIsSaving(true);
      try {
        const encryptedPayload = await encryptPayload({ data, security }, dek, env.vaultId);
        const updatedEnv: VaultEnvelope = {
          ...env,
          totpEnabled: security.totpEnabled,
          updatedAt: new Date().toISOString(),
          payload: encryptedPayload,
        };
        writeVaultEnvelope(updatedEnv);
        setEnvelope(updatedEnv);
        envelopeRef.current = updatedEnv;
      } catch (err) {
        console.error('Failed to encrypt and save vault:', err);
      } finally {
        setIsSaving(false);
      }
    };

    writeChainRef.current = writeChainRef.current.then(job, job);
    await writeChainRef.current;
  }, []);

  const scheduleWrite = useCallback(() => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = window.setTimeout(() => {
      saveTimerRef.current = null;
      void flushWrite();
    }, 220);
  }, [flushWrite]);

  const lockVault = useCallback(
    (reason: 'manual' | 'auto' | 'tab_hide' = 'manual') => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }

      const env = envelopeRef.current;
      const dek = dekRef.current;
      const data = dataRef.current;
      const sec = securityRef.current;

      const reasonLabel =
        reason === 'auto'
          ? 'Locked automatically after inactivity timeout.'
          : reason === 'tab_hide'
          ? 'Locked automatically when browser tab was hidden.'
          : 'Locked manually by user.';

      const finalizeMemoryWipe = () => {
        zeroBytes(dekRef.current);
        dekRef.current = null;
        dataRef.current = null;
        securityRef.current = null;
        setDecryptedData(null);
        setSecurityState(null);
        setOnboardingRecoveryKey(null);
        setUsedRecoveryToUnlock(false);
        setShieldActive(false);
        setPrivacyMasked(false);
        setLastLockReason(reasonLabel);
        setStatus(envelopeRef.current ? 'locked' : 'uninitialized');
        setStorageAudit(auditBrowserStorage());
      };

      if (env && dek && data && sec) {
        const nextSec: VaultSecurityState = {
          ...sec,
          auditLog: appendAudit(
            sec.auditLog,
            makeAuditEvent(
              reason === 'manual' ? 'lock_manual' : reason === 'tab_hide' ? 'lock_tab_hide' : 'lock_auto',
              'info',
              reasonLabel
            )
          ),
        };
        // Snapshot a copy of DEK so immediate zeroing on UI lock doesn't race with final flush
        const dekCopy = new Uint8Array(dek);
        zeroBytes(dek);
        dekRef.current = null;
        dataRef.current = null;
        securityRef.current = null;
        setDecryptedData(null);
        setSecurityState(null);
        setOnboardingRecoveryKey(null);
        setUsedRecoveryToUnlock(false);
        setShieldActive(false);
        setPrivacyMasked(false);
        setLastLockReason(reasonLabel);
        setStatus('locked');

        void encryptPayload({ data, security: nextSec }, dekCopy, env.vaultId)
          .then((encryptedPayload) => {
            const updatedEnv: VaultEnvelope = {
              ...env,
              totpEnabled: nextSec.totpEnabled,
              updatedAt: new Date().toISOString(),
              payload: encryptedPayload,
            };
            writeVaultEnvelope(updatedEnv);
            setEnvelope(updatedEnv);
            envelopeRef.current = updatedEnv;
            setStorageAudit(auditBrowserStorage());
          })
          .finally(() => {
            zeroBytes(dekCopy);
          });
      } else {
        finalizeMemoryWipe();
      }
    },
    []
  );

  // Persist app data updates encrypted
  const persistData = useCallback(
    (nextData: AppData) => {
      if (status !== 'unlocked' || !dekRef.current) return;
      dataRef.current = nextData;
      setDecryptedData(nextData);
      scheduleWrite();
    },
    [scheduleWrite, status]
  );

  // Inactivity auto-lock + window blur shield + tab hide lock + Ctrl+Shift+L hotkey
  useEffect(() => {
    if (status !== 'unlocked') return;

    lastActivityRef.current = Date.now();
    const markActivity = () => {
      lastActivityRef.current = Date.now();
    };

    const activityEvents = ['mousedown', 'mousemove', 'keydown', 'touchstart', 'scroll'];
    activityEvents.forEach((evt) => window.addEventListener(evt, markActivity, { passive: true }));

    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === 'L' || e.key === 'l')) {
        e.preventDefault();
        lockVault('manual');
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    const handleVisibility = () => {
      const cfg = securityRef.current?.config;
      if (document.hidden) {
        if (cfg?.lockOnTabHide) {
          lockVault('tab_hide');
        } else if (cfg?.blurOnWindowBlur) {
          setShieldActive(true);
        }
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    const handleWindowBlur = () => {
      if (securityRef.current?.config.blurOnWindowBlur) {
        setShieldActive(true);
      }
    };
    window.addEventListener('blur', handleWindowBlur);

    const handleBeforeUnload = () => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);

    const interval = window.setInterval(() => {
      const mins = securityRef.current?.config.autoLockMinutes ?? DEFAULT_SECURITY_CONFIG.autoLockMinutes;
      if (mins > 0 && Date.now() - lastActivityRef.current >= mins * 60_000) {
        lockVault('auto');
      }
    }, 5_000);

    return () => {
      activityEvents.forEach((evt) => window.removeEventListener(evt, markActivity));
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('blur', handleWindowBlur);
      window.removeEventListener('beforeunload', handleBeforeUnload);
      window.clearInterval(interval);
    };
  }, [status, lockVault]);

  const createVault = useCallback(
    async (
      passphrase: string,
      mode: 'migrate' | 'fresh' | 'sample',
      options?: { totpSecret?: string | null; config?: Partial<SecurityConfig> }
    ) => {
      let initialData: AppData;
      let migratedLegacy = false;

      if (mode === 'migrate') {
        const legacy = readLegacyPlaintextData();
        if (legacy) {
          initialData = legacy;
          migratedLegacy = true;
        } else {
          initialData = createSampleData();
        }
      } else if (mode === 'sample') {
        initialData = createSampleData();
      } else {
        initialData = createEmptyData();
      }

      const { envelope: createdEnv, dek, recoveryKey, payload } = await createNewVault(passphrase, initialData, {
        totpSecret: options?.totpSecret ?? null,
        config: options?.config,
        migratedLegacy,
      });

      // Shred legacy plaintext localStorage key after verified encrypted write
      if (hasLegacyPlaintextData()) {
        shredStorageKey(LEGACY_STORAGE_KEY);
      }

      resetLockoutAttempts(payload.security.config.maxFailedAttemptsBeforeWipe);
      setLockout(readLockoutState());
      setLegacyDetected(false);

      dekRef.current = dek;
      envelopeRef.current = createdEnv;
      dataRef.current = payload.data;
      securityRef.current = payload.security;

      setEnvelope(createdEnv);
      setDecryptedData(payload.data);
      setSecurityState(payload.security);
      setPrivacyMasked(payload.security.config.defaultPrivacyMask);
      setOnboardingRecoveryKey(recoveryKey);
      setVaultError(null);
      setLastLockReason(null);
      setStatus('unlocked');
      setStorageAudit(auditBrowserStorage());

      return { recoveryKey };
    },
    []
  );

  const unlockWithPassphrase = useCallback(async (passphrase: string, totpCode?: string) => {
    const guard = readLockoutState();
    setLockout(guard);
    if (guard.lockedUntil > Date.now()) {
      const remaining = Math.ceil((guard.lockedUntil - Date.now()) / 1000);
      return { ok: false, error: `Vault temporarily locked. Wait ${remaining}s before trying again.` };
    }

    const env = envelopeRef.current ?? readVaultEnvelope();
    if (!env) return { ok: false, error: 'No encrypted vault found on this device.' };

    let dek: Uint8Array | null = null;
    try {
      dek = await unwrapDEK(env.passphraseWrap, passphrase, env.vaultId, 'passphrase', env.iterations);
      const payload = await decryptPayload(env.payload, dek, env.vaultId);

      // Verify 2FA TOTP if enabled
      if (payload.security.totpEnabled && payload.security.totpSecret) {
        if (!totpCode || totpCode.replace(/\D/g, '').length !== 6) {
          zeroBytes(dek);
          return { ok: false, error: 'Enter the 6-digit code from your Authenticator app.' };
        }
        const validTotp = await verifyTotpCode(payload.security.totpSecret, totpCode);
        if (!validTotp) {
          zeroBytes(dek);
          const { state, wiped, cooldownSeconds } = recordFailedUnlock();
          setLockout(state);
          if (wiped) {
            setEnvelope(null);
            setStatus('uninitialized');
            return { ok: false, wiped: true, error: 'Maximum failed attempts exceeded. Vault has been crypto-shredded.' };
          }
          const msg =
            cooldownSeconds > 0
              ? `Invalid 2FA code. Locked out for ${cooldownSeconds}s.`
              : 'Invalid 2FA verification code. Check your device clock and try again.';
          return { ok: false, error: msg };
        }
      }

      // Success!
      const prevFailures = guard.failedAttempts;
      resetLockoutAttempts(payload.security.config.maxFailedAttemptsBeforeWipe);
      setLockout(readLockoutState());

      const now = new Date().toISOString();
      let nextLog = appendAudit(
        payload.security.auditLog,
        makeAuditEvent('unlock_success', 'info', 'Vault unlocked with master passphrase' + (payload.security.totpEnabled ? ' + 2FA.' : '.'))
      );
      if (prevFailures > 0) {
        nextLog = appendAudit(
          nextLog,
          makeAuditEvent(
            'unlock_failed',
            'warning',
            `${prevFailures} failed unlock attempt${prevFailures > 1 ? 's' : ''} recorded prior to this login.`
          )
        );
      }

      const nextSec: VaultSecurityState = {
        ...payload.security,
        lastUnlockAt: now,
        auditLog: nextLog,
      };

      dekRef.current = dek;
      envelopeRef.current = env;
      dataRef.current = payload.data;
      securityRef.current = nextSec;

      setEnvelope(env);
      setDecryptedData(payload.data);
      setSecurityState(nextSec);
      setPrivacyMasked(nextSec.config.defaultPrivacyMask);
      setUsedRecoveryToUnlock(false);
      setLastLockReason(null);
      setVaultError(null);
      setStatus('unlocked');
      setStorageAudit(auditBrowserStorage());

      await flushWrite({ data: payload.data, security: nextSec }, env);
      return { ok: true };
    } catch {
      zeroBytes(dek);
      const { state, wiped, cooldownSeconds } = recordFailedUnlock();
      setLockout(state);
      if (wiped) {
        setEnvelope(null);
        setStatus('uninitialized');
        return { ok: false, wiped: true, error: 'Maximum failed attempts exceeded. Vault has been crypto-shredded.' };
      }
      const wipeWarning =
        state.maxAttemptsBeforeWipe > 0
          ? ` (${state.maxAttemptsBeforeWipe - state.failedAttempts} attempt(s) before auto-shred)`
          : '';
      const msg =
        cooldownSeconds > 0
          ? `Wrong passphrase. Brute-force cooldown active for ${cooldownSeconds}s.${wipeWarning}`
          : `Incorrect passphrase or tampered vault ciphertext.${wipeWarning}`;
      return { ok: false, error: msg };
    }
  }, [flushWrite]);

  const unlockWithRecoveryKey = useCallback(async (rawRecoveryKey: string) => {
    const guard = readLockoutState();
    setLockout(guard);
    if (guard.lockedUntil > Date.now()) {
      const remaining = Math.ceil((guard.lockedUntil - Date.now()) / 1000);
      return { ok: false, error: `Vault temporarily locked. Wait ${remaining}s before trying again.` };
    }

    const env = envelopeRef.current ?? readVaultEnvelope();
    if (!env) return { ok: false, error: 'No encrypted vault found on this device.' };

    let dek: Uint8Array | null = null;
    try {
      const normalized = normalizeRecoveryKey(rawRecoveryKey);
      if (normalized.length < 20) {
        return { ok: false, error: 'Enter your full recovery key (format: XXXXX-XXXXX-...).' };
      }
      dek = await unwrapDEK(env.recoveryWrap, normalized, env.vaultId, 'recovery', env.iterations);
      const payload = await decryptPayload(env.payload, dek, env.vaultId);

      resetLockoutAttempts(payload.security.config.maxFailedAttemptsBeforeWipe);
      setLockout(readLockoutState());

      const nextSec: VaultSecurityState = {
        ...payload.security,
        lastUnlockAt: new Date().toISOString(),
        auditLog: appendAudit(
          payload.security.auditLog,
          makeAuditEvent('unlock_recovery', 'warning', 'Vault unlocked using emergency Recovery Key.')
        ),
      };

      dekRef.current = dek;
      envelopeRef.current = env;
      dataRef.current = payload.data;
      securityRef.current = nextSec;

      setEnvelope(env);
      setDecryptedData(payload.data);
      setSecurityState(nextSec);
      setPrivacyMasked(nextSec.config.defaultPrivacyMask);
      setUsedRecoveryToUnlock(true);
      setLastLockReason(null);
      setVaultError(null);
      setStatus('unlocked');
      setStorageAudit(auditBrowserStorage());

      await flushWrite({ data: payload.data, security: nextSec }, env);
      return { ok: true };
    } catch {
      zeroBytes(dek);
      const { state, wiped, cooldownSeconds } = recordFailedUnlock();
      setLockout(state);
      if (wiped) {
        setEnvelope(null);
        setStatus('uninitialized');
        return { ok: false, wiped: true, error: 'Maximum failed attempts exceeded. Vault has been crypto-shredded.' };
      }
      return {
        ok: false,
        error:
          cooldownSeconds > 0
            ? `Invalid recovery key. Locked out for ${cooldownSeconds}s.`
            : 'Invalid recovery key. Double-check all 8 groups of characters.',
      };
    }
  }, [flushWrite]);

  const changePassphrase = useCallback(
    async (currentPassphrase: string, newPassphrase: string) => {
      const env = envelopeRef.current;
      const dek = dekRef.current;
      const data = dataRef.current;
      const sec = securityRef.current;
      if (!env || !dek || !data || !sec) return { ok: false, error: 'Vault must be unlocked.' };

      // Skip current passphrase check only when user just unlocked via recovery key
      if (!usedRecoveryToUnlock) {
        let verifyDek: Uint8Array | null = null;
        try {
          verifyDek = await unwrapDEK(env.passphraseWrap, currentPassphrase, env.vaultId, 'passphrase', env.iterations);
        } catch {
          return { ok: false, error: 'Current passphrase is incorrect.' };
        } finally {
          zeroBytes(verifyDek);
        }
      }

      const newWrap = await wrapDEK(dek, newPassphrase, env.vaultId, 'passphrase', PBKDF2_ITERATIONS);
      const fpHash = await sha256Hex(`${env.vaultId}:${newWrap.salt}`);
      const nextEnv: VaultEnvelope = {
        ...env,
        iterations: PBKDF2_ITERATIONS,
        passphraseWrap: newWrap,
        keyFingerprint: formatFingerprint(fpHash),
      };
      const nextSec: VaultSecurityState = {
        ...sec,
        auditLog: appendAudit(
          sec.auditLog,
          makeAuditEvent('passphrase_changed', 'warning', 'Master passphrase rotated and DEK re-wrapped with fresh 256-bit salt.')
        ),
      };
      securityRef.current = nextSec;
      setSecurityState(nextSec);
      setUsedRecoveryToUnlock(false);
      await flushWrite({ data, security: nextSec }, nextEnv);
      return { ok: true };
    },
    [flushWrite, usedRecoveryToUnlock]
  );

  const rotateRecoveryKey = useCallback(
    async (currentPassphrase: string) => {
      const env = envelopeRef.current;
      const dek = dekRef.current;
      const data = dataRef.current;
      const sec = securityRef.current;
      if (!env || !dek || !data || !sec) return { ok: false, error: 'Vault must be unlocked.' };

      let verifyDek: Uint8Array | null = null;
      try {
        verifyDek = await unwrapDEK(env.passphraseWrap, currentPassphrase, env.vaultId, 'passphrase', env.iterations);
      } catch {
        return { ok: false, error: 'Current passphrase is incorrect.' };
      } finally {
        zeroBytes(verifyDek);
      }

      const recoveryKey = generateRecoveryKey();
      const newRecoveryWrap = await wrapDEK(
        dek,
        normalizeRecoveryKey(recoveryKey),
        env.vaultId,
        'recovery',
        PBKDF2_ITERATIONS
      );
      const nextEnv: VaultEnvelope = {
        ...env,
        recoveryWrap: newRecoveryWrap,
      };
      const nextSec: VaultSecurityState = {
        ...sec,
        auditLog: appendAudit(
          sec.auditLog,
          makeAuditEvent('recovery_rotated', 'warning', 'Emergency Recovery Key regenerated; previous key invalidated.')
        ),
      };
      securityRef.current = nextSec;
      setSecurityState(nextSec);
      await flushWrite({ data, security: nextSec }, nextEnv);
      return { ok: true, recoveryKey };
    },
    [flushWrite]
  );

  const enableTotp = useCallback(
    async (secret: string, verificationCode: string) => {
      const data = dataRef.current;
      const sec = securityRef.current;
      if (!data || !sec) return { ok: false, error: 'Vault must be unlocked.' };

      const valid = await verifyTotpCode(secret, verificationCode);
      if (!valid) return { ok: false, error: 'Code does not match. Ensure your Authenticator app time is synced.' };

      const nextSec: VaultSecurityState = {
        ...sec,
        totpSecret: secret,
        totpEnabled: true,
        auditLog: appendAudit(
          sec.auditLog,
          makeAuditEvent('totp_enabled', 'info', 'TOTP two-factor authentication enabled (secret encrypted inside vault).')
        ),
      };
      securityRef.current = nextSec;
      setSecurityState(nextSec);
      await flushWrite({ data, security: nextSec });
      return { ok: true };
    },
    [flushWrite]
  );

  const disableTotp = useCallback(
    async (currentPassphrase: string) => {
      const env = envelopeRef.current;
      const data = dataRef.current;
      const sec = securityRef.current;
      if (!env || !data || !sec) return { ok: false, error: 'Vault must be unlocked.' };

      let verifyDek: Uint8Array | null = null;
      try {
        verifyDek = await unwrapDEK(env.passphraseWrap, currentPassphrase, env.vaultId, 'passphrase', env.iterations);
      } catch {
        return { ok: false, error: 'Master passphrase is incorrect.' };
      } finally {
        zeroBytes(verifyDek);
      }

      const nextSec: VaultSecurityState = {
        ...sec,
        totpSecret: null,
        totpEnabled: false,
        auditLog: appendAudit(
          sec.auditLog,
          makeAuditEvent('totp_disabled', 'warning', 'TOTP two-factor authentication was disabled.')
        ),
      };
      securityRef.current = nextSec;
      setSecurityState(nextSec);
      await flushWrite({ data, security: nextSec });
      return { ok: true };
    },
    [flushWrite]
  );

  const updateSecurityConfig = useCallback(
    (patch: Partial<SecurityConfig>) => {
      const data = dataRef.current;
      const sec = securityRef.current;
      if (!data || !sec) return;

      const nextConfig: SecurityConfig = { ...sec.config, ...patch };
      if (patch.maxFailedAttemptsBeforeWipe !== undefined) {
        resetLockoutAttempts(nextConfig.maxFailedAttemptsBeforeWipe);
        setLockout(readLockoutState());
      }
      if (patch.defaultPrivacyMask !== undefined) {
        setPrivacyMasked(patch.defaultPrivacyMask);
      }

      const nextSec: VaultSecurityState = {
        ...sec,
        config: nextConfig,
        auditLog: appendAudit(
          sec.auditLog,
          makeAuditEvent('policy_updated', 'info', `Security policy updated: ${Object.keys(patch).join(', ')}.`)
        ),
      };
      securityRef.current = nextSec;
      setSecurityState(nextSec);
      void flushWrite({ data, security: nextSec });
    },
    [flushWrite]
  );

  const togglePrivacyMask = useCallback(() => {
    setPrivacyMasked((prev) => !prev);
  }, []);

  const runIntegrityCheck = useCallback(async (): Promise<IntegrityResult> => {
    const timestamp = new Date().toISOString();
    const dek = dekRef.current;
    const data = dataRef.current;
    const sec = securityRef.current;
    try {
      const storedEnv = readVaultEnvelope();
      if (!storedEnv || !dek || !data || !sec) {
        return { ok: false, timestamp, ciphertextBytes: 0, message: 'Vault is locked or missing.' };
      }
      const verified = await decryptPayload(storedEnv.payload, dek, storedEnv.vaultId);
      const ciphertextBytes = getVaultCiphertextBytes();
      const audit = refreshStorageAudit();
      const ok = Boolean(verified.data && Array.isArray(verified.data.tasks) && audit.clean);
      const message = ok
        ? 'AES-256-GCM authentication tag verified. Zero plaintext leakage detected.'
        : !audit.clean
        ? 'Ciphertext verified, but unencrypted keys were detected in browser storage.'
        : 'Payload schema check failed.';

      const nextSec: VaultSecurityState = {
        ...sec,
        lastIntegrityCheck: { timestamp, ok, ciphertextBytes },
        auditLog: appendAudit(
          sec.auditLog,
          makeAuditEvent(ok ? 'integrity_pass' : 'integrity_fail', ok ? 'info' : 'critical', message)
        ),
      };
      securityRef.current = nextSec;
      setSecurityState(nextSec);
      await flushWrite({ data, security: nextSec }, storedEnv);
      return { ok, timestamp, ciphertextBytes, message };
    } catch (err) {
      return {
        ok: false,
        timestamp,
        ciphertextBytes: getVaultCiphertextBytes(),
        message: err instanceof Error ? err.message : 'Integrity verification failed — ciphertext may be tampered!',
      };
    }
  }, [flushWrite, refreshStorageAudit]);

  const exportEncryptedBackupFile = useCallback(
    async (backupPassphrase: string) => {
      const data = dataRef.current;
      const sec = securityRef.current;
      if (!data || !sec) throw new Error('Vault must be unlocked.');

      const content = await createEncryptedBackup({ data, security: sec }, backupPassphrase);
      const nextSec: VaultSecurityState = {
        ...sec,
        auditLog: appendAudit(
          sec.auditLog,
          makeAuditEvent('backup_exported', 'info', 'Encrypted .llvault backup exported (AES-256-GCM, PBKDF2 600K).')
        ),
      };
      securityRef.current = nextSec;
      setSecurityState(nextSec);
      await flushWrite({ data, security: nextSec });
      return content;
    },
    [flushWrite]
  );

  const importEncryptedBackupFile = useCallback(
    async (rawJson: string, backupPassphrase: string) => {
      try {
        const decrypted = await decryptEncryptedBackup(rawJson, backupPassphrase);
        const sec = securityRef.current;
        if (!sec) return { ok: false, error: 'Vault must be unlocked.' };

        const nextSec: VaultSecurityState = {
          ...sec,
          auditLog: appendAudit(
            sec.auditLog,
            makeAuditEvent('backup_imported', 'warning', 'Encrypted .llvault backup verified and restored.')
          ),
        };
        dataRef.current = decrypted.data;
        securityRef.current = nextSec;
        setDecryptedData(decrypted.data);
        setSecurityState(nextSec);
        await flushWrite({ data: decrypted.data, security: nextSec });
        return { ok: true, data: decrypted.data };
      } catch {
        return { ok: false, error: 'Wrong backup passphrase or corrupted .llvault file.' };
      }
    },
    [flushWrite]
  );

  const shredVaultCompletely = useCallback(() => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    zeroBytes(dekRef.current);
    dekRef.current = null;
    envelopeRef.current = null;
    dataRef.current = null;
    securityRef.current = null;
    shredAllStorageData();
    setEnvelope(null);
    setDecryptedData(null);
    setSecurityState(null);
    setOnboardingRecoveryKey(null);
    setUsedRecoveryToUnlock(false);
    setLegacyDetected(false);
    setVaultError(null);
    setLastLockReason('Vault was permanently crypto-shredded.');
    setLockout(readLockoutState());
    setStorageAudit(auditBrowserStorage());
    setStatus('uninitialized');
  }, []);

  return (
    <SecurityContext.Provider
      value={{
        status,
        envelope,
        decryptedData,
        securityState,
        lockout,
        legacyDetected,
        privacyMasked,
        shieldActive,
        dismissShield: () => setShieldActive(false),
        usedRecoveryToUnlock,
        dismissRecoveryBanner: () => setUsedRecoveryToUnlock(false),
        onboardingRecoveryKey,
        finishOnboarding: () => setOnboardingRecoveryKey(null),
        vaultError,
        lastLockReason,
        storageAudit,
        refreshStorageAudit,
        isSaving,
        createVault,
        unlockWithPassphrase,
        unlockWithRecoveryKey,
        lockVault,
        persistData,
        changePassphrase,
        rotateRecoveryKey,
        enableTotp,
        disableTotp,
        updateSecurityConfig,
        togglePrivacyMask,
        runIntegrityCheck,
        exportEncryptedBackupFile,
        importEncryptedBackupFile,
        shredVaultCompletely,
      }}
    >
      {children}
    </SecurityContext.Provider>
  );
}

export function useSecurity() {
  const ctx = useContext(SecurityContext);
  if (!ctx) throw new Error('useSecurity must be used inside SecurityProvider');
  return ctx;
}
