import { readFileSync } from 'node:fs';
import { formatPaise } from '@ahvanam/shared';
import { PLATFORM } from '../src/modules/organizations/provision.service.js';
import { importMenu } from '../src/modules/menu/menu.import.js';
import { outlets } from '../src/modules/outlets/outlet.repository.js';
import { options, script } from './run.js';

// Dry run: npm run import-menu -w backend -- --outlet ahvanam --file menu.csv      Then add: --apply yes
const o = options(['outlet', 'file'], ['apply']);
script(async () => {
  const outlet = await outlets.bySlug(o.outlet);
  if (!outlet) throw new Error(`There is no outlet with the slug ${o.outlet}`);
  const staff = {
    organizationId: outlet.organizationId,
    outletId: outlet._id,
    actor: PLATFORM,
    role: 'admin' as const,
    membershipId: PLATFORM.id,
  };
  const r = await importMenu(staff, readFileSync(o.file, 'utf8'), o.apply !== 'yes');
  for (const x of r.rows)
    console.log(
      `${x.action.padEnd(9)} ${x.category} / ${x.name}: ${x.prices.map((p) => `${p.name} ${formatPaise(p.pricePaise)}`.trim()).join(', ')}`,
    );
  for (const p of r.problems) console.log(`Line ${p.line}: ${p.message}`);
  for (const n of r.notes) console.log(n);
  console.log(
    `${r.dryRun ? 'Dry run, nothing saved' : 'Saved'}: ${r.counts.create} new, ${r.counts.update} changed, ${r.counts.unchanged} the same.`,
  );
});
