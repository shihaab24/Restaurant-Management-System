import { email } from '@ahvanam/shared';
import { otps } from '../src/modules/auth/auth.repository.js';
import { options, script } from './run.js';

// Clears the sign-in code limits for one person: npm run auth-unblock -w backend -- --email person@example.com
const o = options(['email']);
script(async () => {
  await otps.clear(email.parse(o.email));
  console.log('Done. They can ask for a new code now.');
});
