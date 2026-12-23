import { Devices, SignOut as Leave } from '@phosphor-icons/react';
import { useState } from 'react';
import { Page, ROLE_NAMES } from '../../app/Page';
import { useAuth } from '../../lib/auth';
import { Badge, Btn } from '../../ui/kit';
import { Appearance } from '../settings/Appearance';
import { SignOutDialog } from './SignOut';

export function AccountPage() {
  const { me } = useAuth();
  const [leaving, setLeaving] = useState<'here' | 'all' | null>(null);
  if (!me) return null;
  return (
    <Page title="Account" sub="Who is signed in, and how this device looks.">
      <section className="settings">
        <div className="card sheet">
          <h2>Signed in as</h2>
          <dl className="kv">
            <div>
              <dt>Name</dt>
              <dd>{me.user.name}</dd>
            </div>
            <div>
              <dt>Email</dt>
              <dd>{me.user.email}</dd>
            </div>
          </dl>
          {me.outlets.map((o) => (
            <div className="opt" key={o.id}>
              <div>
                <b>{o.name}</b>
                <p>{o.organizationName}</p>
              </div>
              <Badge tone="pine">{ROLE_NAMES[o.role]}</Badge>
            </div>
          ))}
          <div className="opt">
            <div>
              <b>This device</b>
              <p>Sign out before handing the device to someone else.</p>
            </div>
            <Btn icon={Leave} onClick={() => setLeaving('here')}>
              Sign out
            </Btn>
          </div>
          <div className="opt">
            <div>
              <b>All devices</b>
              <p>Use this if a phone or tablet is lost.</p>
            </div>
            <Btn look="soft-danger" icon={Devices} onClick={() => setLeaving('all')}>
              Sign out everywhere
            </Btn>
          </div>
        </div>
        <Appearance />
      </section>
      {leaving && <SignOutDialog everywhere={leaving === 'all'} onClose={() => setLeaving(null)} />}
    </Page>
  );
}
