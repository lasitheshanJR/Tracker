import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ShieldCheck,
  ShieldAlert,
  Lock,
  KeyRound,
  Smartphone,
  Eye,
  EyeOff,
  Download,
  Upload,
  RefreshCw,
  Fingerprint,
  Activity,
  Check,
  Copy,
  AlertTriangle,
  Trash2,
  Cpu,
  Sparkles,
  FileKey2,
  ShieldOff,
  ScanLine,
} from 'lucide-react';
import { useSecurity } from '../context/SecurityContext';
import {
  analyzePassphrase,
  buildOtpAuthUri,
  formatTotpSecret,
  generateStrongPassphrase,
  generateTotpSecret,
  triggerFileDownload,
} from '../utils/crypto';
import { useApp } from '../context/AppContext';

export function SecurityPage() {
  const {
    envelope,
    securityState,
    storageAudit,
    privacyMasked,
    togglePrivacyMask,
    usedRecoveryToUnlock,
    lockVault,
    changePassphrase,
    rotateRecoveryKey,
    enableTotp,
    disableTotp,
    updateSecurityConfig,
    runIntegrityCheck,
    refreshStorageAudit,
    exportEncryptedBackupFile,
    importEncryptedBackupFile,
    shredVaultCompletely,
  } = useSecurity();
  const { replaceAllData } = useApp();

  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Passphrase rotation
  const [curPw, setCurPw] = useState('');
  const [nextPw, setNextPw] = useState('');
  const [nextPwConfirm, setNextPwConfirm] = useState('');
  const [showPwFields, setShowPwFields] = useState(false);

  // Recovery key rotation
  const [recPw, setRecPw] = useState('');
  const [newRecoveryKey, setNewRecoveryKey] = useState<string | null>(null);
  const [copiedRec, setCopiedRec] = useState(false);

  // TOTP management
  const [pendingTotpSecret, setPendingTotpSecret] = useState(() => generateTotpSecret());
  const [totpCodeInput, setTotpCodeInput] = useState('');
  const [disableTotpPw, setDisableTotpPw] = useState('');
  const [copiedTotp, setCopiedTotp] = useState(false);

  // Encrypted backup
  const [backupPw, setBackupPw] = useState('');
  const [importPw, setImportPw] = useState('');
  const [pendingImportRaw, setPendingImportRaw] = useState<string | null>(null);
  const [pendingImportName, setPendingImportName] = useState<string>('');
  const importFileRef = useRef<HTMLInputElement>(null);

  // Integrity & Shred
  const [integrityOutput, setIntegrityOutput] = useState<string | null>(null);
  const [shredConfirm, setShredConfirm] = useState('');
  const [auditFilter, setAuditFilter] = useState<'all' | 'warning' | 'critical'>('all');

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const flash = (type: 'ok' | 'err', text: string) => {
    setMsg({ type, text });
    window.setTimeout(() => setMsg(null), 4000);
  };

  const nextPwAnalysis = useMemo(() => analyzePassphrase(nextPw), [nextPw]);
  const totpSecondsLeft = 30 - (Math.floor(nowMs / 1000) % 30);

  // Security Posture Score (0-100)
  const posture = useMemo(() => {
    const cfg = securityState?.config;
    const checks = [
      { label: 'AES-256-GCM Encryption at Rest', ok: envelope?.cipher === 'AES-256-GCM', points: 25 },
      { label: 'PBKDF2-SHA256 (600,000 Iterations)', ok: (envelope?.iterations ?? 0) >= 600_000, points: 15 },
      { label: 'Zero Plaintext in Browser Storage', ok: storageAudit.clean, points: 15 },
      { label: 'TOTP Two-Factor Auth (2FA)', ok: Boolean(securityState?.totpEnabled), points: 20 },
      { label: 'Auto-Lock Timeout (≤ 15 min)', ok: Boolean(cfg && cfg.autoLockMinutes > 0 && cfg.autoLockMinutes <= 15), points: 10 },
      { label: 'Blur Screen on Window Switch', ok: Boolean(cfg?.blurOnWindowBlur), points: 10 },
      { label: 'Integrity Verified Recently', ok: Boolean(securityState?.lastIntegrityCheck?.ok), points: 5 },
    ];
    const score = checks.reduce((acc, c) => acc + (c.ok ? c.points : 0), 0);
    return { score, checks };
  }, [envelope, securityState, storageAudit.clean]);

  const filteredAudit = useMemo(() => {
    const all = securityState?.auditLog ?? [];
    if (auditFilter === 'all') return all;
    if (auditFilter === 'warning') return all.filter((e) => e.severity === 'warning' || e.severity === 'critical');
    return all.filter((e) => e.severity === 'critical');
  }, [auditFilter, securityState?.auditLog]);

  const handleChangePassphrase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (nextPw.length < 10) return flash('err', 'New passphrase must be at least 10 characters.');
    if (nextPw !== nextPwConfirm) return flash('err', 'New passphrases do not match.');
    setBusy(true);
    try {
      const res = await changePassphrase(curPw, nextPw);
      if (res.ok) {
        setCurPw('');
        setNextPw('');
        setNextPwConfirm('');
        flash('ok', 'Master passphrase updated and DEK re-wrapped with fresh 256-bit salt.');
      } else {
        flash('err', res.error || 'Could not update passphrase.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleRotateRecovery = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await rotateRecoveryKey(recPw);
      if (res.ok && res.recoveryKey) {
        setRecPw('');
        setNewRecoveryKey(res.recoveryKey);
        flash('ok', 'New 200-bit Recovery Key issued. Save it offline immediately.');
      } else {
        flash('err', res.error || 'Could not rotate recovery key.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleEnableTotp = async () => {
    setBusy(true);
    try {
      const res = await enableTotp(pendingTotpSecret, totpCodeInput);
      if (res.ok) {
        setTotpCodeInput('');
        flash('ok', '2FA Authenticator enabled! Next unlock will require a 6-digit code.');
      } else {
        flash('err', res.error || 'Invalid 6-digit code.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleDisableTotp = async () => {
    setBusy(true);
    try {
      const res = await disableTotp(disableTotpPw);
      if (res.ok) {
        setDisableTotpPw('');
        setPendingTotpSecret(generateTotpSecret());
        flash('ok', '2FA disabled.');
      } else {
        flash('err', res.error || 'Incorrect master passphrase.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleRunIntegrity = async () => {
    setBusy(true);
    try {
      const res = await runIntegrityCheck();
      setIntegrityOutput(`${res.ok ? 'PASS' : 'FAIL'} — ${res.message} (${(res.ciphertextBytes / 1024).toFixed(2)} KB ciphertext)`);
      flash(res.ok ? 'ok' : 'err', res.message);
    } finally {
      setBusy(false);
    }
  };

  const handleExportEncrypted = async (e: React.FormEvent) => {
    e.preventDefault();
    if (backupPw.length < 10) return flash('err', 'Use a backup password of at least 10 characters.');
    setBusy(true);
    try {
      const content = await exportEncryptedBackupFile(backupPw);
      triggerFileDownload(
        content,
        `lankalife-vault-${new Date().toISOString().slice(0, 10)}.llvault`,
        'application/json'
      );
      setBackupPw('');
      flash('ok', 'Encrypted .llvault backup exported (AES-256-GCM).');
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Export failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleBackupFilePicked = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPendingImportName(file.name);
    const reader = new FileReader();
    reader.onload = () => setPendingImportRaw(String(reader.result));
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleImportEncrypted = async () => {
    if (!pendingImportRaw || !importPw) return;
    setBusy(true);
    try {
      const res = await importEncryptedBackupFile(pendingImportRaw, importPw);
      if (res.ok && res.data) {
        replaceAllData(res.data);
        setPendingImportRaw(null);
        setPendingImportName('');
        setImportPw('');
        flash('ok', 'Encrypted backup verified and restored into vault!');
      } else {
        flash('err', res.error || 'Could not decrypt backup file.');
      }
    } finally {
      setBusy(false);
    }
  };

  const copy = async (text: string, setter: (v: boolean) => void) => {
    try {
      await navigator.clipboard.writeText(text);
      setter(true);
      window.setTimeout(() => setter(false), 2000);
    } catch {
      setter(false);
    }
  };

  const cfg = securityState?.config;

  return (
    <div className="space-y-6 max-w-5xl">
      {/* Header banner */}
      <div className="rounded-2xl bg-gradient-to-br from-slate-950 via-slate-900 to-emerald-950 text-white p-5 sm:p-6 border border-slate-800 shadow-lg flex flex-col md:flex-row md:items-center justify-between gap-5">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            ZERO-KNOWLEDGE VAULT ACTIVE
          </div>
          <h1 className="font-display text-2xl font-bold tracking-tight">Cyber Security Center</h1>
          <p className="text-xs sm:text-sm text-slate-300 max-w-xl">
            Manage AES-256-GCM encryption keys, 2FA authentication, auto-lock policies, privacy masking, tamper checks, and encrypted backups.
          </p>
        </div>

        <div className="flex items-center gap-4 shrink-0">
          <div className="text-right">
            <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400">Security Score</div>
            <div className={`font-display text-3xl font-extrabold tabular-nums ${
              posture.score >= 85 ? 'text-emerald-400' : posture.score >= 65 ? 'text-amber-300' : 'text-rose-400'
            }`}>
              {posture.score}<span className="text-base text-slate-500">/100</span>
            </div>
          </div>
          <button
            onClick={() => lockVault('manual')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold cursor-pointer shadow-md"
          >
            <Lock className="w-4 h-4" />
            Lock Now
          </button>
        </div>
      </div>

      {usedRecoveryToUnlock && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <strong className="font-bold">You unlocked with your Emergency Recovery Key.</strong> Set a new master
            passphrase below immediately (current passphrase is not required during this recovery session).
          </div>
        </div>
      )}

      {msg && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
            msg.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-700'
          }`}
        >
          {msg.type === 'ok' ? <Check className="w-4 h-4" /> : <ShieldAlert className="w-4 h-4" />}
          {msg.text}
        </div>
      )}

      {/* Telemetry Grid */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="card p-4">
          <div className="flex items-center gap-1.5 text-[11px] font-mono text-slate-500 uppercase">
            <Cpu className="w-3.5 h-3.5 text-emerald-600" /> Cipher
          </div>
          <div className="font-display font-bold text-slate-900 mt-1 text-base">AES-256-GCM</div>
          <div className="text-[11px] text-slate-500 mt-0.5">256-bit random DEK</div>
        </div>
        <div className="card p-4">
          <div className="flex items-center gap-1.5 text-[11px] font-mono text-slate-500 uppercase">
            <KeyRound className="w-3.5 h-3.5 text-cyan-600" /> Key Derivation
          </div>
          <div className="font-display font-bold text-slate-900 mt-1 text-base">PBKDF2-SHA256</div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {(envelope?.iterations ?? 0).toLocaleString()} rounds
          </div>
        </div>
        <div className="card p-4">
          <div className="flex items-center gap-1.5 text-[11px] font-mono text-slate-500 uppercase">
            <Fingerprint className="w-3.5 h-3.5 text-indigo-600" /> Key Fingerprint
          </div>
          <div className="font-mono font-bold text-slate-900 mt-1 text-xs sm:text-sm truncate">
            {envelope?.keyFingerprint}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {(storageAudit.vaultBytes / 1024).toFixed(2)} KB encrypted
          </div>
        </div>
        <div className="card p-4">
          <div className="flex items-center gap-1.5 text-[11px] font-mono text-slate-500 uppercase">
            <ScanLine className="w-3.5 h-3.5 text-emerald-600" /> Storage Audit
          </div>
          <div className={`font-display font-bold mt-1 text-base ${storageAudit.clean ? 'text-emerald-700' : 'text-rose-600'}`}>
            {storageAudit.clean ? '0 Plaintext Leaks' : `${storageAudit.flaggedKeys.length} Flagged`}
          </div>
          <button
            onClick={() => {
              const res = refreshStorageAudit();
              flash(res.clean ? 'ok' : 'err', res.clean ? 'Storage audit clean: zero plaintext keys.' : `Flagged: ${res.flaggedKeys.join(', ')}`);
            }}
            className="text-[11px] text-emerald-700 hover:underline mt-0.5 cursor-pointer font-medium"
          >
            Re-scan now
          </button>
        </div>
      </section>

      {/* Posture Checklist & Integrity Test */}
      <section className="card p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display font-bold text-lg text-slate-900">Security Posture & Integrity Check</h2>
            <p className="text-xs text-slate-500">Live cryptographic checks on your local encrypted vault.</p>
          </div>
          <button
            onClick={handleRunIntegrity}
            disabled={busy}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
          >
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            Run Integrity Self-Test
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {posture.checks.map((c) => (
            <div
              key={c.label}
              className={`p-3 rounded-xl border text-xs flex items-center justify-between gap-2 ${
                c.ok ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900' : 'bg-amber-50/70 border-amber-200 text-amber-900'
              }`}
            >
              <span className="font-medium">{c.label}</span>
              <span className="font-mono font-bold text-[10px] shrink-0">
                {c.ok ? `✓ +${c.points}` : `! +${c.points}`}
              </span>
            </div>
          ))}
        </div>

        {integrityOutput && (
          <div className="p-3 rounded-xl bg-slate-950 text-emerald-300 font-mono text-xs border border-slate-800">
            &gt; {integrityOutput}
          </div>
        )}
      </section>

      {/* Session & Privacy Defenses */}
      {cfg && (
        <section className="card p-5 sm:p-6 space-y-4">
          <h2 className="font-display font-bold text-lg text-slate-900">Session & Shoulder-Surfing Defenses</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
              <label className="text-xs font-semibold text-slate-800 block">Auto-Lock Inactivity Timeout</label>
              <select
                value={cfg.autoLockMinutes}
                onChange={(e) => updateSecurityConfig({ autoLockMinutes: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
              >
                <option value={1}>After 1 minute (Paranoid)</option>
                <option value={2}>After 2 minutes</option>
                <option value={5}>After 5 minutes (Recommended)</option>
                <option value={15}>After 15 minutes</option>
                <option value={30}>After 30 minutes</option>
                <option value={0}>Never (Not recommended)</option>
              </select>
              <p className="text-[11px] text-slate-500">
                Press <kbd className="px-1.5 py-0.5 rounded bg-white border border-slate-300 font-mono text-[10px]">Ctrl+Shift+L</kbd> anytime to lock immediately.
              </p>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
              <label className="text-xs font-semibold text-slate-800 block">Emergency Auto-Shred After Failed Attempts</label>
              <select
                value={cfg.maxFailedAttemptsBeforeWipe}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (val > 0 && !confirm(`Enable auto-shred after ${val} wrong unlock attempts? Your local vault will be wiped irreversibly if exceeded.`)) {
                    return;
                  }
                  updateSecurityConfig({ maxFailedAttemptsBeforeWipe: val });
                }}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
              >
                <option value={0}>Disabled (Cooldown lockout only — Safest)</option>
                <option value={5}>Wipe after 5 failed attempts</option>
                <option value={10}>Wipe after 10 failed attempts</option>
                <option value={15}>Wipe after 15 failed attempts</option>
              </select>
              <p className="text-[11px] text-slate-500">
                Progressive cooldown lockouts (15s → 15m) always stay active.
              </p>
            </div>

            <label className="flex items-start justify-between gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200/80 cursor-pointer">
              <div>
                <div className="text-xs font-semibold text-slate-800">Blur Screen When Switching Window</div>
                <div className="text-[11px] text-slate-500 mt-0.5">Covers screen with a frosted shield when app loses focus.</div>
              </div>
              <input
                type="checkbox"
                checked={cfg.blurOnWindowBlur}
                onChange={(e) => updateSecurityConfig({ blurOnWindowBlur: e.target.checked })}
                className="mt-0.5 h-4 w-4 accent-emerald-600"
              />
            </label>

            <label className="flex items-start justify-between gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200/80 cursor-pointer">
              <div>
                <div className="text-xs font-semibold text-slate-800">Instant-Lock When Tab Is Hidden</div>
                <div className="text-[11px] text-slate-500 mt-0.5">Zeroes RAM encryption keys whenever you switch browser tabs.</div>
              </div>
              <input
                type="checkbox"
                checked={cfg.lockOnTabHide}
                onChange={(e) => updateSecurityConfig({ lockOnTabHide: e.target.checked })}
                className="mt-0.5 h-4 w-4 accent-emerald-600"
              />
            </label>

            <div className="md:col-span-2 flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200/80">
              <div>
                <div className="text-xs font-semibold text-slate-800">Stealth Privacy Masking</div>
                <div className="text-[11px] text-slate-500">Blur sensitive money, diary, and stock figures while viewing in public.</div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={togglePrivacyMask}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    privacyMasked ? 'bg-emerald-600 text-white' : 'bg-white border border-slate-300 text-slate-700'
                  }`}
                >
                  {privacyMasked ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  {privacyMasked ? 'Masking ON' : 'Masking OFF'}
                </button>
                <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={cfg.defaultPrivacyMask}
                    onChange={(e) => updateSecurityConfig({ defaultPrivacyMask: e.target.checked })}
                    className="accent-emerald-600"
                  />
                  Start masked
                </label>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Two-Factor Authentication (TOTP) */}
      <section className="card p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className={`p-2 rounded-xl ${securityState?.totpEnabled ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>
              <Smartphone className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display font-bold text-lg text-slate-900">Two-Factor Authentication (TOTP)</h2>
              <p className="text-xs text-slate-500">RFC 6238 • 6-digit codes • Secret encrypted inside vault payload</p>
            </div>
          </div>
          <span
            className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${
              securityState?.totpEnabled ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
            }`}
          >
            {securityState?.totpEnabled ? 'ENABLED' : 'NOT ENABLED'}
          </span>
        </div>

        {securityState?.totpEnabled ? (
          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-emerald-900">
              Your vault requires both your <strong>Master Passphrase</strong> and a live <strong>6-digit Authenticator code</strong> to unlock.
            </div>
            <div className="flex items-center gap-2">
              <input
                type="password"
                value={disableTotpPw}
                onChange={(e) => setDisableTotpPw(e.target.value)}
                placeholder="Master passphrase"
                className="px-3 py-1.5 rounded-lg border border-emerald-300 bg-white text-xs"
              />
              <button
                onClick={handleDisableTotp}
                disabled={!disableTotpPw || busy}
                className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 disabled:opacity-40 text-white text-xs font-semibold cursor-pointer"
              >
                Disable 2FA
              </button>
            </div>
          </div>
        ) : (
          <div className="p-4 rounded-xl bg-slate-950 text-slate-100 space-y-3 border border-slate-800">
            <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
              <span>AUTHENTICATOR SETUP SECRET (BASE32)</span>
              <span className="text-cyan-400 tabular-nums">Rotates in {totpSecondsLeft}s</span>
            </div>
            <div className="font-mono text-sm font-bold text-cyan-300 tracking-wider break-all select-all">
              {formatTotpSecret(pendingTotpSecret)}
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => copy(pendingTotpSecret, setCopiedTotp)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold cursor-pointer"
              >
                {copiedTotp ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedTotp ? 'Copied!' : 'Copy Secret'}
              </button>
              <a
                href={buildOtpAuthUri(pendingTotpSecret)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/40 text-cyan-300 text-xs font-semibold"
              >
                Open in Authenticator App
              </a>
              <button
                type="button"
                onClick={() => setPendingTotpSecret(generateTotpSecret())}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-300 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Regenerate
              </button>
            </div>
            <div className="flex gap-2 pt-1">
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={totpCodeInput}
                onChange={(e) => setTotpCodeInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="Enter 6-digit code"
                className="flex-1 px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 font-mono text-sm tracking-[0.25em] text-center text-white focus:outline-none focus:border-cyan-400"
              />
              <button
                onClick={handleEnableTotp}
                disabled={totpCodeInput.length !== 6 || busy}
                className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 text-xs font-bold cursor-pointer"
              >
                Verify & Enable 2FA
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Key Rotation: Change Passphrase & Recovery Key */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="card p-5 sm:p-6 space-y-4">
          <h2 className="font-display font-bold text-lg text-slate-900">Change Master Passphrase</h2>
          <form onSubmit={handleChangePassphrase} className="space-y-3">
            {!usedRecoveryToUnlock && (
              <input
                type={showPwFields ? 'text' : 'password'}
                value={curPw}
                onChange={(e) => setCurPw(e.target.value)}
                placeholder="Current master passphrase"
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-mono"
              />
            )}
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-600">New Passphrase</span>
              <button
                type="button"
                onClick={() => {
                  const gen = generateStrongPassphrase(24);
                  setNextPw(gen);
                  setNextPwConfirm(gen);
                  setShowPwFields(true);
                }}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:text-emerald-600 cursor-pointer"
              >
                <Sparkles className="w-3 h-3" /> Generate Strong
              </button>
            </div>
            <input
              type={showPwFields ? 'text' : 'password'}
              value={nextPw}
              onChange={(e) => setNextPw(e.target.value)}
              placeholder="New passphrase (12+ chars)"
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-mono"
            />
            {nextPw && (
              <div className="text-[11px] font-mono text-slate-600">
                Strength: <strong>{nextPwAnalysis.label}</strong> ({nextPwAnalysis.entropyBits} bits • {nextPwAnalysis.crackTime})
              </div>
            )}
            <input
              type={showPwFields ? 'text' : 'password'}
              value={nextPwConfirm}
              onChange={(e) => setNextPwConfirm(e.target.value)}
              placeholder="Confirm new passphrase"
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-mono"
            />
            <div className="flex items-center justify-between">
              <label className="text-xs text-slate-600 inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showPwFields}
                  onChange={(e) => setShowPwFields(e.target.checked)}
                />
                Show characters
              </label>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
              >
                Rotate Passphrase
              </button>
            </div>
          </form>
        </section>

        <section className="card p-5 sm:p-6 space-y-4">
          <h2 className="font-display font-bold text-lg text-slate-900">Emergency Recovery Key</h2>
          <p className="text-xs text-slate-500">
            Generate a new 200-bit Recovery Key and immediately invalidate any previous recovery key.
          </p>
          <form onSubmit={handleRotateRecovery} className="space-y-3">
            <input
              type="password"
              value={recPw}
              onChange={(e) => setRecPw(e.target.value)}
              placeholder="Confirm current master passphrase"
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-mono"
            />
            <button
              type="submit"
              disabled={!recPw || busy}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 disabled:opacity-45 text-amber-900 text-xs font-semibold cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              Regenerate Recovery Key
            </button>
          </form>

          {newRecoveryKey && (
            <div className="p-3.5 rounded-xl bg-slate-950 border border-emerald-500/40 space-y-2">
              <div className="text-[10px] font-mono text-emerald-400">NEW RECOVERY KEY — SAVE NOW</div>
              <div className="font-mono text-xs text-emerald-200 break-all select-all">{newRecoveryKey}</div>
              <div className="flex gap-2">
                <button
                  onClick={() => copy(newRecoveryKey, setCopiedRec)}
                  className="px-2.5 py-1 rounded bg-slate-800 text-white text-[11px] font-semibold cursor-pointer"
                >
                  {copiedRec ? 'Copied!' : 'Copy'}
                </button>
                <button
                  onClick={() =>
                    triggerFileDownload(
                      `LankaLife Recovery Key (${new Date().toISOString()}):\n\n${newRecoveryKey}\n`,
                      `lankalife-recovery-key-${new Date().toISOString().slice(0, 10)}.txt`,
                      'text/plain'
                    )
                  }
                  className="px-2.5 py-1 rounded bg-slate-800 text-cyan-300 text-[11px] font-semibold cursor-pointer"
                >
                  Download .txt
                </button>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Encrypted Backup Export / Import */}
      <section className="card p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2">
          <FileKey2 className="w-5 h-5 text-emerald-600" />
          <h2 className="font-display font-bold text-lg text-slate-900">Encrypted Backups (.llvault)</h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <form onSubmit={handleExportEncrypted} className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
            <div className="text-xs font-bold text-slate-800">Export Password-Protected Backup</div>
            <p className="text-[11px] text-slate-500">
              Sealed with independent AES-256-GCM + PBKDF2-600K so it is safe to store on Drive or USB.
            </p>
            <input
              type="password"
              value={backupPw}
              onChange={(e) => setBackupPw(e.target.value)}
              placeholder="Backup encryption passphrase (10+ chars)"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-mono"
            />
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export .llvault Backup
            </button>
          </form>

          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
            <div className="text-xs font-bold text-slate-800">Restore Encrypted Backup</div>
            <p className="text-[11px] text-slate-500">
              Select a <code className="font-mono">.llvault</code> file and enter the password used during export.
            </p>
            <button
              type="button"
              onClick={() => importFileRef.current?.click()}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-xs font-semibold cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              {pendingImportName || 'Choose .llvault File'}
            </button>
            <input ref={importFileRef} type="file" accept=".llvault,application/json" onChange={handleBackupFilePicked} className="hidden" />
            {pendingImportRaw && (
              <div className="flex gap-2">
                <input
                  type="password"
                  value={importPw}
                  onChange={(e) => setImportPw(e.target.value)}
                  placeholder="Backup passphrase"
                  className="flex-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-mono"
                />
                <button
                  onClick={handleImportEncrypted}
                  disabled={!importPw || busy}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold cursor-pointer disabled:opacity-40"
                >
                  Decrypt & Restore
                </button>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Encrypted Audit Log */}
      <section className="card p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Activity className="w-5 h-5 text-slate-700" />
            <h2 className="font-display font-bold text-lg text-slate-900">Encrypted Security Audit Log</h2>
          </div>
          <div className="flex gap-1">
            {(['all', 'warning', 'critical'] as const).map((f) => (
              <button
                key={f}
                onClick={() => setAuditFilter(f)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold capitalize cursor-pointer ${
                  auditFilter === f ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {f}
              </button>
            ))}
          </div>
        </div>
        <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 border border-slate-200/80 rounded-xl">
          {filteredAudit.length === 0 ? (
            <div className="p-4 text-xs text-slate-500 text-center">No matching security events recorded.</div>
          ) : (
            filteredAudit.map((evt) => (
              <div key={evt.id} className="px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      evt.severity === 'critical'
                        ? 'bg-rose-500'
                        : evt.severity === 'warning'
                        ? 'bg-amber-500'
                        : 'bg-emerald-500'
                    }`}
                  />
                  <span className="font-mono text-[11px] font-semibold text-slate-700 shrink-0">{evt.action}</span>
                  <span className="text-slate-600 truncate">{evt.detail}</span>
                </div>
                <span className="font-mono text-[10px] text-slate-400 shrink-0">
                  {new Date(evt.timestamp).toLocaleString()}
                </span>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Threat Model & Reality Check */}
      <section className="card p-5 sm:p-6 bg-slate-950 text-slate-200 border-slate-800 space-y-2.5">
        <h2 className="font-display font-bold text-base text-white flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-400" />
          Honest Security Architecture Summary
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs leading-relaxed">
          <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25">
            <div className="font-semibold text-emerald-300 mb-1">Protected Against</div>
            <ul className="space-y-1 text-slate-300 list-disc list-inside">
              <li>Others opening this URL / browser without your passphrase & 2FA</li>
              <li>Inspecting <code className="font-mono">localStorage</code>, DevTools storage, or exported backups</li>
              <li>Tampering with stored ciphertext (AES-GCM auth tag rejects it)</li>
              <li>Brute-force guessing (PBKDF2 600K + exponential lockout)</li>
              <li>Shoulder-surfing & alt-tab previews (Privacy Shield + Masking)</li>
            </ul>
          </div>
          <div className="p-3 rounded-xl bg-slate-900 border border-slate-800">
            <div className="font-semibold text-amber-300 mb-1">Important Limits (Client-Side)</div>
            <ul className="space-y-1 text-slate-400 list-disc list-inside">
              <li>Data stays encrypted in THIS browser only (no cross-device cloud sync yet).</li>
              <li>A compromised OS, keylogger, or malicious browser extension can read unlocked tabs.</li>
              <li>For multi-device login + server enforcement, pair with Cloudflare Access / Vercel Auth + E2EE database.</li>
            </ul>
          </div>
        </div>
      </section>

      {/* Danger Zone: Crypto-Shred */}
      <section className="rounded-2xl border border-rose-300 bg-rose-50/70 p-5 sm:p-6 space-y-3">
        <div className="flex items-center gap-2 text-rose-800">
          <ShieldOff className="w-5 h-5" />
          <h2 className="font-display font-bold text-lg">Emergency Danger Zone — Crypto-Shred Vault</h2>
        </div>
        <p className="text-xs text-rose-700 leading-relaxed">
          Overwrites your vault ciphertext with random cryptographic noise and removes all keys from this browser.
          Type <code className="font-mono font-bold">SHRED NOW</code> to permanently destroy everything.
        </p>
        <div className="flex flex-wrap gap-2">
          <input
            type="text"
            value={shredConfirm}
            onChange={(e) => setShredConfirm(e.target.value)}
            placeholder="SHRED NOW"
            className="px-3 py-2 rounded-xl border border-rose-300 bg-white font-mono text-xs text-rose-900"
          />
          <button
            disabled={shredConfirm.trim().toUpperCase() !== 'SHRED NOW'}
            onClick={() => {
              shredVaultCompletely();
              setShredConfirm('');
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-35 text-white text-xs font-bold cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
            Shred & Destroy Vault
          </button>
        </div>
      </section>
    </div>
  );
}
