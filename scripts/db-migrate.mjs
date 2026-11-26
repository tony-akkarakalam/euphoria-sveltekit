import { readdir, readFile } from 'node:fs/promises';
import pg from 'pg';
import { postgresUrl } from '../src/lib/server/relay/connection.ts';

if (!process.env.DATABASE_URL || !process.argv.includes('--apply')) {
    throw new Error('Set the intended DATABASE_URL and use --apply to run the forward schema migrations.');
}
const directory = new URL('../migrations/', import.meta.url);
const files = (await readdir(directory)).filter(name => /^\d{3}_[a-z_]+\.sql$/.test(name)).sort();
const client = new pg.Client({ connectionString: postgresUrl(process.env.DATABASE_URL), connectionTimeoutMillis: 5000 });
let applied = [];
try {
    await client.connect();
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(70567101)');
    await client.query('CREATE TABLE IF NOT EXISTS relay_schema_migrations (filename text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
    for (const filename of files) {
        const already = await client.query('SELECT 1 FROM relay_schema_migrations WHERE filename = $1', [filename]);
        if (already.rowCount) continue;
        await client.query(await readFile(new URL(filename, directory), 'utf8'));
        await client.query('INSERT INTO relay_schema_migrations (filename) VALUES ($1)', [filename]);
        applied.push(filename);
    }
    await client.query('COMMIT');
    for (const name of applied) console.log('Applied', name);
} catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('Schema migration failed.', error?.code ?? 'connection-error');
    process.exitCode = 1;
} finally {
    await client.end();
}
