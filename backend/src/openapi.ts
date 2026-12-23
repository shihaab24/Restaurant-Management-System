import { z } from 'zod';
import { api } from '@ahvanam/shared';
import { routeDocs } from './common/http.js';

/** Built from the same Zod contracts that check every request and response. */
export function openApi(): object {
  const json = (s: z.ZodType, io: 'input' | 'output') => ({
    content: { 'application/json': { schema: z.toJSONSchema(s, { io, unrepresentable: 'any' }) } },
  });
  const paths: Record<string, Record<string, unknown>> = {};
  for (const r of routeDocs) {
    const path = r.path.replace(/:(\w+)/g, '{$1}').replace(/\/$/, '');
    const query = r.query
      ? (z.toJSONSchema(r.query, { io: 'input', unrepresentable: 'any' }) as {
          properties?: Record<string, unknown>;
          required?: string[];
        })
      : {};
    (paths[path] ??= {})[r.method] = {
      summary: r.summary,
      description: `Access: ${r.access}`,
      security: r.access === 'public' ? [] : [{ bearer: [] }],
      parameters: [
        ...[...path.matchAll(/\{(\w+)\}/g)].map((m) => ({
          name: m[1],
          in: 'path',
          required: true,
          schema: { type: 'string' },
        })),
        ...Object.entries(query.properties ?? {}).map(([name, schema]) => ({
          name,
          in: 'query',
          required: query.required?.includes(name) ?? false,
          schema,
        })),
      ],
      ...(r.body && { requestBody: { required: true, ...json(r.body, 'input') } }),
      responses: {
        [r.status]: { description: 'Success', ...json(r.response, 'output') },
        default: { description: 'Error', ...json(api.errorBody, 'output') },
      },
    };
  }
  return {
    openapi: '3.1.0',
    info: { title: 'Ahvanam API', version: '1.0.0' },
    components: { securitySchemes: { bearer: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } } },
    paths,
  };
}
