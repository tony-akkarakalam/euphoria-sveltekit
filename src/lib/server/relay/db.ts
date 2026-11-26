import pg from 'pg';
import { poolSize, postgresUrl } from './connection.ts';

let pool: pg.Pool | undefined;

export function database() {
    if (!process.env.DATABASE_URL) throw new RelayError(503, 'The shared relay is temporarily unavailable.');
    if (!pool) {
        pool = new pg.Pool({ connectionString: postgresUrl(process.env.DATABASE_URL),
            max: poolSize(process.env.EUPHORIA_DB_POOL_MAX), allowExitOnIdle: true,
            connectionTimeoutMillis: 3000, idleTimeoutMillis: 30000, statement_timeout: 5000,
            idle_in_transaction_session_timeout: 8000, application_name: 'euphoria-relay' });
        pool.on('error', () => console.error('Last Signal database connection closed unexpectedly.'));
        process.once('sveltekit:shutdown', () => {
            const closing = pool;
            pool = undefined;
            void closing?.end().catch(() => console.error('Last Signal database connection cleanup failed.'));
        });
    }
    return pool;
}

export async function transaction<T>(work: (client: pg.PoolClient) => Promise<T>) {
    const client = await database().connect();
    let discard = false;
    try {
        await client.query('BEGIN');
        const result = await work(client);
        await client.query('COMMIT');
        return result;
    } catch (error) {
        try { await client.query('ROLLBACK'); }
        catch { discard = true; }
        throw error;
    } finally {
        client.release(discard);
    }
}

export class RelayError extends Error {
    readonly status: number;
    constructor(status: number, message: string) {
        super(message);
        this.status = status;
    }
}

export function isUniqueViolation(error: unknown) {
    return typeof error === 'object' && error !== null && 'code' in error && error.code === '23505';
}
