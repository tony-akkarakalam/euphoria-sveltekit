import { createHash, randomBytes } from 'node:crypto';
import type pg from 'pg';
import { database, isUniqueViolation, RelayError, transaction } from './db.ts';
import { hashRecovery, legacyRecoveryHash, pilotIdFormat, pilotNameFormat, secretFormat, trimLegacy, verifyRecovery } from './recovery.ts';

export const cookieName = 'euphoria_last_signal';
export const sessionSeconds = 30 * 24 * 60 * 60;
const mismatch = 'Player ID or recovery credential did not match.';
const digest = (token: string) => createHash('sha256').update(token, 'ascii').digest('hex');

export async function identity(token: string | undefined, client: pg.PoolClient | pg.Pool = database()) {
    if (!token || !secretFormat.test(token)) return null;
    const { rows } = await client.query<{ id: string; display_name: string }>(`SELECT p.id, p.display_name
        FROM pilot_sessions s JOIN players p ON p.id = s.pilot_id WHERE s.digest = $1 AND s.expires_at > clock_timestamp()`, [digest(token)]);
    return rows[0] ?? null;
}

async function newSession(client: pg.PoolClient, id: string, old: string | undefined) {
    if (old && secretFormat.test(old)) await client.query('DELETE FROM pilot_sessions WHERE digest = $1', [digest(old)]);
    await client.query('DELETE FROM pilot_sessions WHERE pilot_id = $1 AND expires_at <= clock_timestamp()', [id]);
    await client.query(`DELETE FROM pilot_sessions WHERE digest IN (SELECT digest FROM pilot_sessions
        WHERE pilot_id = $1 ORDER BY expires_at DESC, digest DESC OFFSET 7)`, [id]);
    const token = randomBytes(32).toString('hex');
    await client.query(`INSERT INTO pilot_sessions (digest, pilot_id, expires_at)
        VALUES ($1, $2, clock_timestamp() + $3 * interval '1 second')`, [digest(token), id, sessionSeconds]);
    return token;
}

export async function register(nameInput: unknown, old: string | undefined) {
    const name = trimLegacy(nameInput);
    if (!pilotNameFormat.test(name)) throw new RelayError(400, 'Use 3–20 letters, digits, underscores, or hyphens.');
    const id = 'LS-' + randomBytes(8).toString('hex');
    const credential = randomBytes(32).toString('hex');
    const hash = await hashRecovery(credential);
    try {
        return await transaction(async client => {
            await client.query('SELECT pg_advisory_xact_lock(70567102)');
            const { rows } = await client.query<{ full: boolean }>('SELECT count(*) >= 10000 AS full FROM players');
            if (rows[0].full) throw new RelayError(503, 'The pilot registry is full.');
            await client.query('INSERT INTO players (id, display_name, recovery_hash) VALUES ($1, $2, $3)', [id, name, hash]);
            const session = await newSession(client, id, old);
            return { id, name, credential, session };
        });
    } catch (error) {
        if (isUniqueViolation(error)) throw new RelayError(409, 'That pilot name has already been registered.');
        throw error;
    }
}

export async function recover(idInput: unknown, credentialInput: unknown, old: string | undefined) {
    const id = trimLegacy(idInput);
    const credential = trimLegacy(credentialInput);
    if (!pilotIdFormat.test(id) || !secretFormat.test(credential)) throw new RelayError(401, mismatch);
    const { rows: [pilot] } = await database().query<{ display_name: string; recovery_hash: string }>(
        'SELECT display_name, recovery_hash FROM players WHERE id = $1', [id]);
    if (!await verifyRecovery(credential, pilot?.recovery_hash) || !pilot) throw new RelayError(401, mismatch);
    const replacement = legacyRecoveryHash(pilot.recovery_hash) ? await hashRecovery(credential) : undefined;
    return transaction(async client => {
        const { rowCount } = await client.query('SELECT 1 FROM players WHERE id = $1 FOR UPDATE', [id]);
        if (!rowCount) throw new RelayError(401, mismatch);
        if (replacement) await client.query('UPDATE players SET recovery_hash = $1 WHERE id = $2 AND recovery_hash = $3',
            [replacement, id, pilot.recovery_hash]);
        const session = await newSession(client, id, old);
        return { id, name: pilot.display_name, session };
    });
}

export async function logout(token: string | undefined) {
    if (token && secretFormat.test(token)) await database().query('DELETE FROM pilot_sessions WHERE digest = $1', [digest(token)]);
}
