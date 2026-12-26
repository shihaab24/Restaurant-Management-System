import { zodResolver } from '@hookform/resolvers/zod';
import {
  ArrowCounterClockwise,
  CreditCard,
  Devices,
  EnvelopeSimple,
  MagnifyingGlass,
  PaperPlaneTilt,
  PencilSimple,
  ShieldCheck,
  Trash,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  CallBell,
} from '@phosphor-icons/react';
import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { api, type StaffMember } from '@ahvanam/shared';
import { Page, ROLE_NAMES } from '../../app/Page';
import { call, post } from '../../lib/api';
import { useAuth, useOutlet } from '../../lib/auth';
import { initials, useAction, useOutletQuery } from '../../lib/hooks';
import {
  Badge,
  Btn,
  Confirm,
  Dialog,
  Empty,
  Failed,
  Field,
  I,
  IconBtn,
  Input,
  Loading,
  Skeleton,
  Stat,
} from '../../ui/kit';
import { toast } from '../../ui/toast';

const STATUS = {
  active: ['Active', 'available'],
  invited: ['Invited', 'reserved'],
  deactivated: ['Deactivated', 'idle'],
} as const;
const MAIL = {
  pending: 'Invite email is on its way',
  sent: 'Invite email sent',
  failed: 'Invite email failed. Send it again.',
  blocked: 'Email address not accepted. Check it.',
} as const;
type Role = StaffMember['role'];

export function StaffPage() {
  const q = useOutletQuery(api.staffList, ['staff'], '/staff');
  const [text, setText] = useState('');
  const [role, setRole] = useState<Role | 'all'>('all');
  const [status, setStatus] = useState<StaffMember['status'] | 'all'>('all');
  const [edit, setEdit] = useState<{ person?: StaffMember; role?: Role } | null>(null);
  const [act, setAct] = useState<{
    what: 'deactivate' | 'restore' | 'sign-out' | 'cancel-invite';
    person: StaffMember;
  } | null>(null);
  const { path } = useOutlet();
  const run = useAction(
    async ({ what, person }: { what: string; person: StaffMember }) => {
      const to = `${path}/staff/${person.id}/${what}`;
      await (what === 'cancel-invite' ? post(api.ok, to) : post(api.staffMember, to));
    },
    {
      refresh: ['staff'],
      done: (_r, { what, person }) => {
        setAct(null);
        toast(
          {
            deactivate: `${person.name} was deactivated and signed out`,
            restore: `${person.name} can sign in again`,
            'sign-out': `${person.name} was signed out everywhere`,
            'cancel-invite': `The invite to ${person.email} was cancelled`,
            'resend-invite': `Invite sent again to ${person.email}`,
          }[what] ?? 'Saved',
        );
      },
    },
  );
  const all = q.data?.staff ?? [];
  const n = (f: (p: StaffMember) => boolean) => all.filter(f).length;
  const find = text.trim().toLowerCase();
  const list = all.filter(
    (p) =>
      (role === 'all' || p.role === role) &&
      (status === 'all' || p.status === status) &&
      `${p.name} ${p.email}`.toLowerCase().includes(find),
  );
  const clear = () => {
    setText('');
    setRole('all');
    setStatus('all');
  };
  return (
    <Page
      title="Staff Management"
      sub="Invite people, choose what they can do, and end access."
      badge={
        <Badge tone="oat">
          <I of={ShieldCheck} />
          Admin access only
        </Badge>
      }
    >
      <section className="stats" aria-label="Staff summary">
        <Stat
          label="Total Staff"
          value={q.data && all.length}
          icon={Users}
          tone="oat"
          on={false}
          onClick={clear}
        />
        <Stat
          label="Active Staff"
          value={q.data && n((p) => p.status === 'active')}
          icon={UserCheck}
          tone="available"
          on={status === 'active'}
          onClick={() => setStatus(status === 'active' ? 'all' : 'active')}
        />
        <Stat
          label="Cashiers"
          value={q.data && n((p) => p.role === 'cashier')}
          icon={CreditCard}
          tone="oat"
          on={role === 'cashier'}
          onClick={() => setRole(role === 'cashier' ? 'all' : 'cashier')}
        />
        <Stat
          label="Waiters"
          value={q.data && n((p) => p.role === 'waiter')}
          icon={CallBell}
          tone="pine"
          on={role === 'waiter'}
          onClick={() => setRole(role === 'waiter' ? 'all' : 'waiter')}
        />
      </section>
      <section className="card filters">
        <label className="search">
          <I of={MagnifyingGlass} />
          <input
            type="search"
            placeholder="Search by name or email"
            aria-label="Search staff"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        </label>
        <select aria-label="Filter by role" value={role} onChange={(e) => setRole(e.target.value as Role)}>
          <option value="all">All roles</option>
          <option value="waiter">Waiters</option>
          <option value="cashier">Cashiers</option>
          <option value="admin">Admins</option>
        </select>
        <select
          aria-label="Filter by status"
          value={status}
          onChange={(e) => setStatus(e.target.value as StaffMember['status'])}
        >
          <option value="all">All statuses</option>
          <option value="active">Active</option>
          <option value="invited">Invited</option>
          <option value="deactivated">Deactivated</option>
        </select>
        <Btn look="oat" icon={UserPlus} onClick={() => setEdit({ role: 'cashier' })}>
          Add Cashier
        </Btn>
        <Btn look="primary" icon={UserPlus} onClick={() => setEdit({ role: 'waiter' })}>
          Add Waiter
        </Btn>
      </section>
      {q.isPending ? (
        <section className="grid people">
          <Loading label="Loading staff" />
          <Skeleton count={6} height={220} />
        </section>
      ) : q.isError && !q.data ? (
        <Failed error={q.error} retry={() => void q.refetch()} busy={q.isFetching} />
      ) : (
        <section className="grid people" aria-label="Staff">
          {list.map((p) => (
            <Person
              key={p.id}
              p={p}
              busy={run.isPending}
              onEdit={() => setEdit({ person: p })}
              onAct={(what) =>
                what === 'resend-invite' ? run.mutate({ what, person: p }) : setAct({ what, person: p })
              }
            />
          ))}
          {list.length === 0 && (
            <Empty icon={Users} title="No staff match" action={<Btn onClick={clear}>Clear all filters</Btn>}>
              Clear the search or add a new team member.
            </Empty>
          )}
        </section>
      )}
      {edit && <Editor {...edit} onClose={() => setEdit(null)} />}
      {act && (
        <Confirm
          title={
            {
              deactivate: `Deactivate ${act.person.name}?`,
              restore: `Restore ${act.person.name}?`,
              'sign-out': `Sign ${act.person.name} out everywhere?`,
              'cancel-invite': `Cancel the invite to ${act.person.name}?`,
            }[act.what]
          }
          action={
            {
              deactivate: 'Deactivate',
              restore: 'Restore',
              'sign-out': 'Sign out',
              'cancel-invite': 'Cancel the invite',
            }[act.what]
          }
          look={act.what === 'deactivate' || act.what === 'cancel-invite' ? 'danger' : 'primary'}
          busy={run.isPending}
          onClose={() => setAct(null)}
          onOk={() => run.mutate(act)}
        >
          <p>
            {
              {
                deactivate:
                  'They are signed out at once and cannot sign in again. Their name stays on past orders and bills. You can restore them later.',
                restore: 'They can sign in again with their email, with the same role and outlets.',
                'sign-out': 'They can sign back in with a new code. Use this if their phone is lost.',
                'cancel-invite':
                  'They leave this list and their link stops working. You can invite them again with the right address.',
              }[act.what]
            }
          </p>
        </Confirm>
      )}
    </Page>
  );
}

