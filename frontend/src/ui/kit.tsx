import {
  ArrowClockwise,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  CaretDown,
  CaretLeft,
  CaretRight,
  List,
  Minus,
  Plus,
  WifiSlash,
  X,
  type Icon as PhosphorIcon,
} from '@phosphor-icons/react';
import {
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import type { MenuItem } from '@ahvanam/shared';
import { isOffline, messageOf, photoUrl } from '../lib/api';

// Plain strokes. The two-tone weight would only put a grey patch behind them.
const LINES = new Set<PhosphorIcon>([
  ArrowClockwise,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  CaretDown,
  CaretLeft,
  CaretRight,
  List,
  Minus,
  Plus,
  X,
]);
export function I({ of: Icon }: { of: PhosphorIcon }) {
  return <Icon className="i" weight={LINES.has(Icon) ? 'bold' : 'duotone'} aria-hidden />;
}
type Tone = 'available' | 'occupied' | 'reserved' | 'billing' | 'oat' | 'pine' | 'idle';
export const Badge = ({ tone, dot, children }: { tone: Tone; dot?: boolean; children: ReactNode }) => (
  <span className={`badge ${tone}`}>
    {dot && <i className="dot" />}
    {children}
  </span>
);

interface BtnProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  look?: 'primary' | 'ghost' | 'oat' | 'success' | 'danger' | 'soft-danger' | 'quiet';
  icon?: PhosphorIcon;
  small?: boolean;
  busy?: boolean;
}
export const Btn = ({
  look = 'ghost',
  icon,
  small,
  busy,
  children,
  className = '',
  type = 'button',
  disabled,
  ...rest
}: BtnProps) => (
  <button
    type={type}
    className={`btn ${look}${small ? ' small' : ''}${busy ? ' busy' : ''} ${className}`}
    disabled={disabled || busy}
    aria-busy={busy || undefined}
    {...rest}
  >
    {busy ? <span className="spin" aria-hidden /> : icon && <I of={icon} />}
    {children}
  </button>
);
export const IconBtn = ({
  icon,
  label,
  className = '',
  ...rest
}: { icon: PhosphorIcon; label: string } & ButtonHTMLAttributes<HTMLButtonElement>) => (
  <button type="button" className={`icon-btn ${className}`} aria-label={label} title={label} {...rest}>
    <I of={icon} />
  </button>
);

export function Field({
  label,
  error,
  hint,
  children,
}: {
  label: string;
  error?: string;
  hint?: string;
  children: (p: { id: string; 'aria-invalid': boolean; 'aria-describedby'?: string }) => ReactNode;
}) {
  const id = useId();
  const about = error || hint ? `${id}-d` : undefined;
  return (
    <div className="field">
      <label className="label" style={{ color: 'inherit' }} htmlFor={id}>
        {label}
      </label>
      {children({ id, 'aria-invalid': !!error, 'aria-describedby': about })}
      {error ? (
        <em className="err" id={about}>
          {error}
        </em>
      ) : (
        hint && <small id={about}>{hint}</small>
      )}
    </div>
  );
}
export const Input = ({
  label,
  error,
  hint,
  ...rest
}: { label: string; error?: string; hint?: string } & InputHTMLAttributes<HTMLInputElement> & {
    ref?: React.Ref<HTMLInputElement>;
  }) => (
  <Field label={label} error={error} hint={hint}>
    {(p) => <input {...rest} {...p} />}
  </Field>
);
export const Switch = ({
  on,
  label,
  name,
  busy,
  onChange,
}: {
  on: boolean;
  label: string;
  name: string;
  busy?: boolean;
  onChange: (on: boolean) => void;
}) => (
  <button
    type="button"
    className="switch"
    role="switch"
    aria-checked={on}
    aria-label={name}
    disabled={busy}
    onClick={() => onChange(!on)}
  >
    <span className="track">
      <span className="knob" />
    </span>
    <span>{label}</span>
  </button>
);
export function Seg<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: ReactNode }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
export const Stat = ({
  label,
  value,
  icon,
  tone,
  on,
  onClick,
}: {
  label: string;
  /** Leave out while it is not known. A zero would be a wrong answer. */
  value: number | undefined;
  icon: PhosphorIcon;
  tone: Tone;
  on: boolean;
  onClick: () => void;
}) => (
  <button type="button" className={`card stat${on ? ' on' : ''}`} aria-pressed={on} onClick={onClick}>
    <span>
      <span className="label">{label}</span>
      <strong className={`num t-${tone}`}>{value?.toLocaleString('en-IN') ?? '–'}</strong>
    </span>
    <span className={`chip ${tone}`}>
      <I of={icon} />
    </span>
  </button>
);

export const Empty = ({
  icon,
  title,
  top,
  children,
  action,
}: {
  icon: PhosphorIcon;
  title: string;
  /** The only heading on its page. */
  top?: boolean;
  children?: ReactNode;
  action?: ReactNode;
}) => (
  <div className="empty">
    <span>
      <I of={icon} />
    </span>
    {top ? <h1>{title}</h1> : <h2>{title}</h2>}
    {children && <p>{children}</p>}
    {action}
  </div>
);
export const Failed = ({ error, retry, busy }: { error: unknown; retry: () => void; busy?: boolean }) => (
  <div className="card" role="alert">
    <Empty
      icon={WifiSlash}
      title={isOffline(error) ? 'No connection' : 'This could not be loaded'}
      action={
        <Btn icon={ArrowClockwise} onClick={retry} busy={busy}>
          Try again
        </Btn>
      }
    >
      {messageOf(error)}
    </Empty>
  </div>
);
export const Skeleton = ({ count = 1, height }: { count?: number; height: number }) => (
  <>
    {Array.from({ length: count }, (_, i) => (
      <div key={i} className="sk" style={{ height }} aria-hidden />
    ))}
  </>
);
export const Loading = ({ label = 'Loading' }: { label?: string }) => (
  <p className="sr" role="status">
    {label}
  </p>
);

