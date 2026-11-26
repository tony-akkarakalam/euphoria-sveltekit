import { database } from '#lib/server/relay/db.ts';

export const trailingSlash = 'never';
let pending: Promise<boolean> | undefined;
let latest: { ready: boolean; until: number } | undefined;

async function probe() {
    try {
        const { rowCount } = await database().query("SELECT 1 FROM relay_schema_migrations WHERE filename = '004_ranked_receipts.sql'");
        return Boolean(rowCount);
    } catch {
        // A probe reports only availability, even when the driver has additional details.
        return false;
    }
}

export async function GET() {
    const headers = { 'cache-control': 'no-store' };
    if (!latest || Date.now() >= latest.until) {
        pending ??= probe().then(ready => {
            latest = { ready, until: Date.now() + 2000 };
            return ready;
        }).finally(() => { pending = undefined; });
        await pending;
    }
    return latest?.ready ? Response.json({ status: 'ready' }, { headers })
        : Response.json({ status: 'unavailable' }, { status: 503, headers });
}
