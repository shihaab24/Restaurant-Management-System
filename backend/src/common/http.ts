import { Router, type Request, type RequestHandler, type Response } from 'express';
import { z } from 'zod';
import { can, type Permission, type Role } from '@ahvanam/shared';
import { requireOutletAccess, requireUser, type UserContext } from '../modules/auth/auth.guard.js';
import type { Actor, Id, Tenant } from './db.js';
import { AppError, forbidden, notFound } from './errors.js';

export interface Staff extends Tenant {
  actor: Actor;
  role: Role;
  membershipId: Id;
}
type Schema = z.ZodType;
type Out<S> = S extends z.ZodType ? z.output<S> : undefined;

interface Base<B, Q, R> {
  method: 'get' | 'post' | 'put' | 'patch';
  path: string;
  summary: string;
  body?: B;
  query?: Q;
  response: R;
  status?: number;
  before?: RequestHandler[];
}
interface Context<B, Q> {
  body: Out<B>;
  query: Out<Q>;
  params: Record<string, string>;
  req: Request;
  res: Response;
}

export interface RouteDoc {
  method: string;
  path: string;
  summary: string;
  access: string;
  body?: Schema;
  query?: Schema;
  response: Schema;
  status: number;
}
/** Every route registers itself here, and OpenAPI is generated from it. */
export const routeDocs: RouteDoc[] = [];

function parse(schema: Schema | undefined, value: unknown): unknown {
  if (!schema) return undefined;
  const r = schema.safeParse(value ?? {});
  if (r.success) return r.data;
  throw new AppError(
    400,
    'VALIDATION_FAILED',
    r.error.issues[0]?.message ?? 'The request is not valid',
    r.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
  );
}

export function createRoutes(prefix: string) {
  const router = Router({ mergeParams: true });
  function add<B extends Schema | undefined, Q extends Schema | undefined, R extends Schema>(
    r: Base<B, Q, R>,
    access: string,
    run: (c: Context<B, Q>) => Promise<z.input<R>>,
  ) {
    routeDocs.push({
      method: r.method,
      path: prefix + r.path,
      summary: r.summary,
      access,
      body: r.body,
      query: r.query,
      response: r.response,
      status: r.status ?? 200,
    });
    router[r.method](r.path, ...(r.before ?? []), async (req: Request, res: Response) => {
      for (const [name, v] of Object.entries(req.params))
        if (!(name === 'slug' ? /^[\w-]{1,80}$/ : /^[0-9a-f]{24}$/).test(String(v))) throw notFound();
      const result = await run({
        body: parse(r.body, req.body) as Out<B>,
        query: parse(r.query, req.query) as Out<Q>,
        params: req.params as Record<string, string>,
        req,
        res,
      });
      res.status(r.status ?? 200).json(r.response.parse(result));
    });
  }
  return {
    router,
    open: <B extends Schema | undefined, Q extends Schema | undefined, R extends Schema>(
      r: Base<B, Q, R>,
      handler: (c: Context<B, Q>) => Promise<z.input<R>>,
    ) => add(r, 'public', handler),
    user: <B extends Schema | undefined, Q extends Schema | undefined, R extends Schema>(
      r: Base<B, Q, R>,
      handler: (c: Context<B, Q> & { user: UserContext }) => Promise<z.input<R>>,
    ) => add(r, 'signed in', async (c) => handler({ ...c, user: await requireUser(c.req) })),
    /** Requires membership of the outlet in the URL, then the named permission. */
    outlet: <B extends Schema | undefined, Q extends Schema | undefined, R extends Schema>(
      permission: Permission,
      r: Base<B, Q, R>,
      handler: (c: Context<B, Q> & { staff: Staff }) => Promise<z.input<R>>,
    ) =>
      add({ ...r, before: [guard(permission), ...(r.before ?? [])] }, permission, async (c) =>
        handler({ ...c, staff: c.res.locals.staff as Staff }),
      ),
  };
}

const guard =
  (permission: Permission): RequestHandler =>
  async (req, res, next) => {
    const user = await requireUser(req);
    const staff = await requireOutletAccess(user, String(req.params.outletId));
    if (!can(staff.role, permission)) throw forbidden();
    res.locals.staff = staff;
    next();
  };
