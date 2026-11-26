import { pilotIdFormat, pilotNameFormat, legacyRecoveryHash, secretFormat } from '../src/lib/server/relay/recovery.ts';
import { hz, rankedLimit } from '../src/lib/game/model-v1.ts';

const epoch = value => Number.isSafeInteger(value) && value > 0 && value <= 253402300799;
const integer = (value, lower, upper) => Number.isSafeInteger(value) && value >= lower && value <= upper;
const map = value => value && typeof value === 'object' && (!Array.isArray(value) || !value.length) ? Object.entries(value) : null;

function eligible(record) {
    if (!record || !integer(record.ticks, 90, rankedLimit) || record.seconds !== Math.floor(record.ticks / hz)
        || !integer(record.hull, 0, 3) || !integer(record.achieved, 1, 253402300799999)
        || !integer(record.energy, 0, 1000) || !integer(record.score, 0, 1000000)) return false;
    let rocks = 0;
    let waves = 0;
    for (let tick = 38; tick <= record.ticks;) {
        const difficulty = Math.min(8, Math.floor(tick / 330));
        rocks += Math.min(5, 2 + Math.floor(difficulty / 2));
        waves++;
        tick += Math.max(29, 88 - difficulty * 7);
    }
    const points = record.score - Math.floor(record.ticks * 12 / hz);
    return record.wave === waves && record.energy <= waves - Math.floor(waves / 6)
        && points >= 100 * record.energy && points <= record.energy * 500 + 30 * rocks && points % 10 === 0;
}

const metric = record => [record.score, record.ticks, record.energy, record.hull, record.wave, record.achieved];
const duplicateKey = record => metric(record).join(':');
const better = (a, b) => b.score - a.score || b.ticks - a.ticks || a.achieved - b.achieved;
const compareIds = (a,b) => a < b ? -1 : a > b ? 1 : 0;

function hasDuplicateKeys(text) {
    const stack = [];
    for (const token of text.matchAll(/"(?:[^"\\]|\\.)*"\s*:?|[{}\[\]]/gs)) {
        const value = token[0];
        if (value === '{') stack.push(new Set());
        else if (value === '[') stack.push(null);
        else if (value === '}' || value === ']') stack.pop();
        else if (value.endsWith(':')) {
            const key = JSON.parse(value.slice(0, -1));
            const fields = stack.at(-1);
            if (fields?.has(key)) return true;
            fields?.add(key);
        }
    }
    return false;
}

export function inspectSnapshot(text, at = Math.floor(Date.now() / 1000)) {
    const counts = { players: 0, best: 0, recent: 0, eligible: 0, duplicateRecent: 0, duplicateNames: 0,
        liveSessions: 0, expiredSessions: 0, liveRuns: 0, expiredRuns: 0, rateBuckets: 0, invalid: 0 };
    const issues = [];
    function flag(message) { counts.invalid++; issues.push(message); }
    let data;
    try { data = JSON.parse(text); } catch { flag('Snapshot JSON could not be decoded.'); }
    if (data && hasDuplicateKeys(text)) flag('Snapshot contains a duplicate JSON key.');
    const players = new Map();
    const sessions = [];
    const names = new Set();
    if (data?.version !== 1 || typeof data.key !== 'string' || !secretFormat.test(data.key)) flag('Invalid legacy version or signing-key metadata.');
    for (const kind of ['players','sessions','runs','limits']) if (!map(data?.[kind])) flag(`Invalid ${kind} collection.`);

    for (const [index, [id, pilot]] of (map(data?.players) ?? []).entries()) {
        counts.players++;
        const label = `Pilot row ${index + 1}`;
        if (!pilotIdFormat.test(id) || !pilot || typeof pilot.name !== 'string' || !pilotNameFormat.test(pilot.name)
            || typeof pilot.recovery !== 'string' || !legacyRecoveryHash(pilot.recovery)) {
            flag(label + ' has invalid identity or an unsupported recovery hash.');
            continue;
        }
        const nameKey = pilot.name.toLowerCase();
        if (names.has(nameKey)) { counts.duplicateNames++; flag(label + ' duplicates a canonical pilot name.'); }
        names.add(nameKey);
        if (pilot.best !== null) {
            counts.best++;
            if (!eligible(pilot.best)) flag(label + ' has an invalid best flight.');
            else counts.eligible++;
        }
        if (!Array.isArray(pilot.recent) || pilot.recent.length > 8) flag(label + ' has invalid recent-flight history.');
        const recent = Array.isArray(pilot.recent) ? pilot.recent : [];
        const seen = new Set();
        for (const [ordinal, record] of recent.entries()) {
            counts.recent++;
            if (!eligible(record)) { flag(label + ` has an invalid recent flight at position ${ordinal + 1}.`); continue; }
            counts.eligible++;
            const fingerprint = duplicateKey(record);
            if (seen.has(fingerprint)) counts.duplicateRecent++;
            seen.add(fingerprint);
            if (!eligible(pilot.best) || better(record, pilot.best) < 0) flag(label + ' has recent history inconsistent with its best.');
        }
        players.set(id, { name: pilot.name, hash: pilot.recovery, best: pilot.best, recent });
    }
    const perPilotSessions = new Map();
    for (const [index, [digest, saved]] of (map(data?.sessions) ?? []).entries()) {
        if (!secretFormat.test(digest) || !players.has(saved?.player) || !epoch(saved?.until)) flag(`Invalid session at position ${index + 1}.`);
        else if (saved.until > at) {
            const size = (perPilotSessions.get(saved.player) ?? 0) + 1;
            perPilotSessions.set(saved.player, size);
            if (size > 8) flag(`Too many active sessions at position ${index + 1}.`);
            sessions.push({ digest, player: saved.player, until: saved.until });
            counts.liveSessions++;
        } else counts.expiredSessions++;
    }
    for (const [index,[key, run]] of (map(data?.runs) ?? []).entries()) {
        if (!/^[a-f0-9]{16}$/.test(key) || !players.has(run?.player) || !epoch(run?.until) || typeof run.used !== 'boolean') {
            flag(`Invalid legacy run at position ${index + 1}.`);
        } else if (run.until > at) counts.liveRuns++;
        else counts.expiredRuns++;
    }
    for (const [index,[key, bucket]] of (map(data?.limits) ?? []).entries()) {
        if (!/^[a-z-]+:[a-f0-9]{64}$/.test(key) || !epoch(bucket?.until) || !integer(bucket?.count, 1, 10000)) {
            flag(`Invalid legacy rate bucket at position ${index + 1}.`);
        }
        counts.rateBuckets++;
    }
    const board = counts.invalid ? [] : [...players].filter(([, pilot]) => pilot.best)
        .sort(([aid,a],[bid,b]) => better(a.best,b.best) || compareIds(aid,bid)).map(([id, pilot]) => [id, ...metric(pilot.best)]);
    return { players, sessions, board, counts, issues };
}

