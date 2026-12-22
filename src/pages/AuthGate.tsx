import React, { useEffect, useMemo, useState } from 'react';
import {
  ShieldCheck,
  ShieldAlert,
  Lock,
  Unlock,
  KeyRound,
  Eye,
  EyeOff,
  Sparkles,
  Copy,
  Check,
  Download,
  AlertTriangle,
  Fingerprint,
  Smartphone,
  RefreshCw,
  Trash2,
  ArrowRight,
  Cpu,
  Clock,
  ShieldOff,
} from 'lucide-react';
import { useSecurity } from '../context/SecurityContext';
import {
  PBKDF2_ITERATIONS,
  analyzePassphrase,
  buildOtpAuthUri,
  formatTotpSecret,
  generateStrongPassphrase,
  generateTotpSecret,
  triggerFileDownload,
} from '../utils/crypto';

export function AuthGate() {
  const {
    status,
    envelope,
    lockout,
    legacyDetected,
    vaultError,
    lastLockReason,
    onboardingRecoveryKey,
    finishOnboarding,
    createVault,
    unlockWithPassphrase,
    unlockWithRecoveryKey,
    enableTotp,
    shredVaultCompletely,
  } = useSecurity();

  // Shared UI state
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [capsLockOn, setCapsLockOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Setup state
  const [newPass, setNewPass] = useState('');
  const [confirmPass, setConfirmPass] = useState('');
  const [showNewPass, setShowNewPass] = useState(false);
  const [setupMode, setSetupMode] = useState<'migrate' | 'fresh' | 'sample'>(
    legacyDetected ? 'migrate' : 'fresh'
  );
  const [copiedGen, setCopiedGen] = useState(false);

  // Onboarding Step 2 (Recovery Key) & Step 3 (Optional 2FA)
  const [onboardingStep, setOnboardingStep] = useState<'recovery' | 'totp'>('recovery');
  const [recoverySavedConfirmed, setRecoverySavedConfirmed] = useState(false);
  const [copiedRecovery, setCopiedRecovery] = useState(false);
  const [totpSecret, setTotpSecret] = useState<string>(() => generateTotpSecret());
  const [totpVerifyCode, setTotpVerifyCode] = useState('');
  const [copiedTotpSecret, setCopiedTotpSecret] = useState(false);
  const [totpDone, setTotpDone] = useState(false);

  // Unlock state
  const [unlockTab, setUnlockTab] = useState<'passphrase' | 'recovery'>('passphrase');
  const [passInput, setPassInput] = useState('');
  const [showPassInput, setShowPassInput] = useState(false);
  const [totpInput, setTotpInput] = useState('');
  const [recoveryInput, setRecoveryInput] = useState('');

  // Danger shred modal
  const [shredModalOpen, setShredModalOpen] = useState(false);
  const [shredConfirmText, setShredConfirmText] = useState('');

  useEffect(() => {
    setSetupMode(legacyDetected ? 'migrate' : 'fresh');
  }, [legacyDetected]);

  // Live timer for lockout countdown + TOTP 30s bar
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 500);
    return () => window.clearInterval(id);
  }, []);

  const lockedSecondsLeft = useMemo(() => {
    if (lockout.lockedUntil <= nowMs) return 0;
    return Math.ceil((lockout.lockedUntil - nowMs) / 1000);
  }, [lockout.lockedUntil, nowMs]);

  const totpSecondsLeft = 30 - (Math.floor(nowMs / 1000) % 30);
  const passAnalysis = useMemo(() => analyzePassphrase(newPass), [newPass]);

  const handleCapsCheck = (e: React.KeyboardEvent<HTMLInputElement>) => {
    setCapsLockOn(e.getModifierState('CapsLock'));
  };

  const handleGeneratePassphrase = () => {
    const generated = generateStrongPassphrase(24);
    setNewPass(generated);
    setConfirmPass(generated);
    setShowNewPass(true);
    setCopiedGen(false);
    setError(null);
  };

  const copyText = async (text: string, onDone: (v: boolean) => void) => {
    try {
      await navigator.clipboard.writeText(text);
      onDone(true);
      window.setTimeout(() => onDone(false), 2000);
    } catch {
      onDone(false);
    }
  };

  const handleSetupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (newPass.length < 10) {
      setError('Use a master passphrase of at least 10 characters (12+ recommended).');
      return;
    }
    if (newPass !== confirmPass) {
      setError('Passphrases do not match.');
      return;
    }

    setBusy(true);
    try {
      await createVault(newPass, setupMode, {
        config: {
          autoLockMinutes: 5,
          blurOnWindowBlur: true,
        },
      });
      setNewPass('');
      setConfirmPass('');
      setOnboardingStep('recovery');
      setRecoverySavedConfirmed(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to initialize encrypted vault.');
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadRecovery = () => {
    if (!onboardingRecoveryKey) return;
    const text = [
      'LANKALIFE ZERO-KNOWLEDGE VAULT — EMERGENCY RECOVERY KEY',
      '========================================================',
      `Created: ${new Date().toISOString()}`,
      `Vault Fingerprint: ${envelope?.keyFingerprint ?? 'N/A'}`,
      `Cipher: AES-256-GCM / PBKDF2-SHA256 (${PBKDF2_ITERATIONS.toLocaleString()} iterations)`,
      '',
      'RECOVERY KEY (STORE OFFLINE — NEVER SHARE):',
      onboardingRecoveryKey,
      '',
      'Keep this file somewhere safe and offline (e.g., printed or encrypted USB).',
      'Anyone with this key can decrypt your LankaLife Vault on this device.',
    ].join('\n');
    triggerFileDownload(text, `lankalife-recovery-key-${new Date().toISOString().slice(0, 10)}.txt`, 'text/plain');
    setRecoverySavedConfirmed(true);
  };

  const handleEnableOnboardingTotp = async () => {
    setError(null);
    setBusy(true);
    try {
      const res = await enableTotp(totpSecret, totpVerifyCode);
      if (!res.ok) {
        setError(res.error || 'Could not verify 2FA code.');
      } else {
        setTotpDone(true);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (lockedSecondsLeft > 0) return;
    setError(null);
    setBusy(true);
    try {
      if (unlockTab === 'passphrase') {
        const res = await unlockWithPassphrase(passInput, envelope?.totpEnabled ? totpInput : undefined);
        if (!res.ok) {
          setError(res.error || 'Authentication failed.');
          setTotpInput('');
        } else {
          setPassInput('');
          setTotpInput('');
        }
      } else {
        const res = await unlockWithRecoveryKey(recoveryInput);
        if (!res.ok) {
          setError(res.error || 'Invalid recovery key.');
        } else {
          setRecoveryInput('');
        }
      }
    } finally {
      setBusy(false);
    }
  };

  const handleShred = () => {
    if (shredConfirmText.trim().toUpperCase() !== 'DELETE VAULT') return;
    shredVaultCompletely();
    setShredModalOpen(false);
    setShredConfirmText('');
    setError(null);
  };

  const strengthColor =
    passAnalysis.label === 'Fortress'
      ? 'bg-emerald-400'
      : passAnalysis.label === 'Strong'
      ? 'bg-teal-400'
      : passAnalysis.label === 'Fair'
      ? 'bg-amber-400'
      : 'bg-rose-500';

  const strengthTextColor =
    passAnalysis.label === 'Fortress'
      ? 'text-emerald-300'
      : passAnalysis.label === 'Strong'
      ? 'text-teal-300'
      : passAnalysis.label === 'Fair'
      ? 'text-amber-300'
      : 'text-rose-400';

  return (
    <div className="min-h-screen w-full relative overflow-hidden bg-[#05080f] text-slate-100 flex flex-col">
      {/* Subtle cyber grid & ambient glow */}
      <div className="pointer-events-none absolute inset-0 cyber-grid opacity-35" />
      <div className="pointer-events-none absolute -top-40 left-1/2 -translate-x-1/2 w-[780px] h-[420px] rounded-full bg-emerald-500/12 blur-[120px]" />
      <div className="pointer-events-none absolute bottom-0 right-0 w-[420px] h-[360px] rounded-full bg-cyan-500/10 blur-[110px]" />

      {/* Top security telemetry bar */}
      <header className="relative z-10 border-b border-slate-800/80 bg-[#05080f]/80 backdrop-blur-md">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-emerald-400 to-cyan-500 flex items-center justify-center shadow-lg shadow-emerald-950/60">
              <ShieldCheck className="w-4 h-4 text-slate-950 stroke-[2.5]" />
            </div>
            <div className="flex items-center gap-2">
              <span className="font-display font-bold text-sm tracking-tight text-white">LankaLife Vault</span>
              <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-emerald-500/10 text-emerald-300 border border-emerald-500/25">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                ZERO-KNOWLEDGE
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 text-[10px] sm:text-[11px] font-mono text-slate-400">
            <span className="hidden md:inline-flex items-center gap-1 px-2 py-1 rounded-md bg-slate-900/90 border border-slate-800">
              <Cpu className="w-3 h-3 text-cyan-400" />
              AES-256-GCM
            </span>
            <span className="hidden sm:inline-flex items-center gap-1 px-2 py-1 rounded-md bg-slate-900/90 border border-slate-800">
              <KeyRound className="w-3 h-3 text-emerald-400" />
              PBKDF2-{(PBKDF2_ITERATIONS / 1000).toFixed(0)}K
            </span>
            <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-slate-900/90 border border-slate-800 tabular-nums">
              <Clock className="w-3 h-3 text-slate-400" />
              {new Date(nowMs).toLocaleTimeString('en-US', { hour12: false })}
            </span>
          </div>
        </div>
      </header>

      {/* Main content */}
      <main className="relative z-10 flex-1 flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-lg">
          {/* ========================================================== */}
          {/* CORRUPTED VAULT VIEW                                        */}
          {/* ========================================================== */}
          {status === 'corrupted' && (
            <div className="rounded-2xl border border-rose-500/40 bg-slate-950/90 backdrop-blur-xl shadow-2xl shadow-black/60 p-6 sm:p-8 space-y-5">
              <div className="flex items-start gap-3">
                <div className="p-2.5 rounded-xl bg-rose-500/15 text-rose-400 border border-rose-500/30">
                  <ShieldAlert className="w-6 h-6" />
                </div>
                <div>
                  <h1 className="font-display text-xl font-bold text-white">Vault Integrity Alert</h1>
                  <p className="text-xs text-rose-300 mt-1 leading-relaxed">
                    {vaultError || 'Stored vault data could not be validated. It may have been tampered with or corrupted.'}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShredModalOpen(true)}
                className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-sm font-semibold cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                Crypto-Shred & Create Fresh Vault
              </button>
            </div>
          )}

          {/* ========================================================== */}
          {/* ONBOARDING STEP 2 & 3: RECOVERY KEY + OPTIONAL 2FA         */}
          {/* ========================================================== */}
          {status === 'unlocked' && onboardingRecoveryKey && (
            <div className="rounded-2xl border border-emerald-500/30 bg-slate-950/90 backdrop-blur-xl shadow-2xl shadow-black/70 overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-800/90 flex items-center justify-between bg-emerald-500/5">
                <div className="flex items-center gap-2.5">
                  <ShieldCheck className="w-5 h-5 text-emerald-400" />
                  <span className="font-display font-bold text-sm text-white">
                    {onboardingStep === 'recovery' ? 'Step 2 of 3 — Save Recovery Key' : 'Step 3 of 3 — Optional 2FA'}
                  </span>
                </div>
                <span className="text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                  Vault Encrypted
                </span>
              </div>

              {onboardingStep === 'recovery' ? (
                <div className="p-6 sm:p-7 space-y-5">
                  <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs leading-relaxed flex items-start gap-2.5">
                    <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    <span>
                      This <strong className="text-white">200-bit Recovery Key</strong> is the ONLY way to recover your
                      encrypted data if you forget your master passphrase. It will never be shown again.
                    </span>
                  </div>

                  <div className="p-4 rounded-xl bg-slate-900 border border-slate-700/80">
                    <div className="text-[10px] font-mono uppercase tracking-widest text-slate-400 mb-2">
                      Emergency Recovery Key
                    </div>
                    <div className="font-mono text-sm sm:text-base font-bold text-emerald-300 tracking-wider break-all select-all leading-relaxed">
                      {onboardingRecoveryKey}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => copyText(onboardingRecoveryKey, setCopiedRecovery)}
                      className="inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-semibold border border-slate-700 cursor-pointer"
                    >
                      {copiedRecovery ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                      {copiedRecovery ? 'Copied!' : 'Copy Key'}
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadRecovery}
                      className="inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-semibold border border-slate-700 cursor-pointer"
                    >
                      <Download className="w-4 h-4 text-cyan-400" />
                      Download .txt
                    </button>
                  </div>

                  <label className="flex items-start gap-2.5 text-xs text-slate-300 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={recoverySavedConfirmed}
                      onChange={(e) => setRecoverySavedConfirmed(e.target.checked)}
                      className="mt-0.5 accent-emerald-500 rounded"
                    />
                    <span>I have stored my Recovery Key safely offline and understand it cannot be recovered if lost.</span>
                  </label>

                  <button
                    type="button"
                    disabled={!recoverySavedConfirmed}
                    onClick={() => setOnboardingStep('totp')}
                    className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 disabled:cursor-not-allowed text-slate-950 font-bold text-sm transition-colors cursor-pointer"
                  >
                    Continue to 2FA Setup
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <div className="p-6 sm:p-7 space-y-5">
                  <div className="flex items-start gap-3">
                    <div className="p-2.5 rounded-xl bg-cyan-500/15 text-cyan-300 border border-cyan-500/25">
                      <Smartphone className="w-5 h-5" />
                    </div>
                    <div>
                      <h2 className="font-display font-bold text-white text-base">Authenticator 2FA (RFC 6238)</h2>
                      <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">
                        Add an extra 6-digit code from Google Authenticator, Authy, 1Password, or Bitwarden. The secret is
                        encrypted inside your AES-256-GCM vault.
                      </p>
                    </div>
                  </div>

                  {totpDone ? (
                    <div className="p-4 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-200 text-xs flex items-center gap-2.5">
                      <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span>2FA Authenticator verified and enabled! Every future unlock will require both your passphrase and 6-digit code.</span>
                    </div>
                  ) : (
                    <>
                      <div className="p-4 rounded-xl bg-slate-900 border border-slate-700/80 space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
                            Manual Setup Key (Base32)
                          </span>
                          <span className="text-[10px] font-mono text-cyan-400 tabular-nums">
                            Rotates in {totpSecondsLeft}s
                          </span>
                        </div>
                        <div className="font-mono text-sm font-bold text-cyan-300 tracking-wider break-all select-all">
                          {formatTotpSecret(totpSecret)}
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => copyText(totpSecret, setCopiedTotpSecret)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold text-slate-200 cursor-pointer"
                          >
                            {copiedTotpSecret ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                            {copiedTotpSecret ? 'Copied' : 'Copy Secret'}
                          </button>
                          <a
                            href={buildOtpAuthUri(totpSecret)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/30 text-[11px] font-semibold text-cyan-300"
                          >
                            Open in Authenticator App
                          </a>
                          <button
                            type="button"
                            onClick={() => {
                              setTotpSecret(generateTotpSecret());
                              setTotpVerifyCode('');
                            }}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold text-slate-300 cursor-pointer"
                          >
                            <RefreshCw className="w-3 h-3" />
                            New Key
                          </button>
                        </div>
                      </div>

                      <div className="flex gap-2.5">
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={6}
                          value={totpVerifyCode}
                          onChange={(e) => setTotpVerifyCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                          placeholder="000000"
                          className="flex-1 px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-center font-mono text-lg tracking-[0.35em] text-white placeholder:text-slate-600 focus:outline-none focus:border-cyan-400"
                        />
                        <button
                          type="button"
                          disabled={totpVerifyCode.length !== 6 || busy}
                          onClick={handleEnableOnboardingTotp}
                          className="px-4 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-40 text-slate-950 text-xs font-bold cursor-pointer"
                        >
                          {busy ? 'Checking...' : 'Verify & Enable'}
                        </button>
                      </div>
                    </>
                  )}

                  {error && (
                    <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs">
                      {error}
                    </div>
                  )}

                  <div className="flex gap-3">
                    <button
                      type="button"
                      onClick={finishOnboarding}
                      className="flex-1 inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm cursor-pointer"
                    >
                      <Unlock className="w-4 h-4" />
                      {totpDone ? 'Enter Secured Vault' : 'Skip 2FA & Enter Vault'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ========================================================== */}
          {/* INITIAL SETUP VIEW (NO VAULT YET)                          */}
          {/* ========================================================== */}
          {status === 'uninitialized' && (
            <div className="rounded-2xl border border-slate-800 bg-slate-950/90 backdrop-blur-xl shadow-2xl shadow-black/70 overflow-hidden">
              <div className="px-6 pt-6 pb-5 border-b border-slate-800/80 text-center">
                <div className="inline-flex h-14 w-14 rounded-2xl bg-gradient-to-br from-emerald-500/20 to-cyan-500/20 border border-emerald-500/35 items-center justify-center mb-3 shadow-lg shadow-emerald-950/50">
                  <Lock className="w-7 h-7 text-emerald-400" />
                </div>
                <h1 className="font-display text-2xl font-bold text-white tracking-tight">
                  Authorize & Encrypt Your Vault
                </h1>
                <p className="text-xs text-slate-400 mt-1.5 max-w-sm mx-auto leading-relaxed">
                  Lock your diary, finances, tasks, and stocks behind client-side <strong className="text-slate-200">AES-256-GCM</strong> encryption so only you can read them.
                </p>
              </div>

              <form onSubmit={handleSetupSubmit} className="p-6 space-y-5">
                {legacyDetected && (
                  <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs flex items-start gap-2.5 leading-relaxed">
                    <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    <span>
                      Unencrypted LankaLife data was found in this browser. Creating your vault will{' '}
                      <strong className="text-white">encrypt it immediately</strong> and shred the plaintext copy.
                    </span>
                  </div>
                )}

                {lastLockReason && (
                  <div className="p-3 rounded-xl bg-slate-900 border border-slate-700 text-slate-300 text-xs">
                    {lastLockReason}
                  </div>
                )}

                {/* Master Passphrase */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-slate-200">Create Master Passphrase</label>
                    <button
                      type="button"
                      onClick={handleGeneratePassphrase}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-cyan-400 hover:text-cyan-300 cursor-pointer"
                    >
                      <Sparkles className="w-3 h-3" />
                      Generate 24-char Strong Key
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      type={showNewPass ? 'text' : 'password'}
                      autoFocus
                      autoComplete="new-password"
                      value={newPass}
                      onChange={(e) => setNewPass(e.target.value)}
                      onKeyUp={handleCapsCheck}
                      placeholder="Enter a strong passphrase (12+ chars)"
                      className="w-full px-4 py-3 pr-20 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white font-mono placeholder:font-sans placeholder:text-slate-500 focus:outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-500/20"
                    />
                    <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                      {newPass && (
                        <button
                          type="button"
                          onClick={() => copyText(newPass, setCopiedGen)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
                          title="Copy passphrase"
                        >
                          {copiedGen ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setShowNewPass((s) => !s)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
                        aria-label="Toggle visibility"
                      >
                        {showNewPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  {/* Entropy / Strength Meter */}
                  {newPass && (
                    <div className="space-y-2 pt-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className={`font-semibold ${strengthTextColor}`}>
                          Strength: {passAnalysis.label} ({passAnalysis.entropyBits} bits)
                        </span>
                        <span className="text-slate-400 font-mono">Crack est: {passAnalysis.crackTime}</span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full transition-all duration-300 ${strengthColor}`}
                          style={{ width: `${passAnalysis.score}%` }}
                        />
                      </div>
                      <div className="grid grid-cols-3 gap-1.5 text-[10px] font-mono">
                        {[
                          ['12+ chars', passAnalysis.checks.length],
                          ['A-Z upper', passAnalysis.checks.upper],
                          ['a-z lower', passAnalysis.checks.lower],
                          ['0-9 digit', passAnalysis.checks.number],
                          ['Symbol', passAnalysis.checks.symbol],
                          ['Non-common', passAnalysis.checks.noCommon],
                        ].map(([label, ok]) => (
                          <div
                            key={String(label)}
                            className={`px-2 py-1 rounded-md border flex items-center gap-1 ${
                              ok
                                ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300'
                                : 'bg-slate-900 border-slate-800 text-slate-500'
                            }`}
                          >
                            <span>{ok ? '✓' : '·'}</span>
                            <span>{label}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Confirm Passphrase */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-200">Confirm Passphrase</label>
                  <input
                    type={showNewPass ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={confirmPass}
                    onChange={(e) => setConfirmPass(e.target.value)}
                    onKeyUp={handleCapsCheck}
                    placeholder="Re-enter master passphrase"
                    className="w-full px-4 py-3 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white font-mono placeholder:font-sans placeholder:text-slate-500 focus:outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-500/20"
                  />
                </div>

                {capsLockOn && (
                  <div className="text-[11px] text-amber-300 flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5" /> Caps Lock is ON
                  </div>
                )}

                {/* Initial Data Choice */}
                <div className="space-y-2">
                  <label className="text-xs font-semibold text-slate-300">Vault Contents</label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {legacyDetected && (
                      <button
                        type="button"
                        onClick={() => setSetupMode('migrate')}
                        className={`sm:col-span-2 text-left p-3 rounded-xl border text-xs transition-all cursor-pointer ${
                          setupMode === 'migrate'
                            ? 'bg-emerald-500/15 border-emerald-500/50 text-white'
                            : 'bg-slate-900 border-slate-800 text-slate-400 hover:border-slate-700'
                        }`}
                      >
                        <div className="font-semibold">Encrypt & Migrate Existing Data (Recommended)</div>
                        <div className="text-[11px] text-slate-400 mt-0.5">Moves current entries into vault & shreds plaintext key.</div>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setSetupMode('fresh')}
                      className={`text-left p-3 rounded-xl border text-xs transition-all cursor-pointer ${
                        setupMode === 'fresh'
                          ? 'bg-emerald-500/15 border-emerald-500/50 text-white'
                          : 'bg-slate-900 border-slate-800 text-slate-400 hover:border-slate-700'
                      }`}
                    >
                      <div className="font-semibold">Start Fresh (Empty)</div>
                      <div className="text-[11px] text-slate-400 mt-0.5">Private blank workspace.</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSetupMode('sample')}
                      className={`text-left p-3 rounded-xl border text-xs transition-all cursor-pointer ${
                        setupMode === 'sample'
                          ? 'bg-emerald-500/15 border-emerald-500/50 text-white'
                          : 'bg-slate-900 border-slate-800 text-slate-400 hover:border-slate-700'
                      }`}
                    >
                      <div className="font-semibold">Load Encrypted Sample</div>
                      <div className="text-[11px] text-slate-400 mt-0.5">Demo data encrypted at rest.</div>
                    </button>
                  </div>
                </div>

                {error && (
                  <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/35 text-rose-300 text-xs flex items-center gap-2">
                    <ShieldAlert className="w-4 h-4 shrink-0" />
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 font-bold text-sm transition-colors shadow-lg shadow-emerald-950/50 cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4" />
                  {busy ? 'Deriving 600K PBKDF2 Key...' : 'Create Encrypted Vault'}
                </button>
              </form>
            </div>
          )}

          {/* ========================================================== */}
          {/* LOCKED AUTHORIZE GATE (EXISTING VAULT)                     */}
          {/* ========================================================== */}
          {status === 'locked' && envelope && (
            <div className="rounded-2xl border border-slate-800 bg-slate-950/90 backdrop-blur-xl shadow-2xl shadow-black/70 overflow-hidden">
              {/* Top shield header */}
              <div className="px-6 pt-7 pb-5 text-center border-b border-slate-800/80 relative">
                <div className="inline-flex h-16 w-16 rounded-2xl bg-gradient-to-br from-emerald-500/20 via-slate-900 to-cyan-500/15 border border-emerald-500/35 items-center justify-center mb-3 shadow-xl shadow-emerald-950/40 relative">
                  <Lock className="w-7 h-7 text-emerald-400" />
                  <span className="absolute -bottom-1 -right-1 h-4 w-4 rounded-full bg-slate-950 border border-emerald-500/50 flex items-center justify-center">
                    <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                  </span>
                </div>
                <h1 className="font-display text-2xl font-bold text-white tracking-tight">Authorization Required</h1>
                <p className="text-xs text-slate-400 mt-1">
                  All records are encrypted at rest. Authenticate to decrypt session.
                </p>

                {/* Vault fingerprint strip */}
                <div className="mt-3.5 inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-900 border border-slate-800 text-[10px] font-mono text-slate-300">
                  <Fingerprint className="w-3.5 h-3.5 text-cyan-400" />
                  <span>FP: {envelope.keyFingerprint}</span>
                  {envelope.totpEnabled && (
                    <span className="px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                      2FA ON
                    </span>
                  )}
                </div>
              </div>

              <div className="p-6 space-y-4">
                {lastLockReason && (
                  <div className="p-2.5 rounded-xl bg-slate-900/90 border border-slate-800 text-slate-400 text-[11px] text-center">
                    {lastLockReason}
                  </div>
                )}

                {lockedSecondsLeft > 0 && (
                  <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/35 text-rose-200 text-xs flex items-center gap-2.5">
                    <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
                    <div>
                      <div className="font-semibold">Brute-Force Protection Active</div>
                      <div className="text-[11px] text-rose-300 font-mono mt-0.5">
                        Retry allowed in {lockedSecondsLeft}s ({lockout.failedAttempts} failed attempts)
                      </div>
                    </div>
                  </div>
                )}

                {/* Mode tabs */}
                <div className="grid grid-cols-2 p-1 rounded-xl bg-slate-900 border border-slate-800">
                  <button
                    type="button"
                    onClick={() => {
                      setUnlockTab('passphrase');
                      setError(null);
                    }}
                    className={`py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                      unlockTab === 'passphrase'
                        ? 'bg-slate-800 text-white shadow-sm'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Master Passphrase
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setUnlockTab('recovery');
                      setError(null);
                    }}
                    className={`py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                      unlockTab === 'recovery'
                        ? 'bg-slate-800 text-white shadow-sm'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Recovery Key
                  </button>
                </div>

                <form onSubmit={handleUnlock} className="space-y-4">
                  {unlockTab === 'passphrase' ? (
                    <>
                      <div className="space-y-1.5">
                        <label className="text-xs font-semibold text-slate-300">Master Passphrase</label>
                        <div className="relative">
                          <input
                            type={showPassInput ? 'text' : 'password'}
                            autoFocus
                            autoComplete="current-password"
                            disabled={lockedSecondsLeft > 0 || busy}
                            value={passInput}
                            onChange={(e) => setPassInput(e.target.value)}
                            onKeyUp={handleCapsCheck}
                            placeholder="Enter vault passphrase"
                            className="w-full px-4 py-3 pr-11 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white font-mono placeholder:font-sans placeholder:text-slate-500 focus:outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-500/20 disabled:opacity-50"
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassInput((s) => !s)}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-400 hover:text-white cursor-pointer"
                            aria-label="Toggle password visibility"
                          >
                            {showPassInput ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>

                      {envelope.totpEnabled && (
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between">
                            <label className="text-xs font-semibold text-cyan-300 flex items-center gap-1.5">
                              <Smartphone className="w-3.5 h-3.5" />
                              6-Digit Authenticator Code
                            </label>
                            <span className="text-[10px] font-mono text-slate-500 tabular-nums">
                              Window: {totpSecondsLeft}s
                            </span>
                          </div>
                          <input
                            type="text"
                            inputMode="numeric"
                            maxLength={6}
                            disabled={lockedSecondsLeft > 0 || busy}
                            value={totpInput}
                            onChange={(e) => setTotpInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                            placeholder="000000"
                            className="w-full px-4 py-3 rounded-xl bg-slate-900 border border-cyan-500/40 text-center font-mono text-xl tracking-[0.4em] text-cyan-200 placeholder:text-slate-600 focus:outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-500/20 disabled:opacity-50"
                          />
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-amber-300">Emergency Recovery Key</label>
                      <input
                        type="text"
                        autoFocus
                        disabled={lockedSecondsLeft > 0 || busy}
                        value={recoveryInput}
                        onChange={(e) => setRecoveryInput(e.target.value.toUpperCase())}
                        placeholder="XXXXX-XXXXX-XXXXX-XXXXX-..."
                        className="w-full px-4 py-3 rounded-xl bg-slate-900 border border-amber-500/40 text-sm text-amber-200 font-mono tracking-wider placeholder:text-slate-600 focus:outline-none focus:border-amber-400 disabled:opacity-50"
                      />
                      <p className="text-[11px] text-slate-400">
                        Bypasses 2FA for emergency recovery. Rotate your passphrase immediately after unlocking.
                      </p>
                    </div>
                  )}

                  {capsLockOn && (
                    <div className="text-[11px] text-amber-300 flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5" /> Caps Lock is ON
                    </div>
                  )}

                  {error && (
                    <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/35 text-rose-300 text-xs flex items-start gap-2">
                      <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{error}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={
                      lockedSecondsLeft > 0 ||
                      busy ||
                      (unlockTab === 'passphrase'
                        ? !passInput || (envelope.totpEnabled && totpInput.length !== 6)
                        : !recoveryInput.trim())
                    }
                    className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-45 disabled:cursor-not-allowed text-slate-950 font-bold text-sm transition-colors shadow-lg shadow-emerald-950/50 cursor-pointer"
                  >
                    <Unlock className="w-4 h-4" />
                    {busy ? 'Decrypting & Verifying...' : lockedSecondsLeft > 0 ? `Locked (${lockedSecondsLeft}s)` : 'Decrypt & Authorize'}
                  </button>
                </form>

                <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between text-[11px] text-slate-500">
                  <span>
                    Failed attempts: <strong className="text-slate-300 font-mono">{lockout.failedAttempts}</strong>
                    {lockout.maxAttemptsBeforeWipe > 0 ? ` / ${lockout.maxAttemptsBeforeWipe}` : ''}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShredModalOpen(true)}
                    className="text-rose-400/80 hover:text-rose-300 font-medium cursor-pointer"
                  >
                    Reset / Shred Vault
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Footer security assurance */}
          <div className="mt-5 text-center space-y-1">
            <p className="text-[11px] font-mono text-slate-500">
              DATA NEVER LEAVES YOUR DEVICE • NO EXTERNAL AUTH SERVERS • RAM KEY ZEROED ON LOCK
            </p>
            <p className="text-[10px] text-slate-600">
              Shortcut while unlocked: <kbd className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-400">Ctrl+Shift+L</kbd> to instant-lock
            </p>
          </div>
        </div>
      </main>

      {/* Crypto-Shred Confirmation Modal */}
      {shredModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-rose-500/40 bg-slate-950 p-6 space-y-4 shadow-2xl">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-xl bg-rose-500/15 text-rose-400">
                <ShieldOff className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-display text-lg font-bold text-white">Permanently Crypto-Shred Vault?</h2>
                <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                  This overwrites all encrypted data with random noise and deletes it forever. Unless you have an encrypted{' '}
                  <code className="text-rose-300">.llvault</code> backup, your data cannot be recovered.
                </p>
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-mono text-slate-400 mb-1.5">
                Type <strong className="text-rose-400">DELETE VAULT</strong> to confirm:
              </label>
              <input
                type="text"
                value={shredConfirmText}
                onChange={(e) => setShredConfirmText(e.target.value)}
                placeholder="DELETE VAULT"
                className="w-full px-3 py-2.5 rounded-xl bg-slate-900 border border-rose-500/40 font-mono text-sm text-white focus:outline-none focus:border-rose-400"
              />
            </div>
            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setShredModalOpen(false);
                  setShredConfirmText('');
                }}
                className="flex-1 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={shredConfirmText.trim().toUpperCase() !== 'DELETE VAULT'}
                onClick={handleShred}
                className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-35 text-white text-xs font-bold cursor-pointer"
              >
                Shred Permanently
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
