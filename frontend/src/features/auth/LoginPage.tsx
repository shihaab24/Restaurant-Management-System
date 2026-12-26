import { ArrowLeft, EnvelopeSimple, ForkKnife } from '@phosphor-icons/react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Navigate, useLocation } from 'react-router';
import { api, formatWait } from '@ahvanam/shared';
import { ApiError, call, messageOf } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { Btn, I, Input, Kolam } from '../../ui/kit';

const post = { method: 'POST', auth: false } as const;

const inSeconds = (s: number) => Date.now() + s * 1000;

export function LoginPage() {
  const { status, signedIn, ended, retry } = useAuth();
  const at = useLocation();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  /** The restaurant's email service is failing for everyone. It says nothing about this address. */
  const [trouble, setTrouble] = useState(false);
  const [busy, setBusy] = useState(false);
  const [resendAt, setResendAt] = useState(0);
  const [left, setLeft] = useState(0);
  const codeRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    document.title = 'Sign in · Ahvanam';
  }, []);
  useEffect(() => {
    const tick = () => setLeft(Math.max(0, Math.ceil((resendAt - Date.now()) / 1000)));
    tick();
    const t = setInterval(tick, 500);
    return () => clearInterval(t);
  }, [resendAt]);

  if (status === 'in') {
    const from = (at.state as { from?: string } | null)?.from;
    return <Navigate to={from?.startsWith('/') && !from.startsWith('//') ? from : '/'} replace />;
  }

  async function send(again: boolean) {
    const ok = api.otpRequest.safeParse({ email });
    if (!ok.success) return setError('Enter a valid email address');
    setBusy(true);
    setError('');
    setNote('');
    try {
      const r = await call(api.otpRequested, '/auth/otp/request', { ...post, body: ok.data });
      setResendAt(inSeconds(r.resendInSeconds));
      setCode('');
      setStep('code');
      if (again) setNote('A new code is on its way. Older codes no longer work.');
      // Emails are sent after the answer. A little later the server knows whether any get through.
      setTimeout(() => void checkEmail(), 8000);
      if (!r.emailWorking) setTrouble(true);
      codeRef.current?.focus();
    } catch (e) {
      const wait =
        (e instanceof ApiError && (e.details as { resendInSeconds?: number })?.resendInSeconds) || 0;
      if (e instanceof ApiError && e.code === 'OTP_LIMIT') {
        // A code that was sent before may still work, so the box to type it in must stay in reach.
        setResendAt(inSeconds(wait));
        setStep('code');
        setNote(`${e.message}. If you already have a code, type it here.`);
      } else setError(messageOf(e));
    } finally {
      setBusy(false);
    }
  }
  async function checkEmail() {
    const r = await call(api.emailStatus, '/auth/email-status', { auth: false }).catch(() => null);
    if (r) setTrouble(!r.emailWorking);
  }
  async function verify(value: string) {
    if (!/^\d{6}$/.test(value)) return setError('Enter the 6 numbers from the email');
    setBusy(true);
    setError('');
    setNote('');
    try {
      await signedIn(
        await call(api.accessToken, '/auth/otp/verify', { ...post, body: { email, code: value } }),
      );
    } catch (e) {
      setError(messageOf(e));
      if (e instanceof ApiError && e.status !== 0) setCode('');
      setBusy(false);
      codeRef.current?.focus();
    }
  }
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!busy) void (step === 'email' ? send(false) : verify(code));
  };

  return (
    <div className="gate">
      <aside className="gate-side">
        <Kolam />
        <div className="brand">
          <span>
            <I of={ForkKnife} />
          </span>
          <div>
            <b>AHVANAM</b>
            <small>Hospitality Suite</small>
          </div>
        </div>
        <p>Tables, orders and bills, all in one calm place.</p>
      </aside>
      <main className="gate-main">
        <section className="gate-card">
          {ended && step === 'email' && (
            <div className="note" role="status">
              <div>
                You were signed out, or an admin ended your access. Sign in again to carry on. Unsent orders
                are still saved on this device.
              </div>
            </div>
          )}
          {status === 'offline' && (
            <div className="note bad" role="alert">
              <div>No connection to the server.</div>
              <Btn small onClick={retry}>
                Try again
              </Btn>
            </div>
          )}
          {step === 'email' ? (
            <>
              <div>
                <h1>Sign in</h1>
                <p className="muted">Enter your work email. We will send you a 6-digit code.</p>
              </div>
              <form onSubmit={submit} noValidate>
                <Input
                  label="Email"
                  type="email"
                  name="email"
                  autoComplete="username"
                  inputMode="email"
                  autoFocus
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  error={error}
                />
                <Btn type="submit" look="primary" icon={EnvelopeSimple} busy={busy}>
                  Send code
                </Btn>
              </form>
            </>
          ) : (
            <>
              <div>
                <h1>Check your email</h1>
                <p className="muted">
                  If <b style={{ overflowWrap: 'anywhere' }}>{email.trim()}</b> is on a restaurant’s staff
                  list, a 6-digit code is on its way. It works for a few minutes.
                </p>
              </div>
              <form onSubmit={submit} noValidate>
                <Input
                  ref={codeRef}
                  label="6-digit code"
                  className="code"
                  name="code"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  autoFocus
                  maxLength={6}
                  value={code}
                  error={error}
                  onChange={(e) => {
                    const v = e.target.value.replace(/\D/g, '').slice(0, 6);
                    setCode(v);
                    if (v.length === 6 && !busy) void verify(v);
                  }}
                />
                {trouble && (
                  <div className="note bad" role="alert">
                    <div>
                      <b>Emails are not going out right now.</b> The code may not arrive. Try again in a few
                      minutes, or tell your admin.
                    </div>
                  </div>
                )}
                {note && (
                  <p className="muted" role="status">
                    {note}
                  </p>
                )}
                <Btn type="submit" look="primary" busy={busy}>
                  Sign in
                </Btn>
                <div className="row between" style={{ flexWrap: 'wrap' }}>
                  <Btn
                    look="quiet"
                    icon={ArrowLeft}
                    onClick={() => {
                      setStep('email');
                      setError('');
                    }}
                  >
                    Change email
                  </Btn>
                  <Btn look="quiet" disabled={left > 0 || busy} onClick={() => void send(true)}>
                    {left > 90
                      ? `Send again in ${formatWait(left)}`
                      : left > 0
                        ? `Send again in ${left}s`
                        : 'Send a new code'}
                  </Btn>
                </div>
              </form>
            </>
          )}
        </section>
      </main>
    </div>
  );
}