/** The native dialog element traps focus, closes on Escape and returns focus afterwards. */
export function Dialog({
  title,
  sub,
  extra,
  size = '',
  drawer,
  alert,
  onClose,
  children,
}: {
  title: string;
  sub?: ReactNode;
  extra?: ReactNode;
  size?: '' | 'sm' | 'wide';
  drawer?: boolean;
  alert?: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const down = useRef(false);
  useEffect(() => {
    const d = ref.current!;
    const from = document.activeElement as HTMLElement | null;
    d.showModal();
    return () => {
      d.close();
      // The window is already off the page here, so the browser does not go back by itself.
      if (from?.isConnected && from !== document.body) from.focus();
      else document.getElementById('view')?.focus({ preventScroll: true });
    };
  }, []);
  return createPortal(
    <dialog
      ref={ref}
      className={`${drawer ? 'drawer' : 'modal'} ${size}`}
      aria-label={title}
      role={alert ? 'alertdialog' : undefined}
      onCancel={(e) => {
        if (e.target !== ref.current) return;
        e.preventDefault();
        onClose();
      }}
      onPointerDown={(e) => (down.current = e.target === ref.current)}
      onClick={(e) => {
        if (e.target === ref.current && down.current && !alert) onClose();
      }}
    >
      <header className="d-head">
        <div>
          <div className="d-title">
            <h2>{title}</h2>
            {extra}
          </div>
          {sub && <p>{sub}</p>}
        </div>
        <IconBtn icon={X} label="Close" className="quiet" onClick={onClose} />
      </header>
      {children}
    </dialog>,
    document.body,
  );
}
export function Confirm({
  title,
  action,
  look = 'primary',
  busy,
  reason,
  onOk,
  onClose,
  children,
}: {
  title: string;
  action: string;
  look?: BtnProps['look'];
  busy?: boolean;
  reason?: string;
  onOk: (reason: string) => void;
  onClose: () => void;
  children?: ReactNode;
}) {
  const [why, setWhy] = useState('');
  const [tried, setTried] = useState(false);
  const missing = reason !== undefined && why.trim().length < 3;
  return (
    <Dialog title={title} size="sm" alert onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setTried(true);
          if (!missing) onOk(why.trim());
        }}
      >
        <div className="d-body">
          {children}
          {reason !== undefined && (
            <Input
              label={reason}
              value={why}
              maxLength={200}
              onChange={(e) => setWhy(e.target.value)}
              error={tried && missing ? 'Say why, in a few words' : undefined}
            />
          )}
        </div>
        <footer className="d-foot">
          <Btn onClick={onClose}>Cancel</Btn>
          <Btn type="submit" look={look} busy={busy}>
            {action}
          </Btn>
        </footer>
      </form>
    </Dialog>
  );
}

const DIET = { veg: 'Vegetarian', non_veg: 'Non-vegetarian' };
export const Diet = ({ of }: { of: MenuItem['diet'] }) => (
  <span className={`diet ${of}`} role="img" aria-label={DIET[of]} title={DIET[of]} />
);
/** A photo that cannot be loaded gives way to the drawing, never to a broken picture. */
export function Photo({ url, name, icon }: { url: string | null; name: string; icon: PhosphorIcon }) {
  const [broken, setBroken] = useState<string | null>(null);
  return url && url !== broken ? (
    <img
      src={photoUrl(url)}
      alt={name}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setBroken(url)}
    />
  ) : (
    <span className="ph">
      <I of={icon} />
    </span>
  );
}
export function Kolam() {
  const petals = (n: number, r: number, w: number) =>
    Array.from({ length: n }, (_, i) => (
      <path
        key={`${r}-${i}`}
        transform={`rotate(${(i * 360) / n} 150 150)`}
        d={`M150 150C${150 - w} ${150 - r * 0.45} ${150 - w * 0.6} ${150 - r * 0.8} 150 ${150 - r}C${150 + w * 0.6} ${150 - r * 0.8} ${150 + w} ${150 - r * 0.45} 150 150Z`}
      />
    ));
  const dots = (n: number, r: number) =>
    Array.from({ length: n }, (_, i) => {
      const a = ((i + 0.5) * 2 * Math.PI) / n;
      return (
        <circle
          key={`d${r}-${i}`}
          className="d"
          cx={150 + r * Math.sin(a)}
          cy={150 - r * Math.cos(a)}
          r="1.8"
        />
      );
    });
  return (
    <svg className="kolam" viewBox="0 0 300 300" aria-hidden>
      {petals(16, 142, 30)}
      {petals(8, 96, 34)}
      {petals(8, 52, 18)}
      {dots(16, 118)}
      {dots(8, 78)}
      <circle cx="150" cy="150" r="10" />
    </svg>
  );
}
