import { createClient } from '@libsql/client';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
if (process.env.VERCEL && !process.env.TURSO_DATABASE_URL) {
  throw new Error('TURSO_DATABASE_URL is required on Vercel. Connect a Turso database before deploying.');
}
const url = process.env.TURSO_DATABASE_URL || `file:${path.join(process.env.STUDIO_DATA_DIR || path.join(root, 'data'), 'studio.sqlite')}`;
const client = createClient({ url, authToken: process.env.TURSO_AUTH_TOKEN });

export const db = {
  async exec(sql) { await client.executeMultiple(sql); },
  async get(sql, ...args) {
    const result = await client.execute({ sql, args });
    return result.rows[0] || undefined;
  },
  async all(sql, ...args) {
    const result = await client.execute({ sql, args });
    return result.rows;
  },
  async run(sql, ...args) {
    return client.execute({ sql, args });
  }
};