function Person({
  p,
  busy,
  onEdit,
  onAct,
}: {
  p: StaffMember;
  busy: boolean;
  onEdit: () => void;
  onAct: (what: 'deactivate' | 'restore' | 'sign-out' | 'resend-invite' | 'cancel-invite') => void;
}) {
  const { me } = useAuth();
  const names = me?.outlets.filter((o) => p.outletIds.includes(o.id)).map((o) => o.name) ?? [];
  const [label, tone] = STATUS[p.status];
  return (
    <article className={`card person${p.status === 'deactivated' ? ' off' : ''}`}>
      <header>
        <span className="avatar" aria-hidden>
          {initials(p.name)}
        </span>
        <div>
          <h2>{p.name}</h2>
          <Badge tone={p.role === 'waiter' ? 'pine' : 'oat'}>{ROLE_NAMES[p.role]}</Badge>
        </div>
        <Badge tone={tone}>{label}</Badge>
      </header>
      <div className="contact">
        <span className="row muted">
          <I of={EnvelopeSimple} />
          <span title={p.email}>{p.email}</span>
        </span>
      </div>
      <div className="serving">
        <span className="muted">
          {p.status === 'invited' && p.inviteEmail
            ? MAIL[p.inviteEmail]
            : p.role === 'admin'
              ? 'All outlets'
              : names.join(', ') || 'No outlet you can see'}
        </span>
      </div>
      <footer>
        {p.isYou ? (
          <span className="muted">This is you</span>
        ) : p.status === 'deactivated' ? (
          <Btn small icon={ArrowCounterClockwise} disabled={busy} onClick={() => onAct('restore')}>
            Restore
          </Btn>
        ) : p.status === 'invited' ? (
          <Btn small icon={PaperPlaneTilt} disabled={busy} onClick={() => onAct('resend-invite')}>
            Send invite again
          </Btn>
        ) : p.signedIn ? (
          <Btn small icon={Devices} disabled={busy} onClick={() => onAct('sign-out')}>
            Sign out
          </Btn>
        ) : (
          <span className="muted">Not signed in now</span>
        )}
        <div className="acts">
          <IconBtn icon={PencilSimple} label={`Edit ${p.name}`} onClick={onEdit} />
          {!p.isYou && !p.joined && (
            <IconBtn
              icon={Trash}
              label={`Cancel the invite to ${p.name}`}
              className="del"
              onClick={() => onAct('cancel-invite')}
            />
          )}
          {!p.isYou && p.joined && p.status !== 'deactivated' && (
            <IconBtn
              icon={UserMinus}
              label={`Deactivate ${p.name}`}
              className="del"
              onClick={() => onAct('deactivate')}
            />
          )}
        </div>
      </footer>
    </article>
  );
}

