import { email } from '@ahvanam/shared';
import { provision } from '../src/modules/organizations/provision.service.js';
import { options, script } from './run.js';

// npm run provision -w backend -- --org "Ahvanam" --org-slug ahvanam --outlet "Ahvanam Indiranagar" --code AHW \
//   --slug ahvanam-indiranagar --admin-email owner@example.com --admin-name "Owner"
const o = options(['org', 'org-slug', 'outlet', 'code', 'slug', 'admin-email', 'admin-name']);
script(async () => {
  const outlet = await provision({
    organization: { name: o.org, slug: o['org-slug'] },
    outlet: { name: o.outlet, code: o.code, slug: o.slug },
    admin: { email: email.parse(o['admin-email']), name: o['admin-name'] },
  });
  console.log(`Created ${outlet.name}. The API will email the invite to the admin.`);
});
