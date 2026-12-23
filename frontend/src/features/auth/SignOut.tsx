import { useState } from 'react';
import { messageOf } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { unsentCarts } from '../floor/cart';
import { Confirm } from '../../ui/kit';
import { toast } from '../../ui/toast';

export function SignOutDialog({
  everywhere = false,
  onClose,
}: {
  everywhere?: boolean;
  onClose: () => void;
}) {
  const { signOut, me } = useAuth();
  const [busy, setBusy] = useState(false);
  const carts = unsentCarts();
  return (
    <Confirm
      title={everywhere ? 'Sign out of every device?' : 'Sign out?'}
      action={everywhere ? 'Sign out everywhere' : 'Sign out'}
      busy={busy}
      onClose={onClose}
      onOk={() => {
        setBusy(true);
        signOut(everywhere).catch((e: unknown) => {
          setBusy(false);
          toast(messageOf(e), { bad: true });
        });
      }}
    >
      <p>
        {everywhere
          ? `${me?.user.email} will be signed out on this device and every other phone, tablet and computer.`
          : 'You will need a new code from your email to sign in again.'}
      </p>
      {carts > 0 && (
        <div className="note">
          <div>
            <b>{carts === 1 ? 'One order was' : `${carts} orders were`} never sent.</b> It stays saved on this
            device, but the kitchen has not received it.
          </div>
        </div>
      )}
    </Confirm>
  );
}