function Editor({ person, role, onClose }: { person?: StaffMember; role?: Role; onClose: () => void }) {
  const { me } = useAuth();
  const { path, id, organizationId } = useOutlet();
  const outlets = me!.outlets.filter((o) => o.organizationId === organizationId);
  const resolver = useMemo(() => zodResolver(api.inviteStaff), []);
  const f = useForm({
    resolver,
    defaultValues: {
      name: person?.name ?? '',
      email: person?.email ?? '',
      role: person?.role ?? role ?? 'waiter',
      outletIds: person?.outletIds ?? [id],
    },
  });
  // eslint-disable-next-line react-hooks/incompatible-library -- react-hook-form's watch is meant for this
  const chosen = f.watch('role');
  const save = useAction(
    async (v: { name: string; email: string; role: Role; outletIds: string[] }) => {
      const outletIds = v.role === 'admin' ? [] : v.outletIds;
      if (person && !person.joined && v.email !== person.email)
        await post(api.staffMember, `${path}/staff/${person.id}/invite-email`, { email: v.email });
      return person
        ? call(api.staffMember, `${path}/staff/${person.id}`, {
            method: 'PATCH',
            body: { name: v.name, role: v.role, outletIds },
          })
        : post(api.staffMember, `${path}/staff`, { ...v, outletIds });
    },
    {
      refresh: ['staff'],
      done: (r) => {
        onClose();
        toast(person ? `${r.name} was updated` : `${r.name} was invited by email`);
      },
    },
  );
  const e = f.formState.errors;
  return (
    <Dialog
      title={person ? 'Edit staff member' : 'Invite a staff member'}
      sub={person ? person.email : 'They get an email and sign in with a code. There is no password.'}
      onClose={onClose}
    >
      <form noValidate onSubmit={(ev) => void f.handleSubmit((v) => save.mutate(v))(ev)}>
        <div className="d-body">
          <Input
            label="Full name"
            maxLength={50}
            autoComplete="off"
            error={e.name?.message}
            {...f.register('name')}
          />
          {(!person || !person.joined) && (
            <Input
              label="Email address"
              hint={person ? 'Changing it sends a new invite. The old one stops working.' : undefined}
              type="email"
              autoComplete="off"
              error={e.email?.message}
              {...f.register('email')}
            />
          )}
          <Field
            label="Role"
            hint={
              person?.isYou
                ? 'You cannot change your own role.'
                : {
                    waiter: 'Takes orders and joins tables.',
                    cashier: 'Also bills, voids, cancels items and opens the day.',
                    admin: 'Full control of every outlet.',
                  }[chosen]
            }
          >
            {(p) => (
              <select {...p} disabled={person?.isYou} {...f.register('role', { disabled: false })}>
                <option value="waiter">Waiter</option>
                <option value="cashier">Cashier</option>
                <option value="admin">Admin</option>
              </select>
            )}
          </Field>
          {chosen !== 'admin' && (
            <fieldset className="plain">
              <legend>Outlets</legend>
              <div className="picks stack">
                {outlets.map((o) => (
                  <label className="pick" key={o.id}>
                    <input type="checkbox" value={o.id} {...f.register('outletIds')} />
                    <span>
                      <b>{o.name}</b>
                      <small>{o.code}</small>
                    </span>
                  </label>
                ))}
              </div>
              {e.outletIds && <em className="err">{e.outletIds.message}</em>}
            </fieldset>
          )}
        </div>
        <footer className="d-foot">
          <Btn onClick={onClose}>Cancel</Btn>
          <Btn type="submit" look="primary" busy={save.isPending}>
            {person ? 'Save' : 'Send invite'}
          </Btn>
        </footer>
      </form>
    </Dialog>
  );
}