export async function importSnapshot(client, snapshot, digest, includeSessions) {
    if (snapshot.counts.invalid || snapshot.counts.liveRuns) throw new Error('Unsafe snapshot: resolve invalid rows and drain live legacy runs.');
    await client.query('BEGIN');
    try {
        await client.query('SELECT pg_advisory_xact_lock(70567102)');
        const prior = await client.query('SELECT include_sessions FROM relay_imports WHERE snapshot_sha256 = $1', [digest]);
        if (prior.rowCount) {
            if (prior.rows[0].include_sessions !== includeSessions) throw new Error('This snapshot was imported with a different session policy.');
            await client.query('COMMIT');
            return { status: 'already-applied' };
        }
        const { rows: [present] } = await client.query('SELECT EXISTS(SELECT 1 FROM players) OR EXISTS(SELECT 1 FROM relay_imports) AS occupied');
        if (present.occupied) throw new Error('Snapshot import requires an empty pilot database.');
        async function addRecord(id, label, record, recent) {
            const { rows } = await client.query(`INSERT INTO flight_records (pilot_id, import_key, recent, score,ticks,energy,hull,wave,achieved_ms)
                VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`, [id, `${digest}:${id}:${label}`, recent, ...metric(record)]);
            return rows[0].id;
        }
        let representedBests = 0;
        for (const [id, pilot] of snapshot.players) {
            await client.query('INSERT INTO players (id, display_name, recovery_hash) VALUES ($1,$2,$3)', [id,pilot.name,pilot.hash]);
            let bestId;
            for (let i = pilot.recent.length - 1; i >= 0; i--) {
                const record = pilot.recent[i];
                const row = await addRecord(id, 'recent-' + i, record, true);
                if (pilot.best && duplicateKey(record) === duplicateKey(pilot.best)) bestId = row;
            }
            if (pilot.best) {
                if (bestId) representedBests++;
                bestId ??= await addRecord(id, 'best', pilot.best, false);
                await client.query('INSERT INTO pilot_best (pilot_id,record_id,score,ticks,achieved_ms) VALUES ($1,$2,$3,$4,$5)',
                    [id,bestId,pilot.best.score,pilot.best.ticks,pilot.best.achieved]);
            }
        }
        if (includeSessions) {
            for (const session of snapshot.sessions) {
                await client.query('INSERT INTO pilot_sessions (digest,pilot_id,expires_at) VALUES ($1,$2,to_timestamp($3))',
                    [session.digest,session.player,session.until]);
            }
        }
        const { rows } = await client.query(`SELECT b.pilot_id, b.score, b.ticks, b.achieved_ms, f.energy, f.hull, f.wave
            FROM pilot_best b JOIN flight_records f ON b.record_id = f.id
            ORDER BY b.score DESC,b.ticks DESC,b.achieved_ms,b.pilot_id`);
        const board = rows.map(row => [row.pilot_id,row.score,row.ticks,row.energy,row.hull,row.wave,Number(row.achieved_ms)]);
        if (JSON.stringify(board) !== JSON.stringify(snapshot.board)) throw new Error('Database order does not match the legacy board.');
        await client.query('INSERT INTO relay_imports (snapshot_sha256,include_sessions,source_players,source_best,source_recent) VALUES ($1,$2,$3,$4,$5)',
            [digest,includeSessions,snapshot.counts.players,snapshot.counts.best,snapshot.counts.recent]);
        await client.query('COMMIT');
        return { status: 'applied', boardMatches: true, representedBests };
    } catch (error) { await client.query('ROLLBACK'); throw error; }
}
