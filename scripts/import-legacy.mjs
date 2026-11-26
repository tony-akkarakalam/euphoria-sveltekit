import { createHash } from 'node:crypto';
import { open } from 'node:fs/promises';
import pg from 'pg';
import { postgresUrl } from '../src/lib/server/relay/connection.ts';
import { importSnapshot, inspectSnapshot } from './legacy-snapshot.mjs';

const [, , file, mode, ...options] = process.argv;
if (!file || !['--dry-run','--apply'].includes(mode) || options.some(option => option !== '--include-sessions')) {
    throw new Error('Usage: node scripts/import-legacy.mjs <protected-snapshot> --dry-run|--apply [--include-sessions]');
}
const includeSessions = options.includes('--include-sessions');
const stream = await open(file, 'r');
let bytes;
try {
    const info = await stream.stat();
    if (!info.isFile() || info.size > 64 * 1024 * 1024) throw new Error('Invalid snapshot file size.');
    bytes = await stream.readFile();
} finally { await stream.close(); }
const digest = createHash('sha256').update(bytes).digest('hex');
const snapshot = inspectSnapshot(bytes.toString('utf8'));
const report = { counts: snapshot.counts, issues: snapshot.issues, sessionPolicy: includeSessions ? 'preserve-unexpired' : 'recover-on-demand',
    legacyRuns: 'drain', mode, status: mode === '--dry-run' ? 'validated' : 'pending' };
if (snapshot.counts.invalid || snapshot.counts.liveRuns) {
    report.status = 'needs-review';
    process.exitCode = 1;
} else if (mode === '--apply') {
    if (!process.env.DATABASE_URL) throw new Error('Specify the intended empty database with DATABASE_URL.');
    const client = new pg.Client({ connectionString: postgresUrl(process.env.DATABASE_URL), connectionTimeoutMillis: 5000 });
    try {
        await client.connect();
        Object.assign(report, await importSnapshot(client, snapshot, digest, includeSessions));
    } catch (error) {
        report.status = 'failed';
        // Library/SQL messages can include personal data. Only known importer messages are safe.
        report.issues.push(error?.code ? 'Database rejected the import.' : error instanceof Error && /^(?:This snapshot|Snapshot import|Database order|Unsafe snapshot)/.test(error.message)
            ? error.message : 'Database preparation failed.');
        process.exitCode = 1;
    } finally { await client.end(); }
}
console.log(JSON.stringify(report,null,2));
