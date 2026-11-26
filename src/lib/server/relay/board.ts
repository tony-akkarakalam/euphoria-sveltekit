import type pg from 'pg';
import type { Board, Pilot, PublicRecord, RankingEntry } from '../../game/relay-contract.ts';
import { hz } from '../../game/model-v1.ts';
import { database, transaction } from './db.ts';
import { identity } from './identity.ts';

type RecordFields = { score: number; ticks: number; achieved_ms: string | number };
const order = 'score DESC, ticks DESC, achieved_ms ASC, pilot_id ASC';

export function publicRecord(record: RecordFields): PublicRecord {
    return { score: record.score, seconds: Math.floor(record.ticks / hz), date: new Date(Number(record.achieved_ms)).toISOString().slice(0, 10) };
}

export function newPilot(id: string, name: string): Pilot {
    return { id, name, best: null, recent: [], rank: null };
}

async function top(client: pg.Pool | pg.PoolClient, viewer: string | undefined) {
    const { rows } = await client.query<RecordFields & { pilot_id: string; display_name: string }>(`SELECT b.*, p.display_name
        FROM (SELECT * FROM pilot_best ORDER BY ${order} LIMIT 10) b JOIN players p ON b.pilot_id = p.id
        ORDER BY ${order}`, []);
    return rows.map((row, i): RankingEntry => ({ rank: i + 1, name: row.display_name, you: row.pilot_id === viewer, ...publicRecord(row) }));
}

export async function pilotBoard(token: string | undefined, includeRanking = true): Promise<Board> {
    if (!token) return { player: null, ranking: includeRanking ? await top(database(), undefined) : [] };
    return transaction(async client => {
        await client.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
        const current = await identity(token, client);
        const ranking = includeRanking ? await top(client, current?.id) : [];
        if (!current) return { player: null, ranking };
        const id = current.id;
        const player = newPilot(id, current.display_name);
        const { rows: [best] } = await client.query<RecordFields>('SELECT score,ticks,achieved_ms FROM pilot_best WHERE pilot_id = $1', [id]);
        const { rows } = await client.query<RecordFields>(`SELECT score,ticks,achieved_ms FROM flight_records
            WHERE pilot_id = $1 AND recent ORDER BY id DESC LIMIT 8`, [id]);
        player.recent = rows.map(publicRecord);
        if (best) {
            player.best = publicRecord(best);
            const topRank = ranking.find(entry => entry.you);
            if (topRank) player.rank = topRank.rank;
            else {
                const { rows: [result] } = await client.query<{ rank: number }>(`SELECT (count(*) + 1)::integer AS rank FROM pilot_best
                    WHERE score > $1 OR (score = $1 AND ticks > $2)
                    OR (score = $1 AND ticks = $2 AND (achieved_ms, pilot_id) < ($3::bigint, $4::text COLLATE "C"))`,
                    [best.score, best.ticks, best.achieved_ms, id]);
                player.rank = result.rank;
            }
        }
        return { player, ranking };
    });
}
