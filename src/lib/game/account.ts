import { resolve } from '$app/paths';
import { required } from '#lib/dom.ts';
import { formatScore, formatTime } from './format';
import type { AcceptedRun, Board, IssuedRun, Pilot, RankingEntry } from './relay-contract';
import type { Segment } from './model-v1';

interface Contract {
    leaderboard: Board;
    register: { player: Pilot; credential: string };
    recover: { player: Pilot };
    logout: { ok: true };
    'start-run': IssuedRun;
    'submit-score': AcceptedRun;
}

class RelayDeliveryError extends Error {}

export function setupAccount(root: HTMLElement, signal: AbortSignal) {
    const find = <T extends HTMLElement = HTMLElement>(name: string) => required<T>(root, `[data-${name}]`);
    const options = { signal };
    const rankedStart = find<HTMLButtonElement>('ranked-start');
    const profile = find('profile');
    const ranking = find<HTMLTableElement>('ranking');
    const receipt = find('credential');
    const signOut = find<HTMLButtonElement>('signout');
    const status = find('account-message');
    let player: Pilot | null = null;
    let revision = 0;

    async function request<A extends keyof Contract>(action: A, body?: Record<string, unknown>): Promise<Contract[A]> {
        const controller = new AbortController();
        const abort = () => controller.abort();
        const timer = setTimeout(abort, 8000);
        signal.addEventListener('abort', abort, { once: true });
        if (signal.aborted) abort();
        const failure = 'Shared records are currently unavailable.';
        try {
            const response = await fetch(resolve('/api/last-signal/[action]', { action }), {
                credentials: 'same-origin', cache: 'no-store', signal: controller.signal,
                ...(body && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
            });
            const unreadable = () => response.ok || response.status >= 500 ? new RelayDeliveryError(failure) : new Error(failure);
            if (!response.headers.get('content-type')?.includes('application/json')) throw unreadable();
            const data = await response.json().catch(() => { throw unreadable(); });
            if (!response.ok) {
                const message = typeof data?.error === 'string' ? data.error : failure;
                if (response.status >= 500) throw new RelayDeliveryError(message);
                throw new Error(message);
            }
            return data;
        } catch (error) {
            if (controller.signal.aborted || error instanceof TypeError) throw new RelayDeliveryError(failure);
            throw error;
        } finally {
            clearTimeout(timer);
            signal.removeEventListener('abort', abort);
        }
    }

    function showPlayer(value: Pilot | null) {
        player = value;
        profile.hidden = !player;
        find('history').hidden = !player?.recent?.length;
        signOut.hidden = !player;
        rankedStart.hidden = !player;
        find('enlist').hidden = Boolean(player);
        find('player-copy').textContent = player ? `Authenticated pilot · ${player.id}` : 'Fly in practice or register to rank your runs.';
        if (!player) return;
        find('pilot').textContent = player.name;
        find('personal').textContent = player.best ? formatScore(player.best.score) : 'Unranked';
        find('rank').textContent = player.rank ? `#${player.rank}` : '—';
        find('history-list').replaceChildren(...player.recent.map(record => {
            const line = document.createElement('li');
            line.textContent = `${formatScore(record.score)} points · ${formatTime(record.seconds)} · ${record.date} UTC`;
            return line;
        }));
    }

    function showRanking(entries: RankingEntry[]) {
        ranking.tBodies[0].replaceChildren(...entries.map(entry => {
            const row = document.createElement('tr');
            if (entry.you) row.dataset.you = '';
            for (const value of [entry.rank, entry.name, formatScore(entry.score), formatTime(entry.seconds), entry.date]) {
                row.insertCell().textContent = String(value);
            }
            return row;
        }));
        ranking.hidden = !entries.length;
        find('ranking-message').textContent = entries.length ? '' : 'The shared record is empty. Complete a ranked flight to open it.';
    }

    async function refresh() {
        const ticket = ++revision;
        try {
            const { player, ranking } = await request('leaderboard');
            if (signal.aborted || ticket !== revision) return;
            showPlayer(player);
            showRanking(ranking);
        } catch {
            if (!signal.aborted && ticket === revision) find('ranking-message').textContent = 'Shared records are offline. Practice is available.';
        }
    }

    function discardReceipt() {
        receipt.hidden = true;
        find('issued-id').textContent = '';
        find('issued-code').textContent = '';
    }

    find('download-record')?.addEventListener('click', () => {
        const id = find('issued-id').textContent;
        const credential = find('issued-code').textContent;
        if (receipt.hidden || !id || !credential || player?.id !== id) {
            status.textContent = 'The recovery record is unavailable for the current pilot.';
            return;
        }

        const link = document.createElement('a');
        link.hidden = true;
        let url: string | undefined;
        try {
            if (!('download' in link)) throw new Error('Downloads unavailable');
            link.download = 'Euphoria-Last-Signal-Recovery-Record.txt';
            const record = [
                'EUPHORIA / LAST SIGNAL', 'Recovery Record', '',
                `Player ID: ${id}`, `Recovery credential: ${credential}`, '',
                'To recover your pilot, open Last Signal, select “Recover a pilot identity”,',
                'and enter the Player ID and recovery credential above.', '',
                'Keep this file private and store it securely. Anyone with both values can recover this pilot.', ''
            ].join('\n');
            url = URL.createObjectURL(new Blob([record], { type: 'text/plain;charset=utf-8' }));
            link.href = url;
            receipt.append(link);
            link.click();
            status.textContent = 'Download requested. Check your browser’s downloads.';
        } catch {
            status.textContent = 'Could not start the download. Try again or save the two values shown above.';
        } finally {
            link.remove();
            const objectUrl = url;
            if (objectUrl) setTimeout(() => URL.revokeObjectURL(objectUrl), 5000);
        }
    }, options);

    for (const action of ['register', 'recover'] as const) {
        const form = find<HTMLFormElement>(action);
        const button = required<HTMLButtonElement>(form, 'button');
        button.disabled = false;
        form.addEventListener('submit', async event => {
            event.preventDefault();
            const body = Object.fromEntries(new FormData(form));
            form.reset();
            button.disabled = true;
            status.textContent = 'Verifying pilot record…';
            try {
                const result = action === 'register' ? await request('register', body) : await request('recover', body);
                if (signal.aborted) return;
                revision++;
                showPlayer(result.player);
                if ('credential' in result) {
                    find('issued-id').textContent = result.player.id;
                    find('issued-code').textContent = typeof result.credential === 'string' ? result.credential : '';
                    receipt.hidden = false;
                    find('dismiss-code').focus();
                } else find('ranked-start').focus();
                status.textContent = action === 'register' ? 'Pilot registered.' : 'Identity recovered.';
                void refresh();
            } catch (error) {
                if (!signal.aborted) status.textContent = error instanceof Error ? error.message : 'Shared records are currently unavailable.';
            } finally {
                button.disabled = false;
            }
        }, options);
    }

    find('dismiss-code').addEventListener('click', () => {
        discardReceipt();
        find('ranked-start').focus();
    }, options);
    signOut.addEventListener('click', async () => {
        signOut.disabled = true;
        try {
            await request('logout', {});
            if (signal.aborted) return;
            revision++;
            discardReceipt();
            showPlayer(null);
            status.textContent = 'Pilot signed out.';
            required(find('register'), 'input').focus();
            void refresh();
        } catch (error) {
            if (!signal.aborted) status.textContent = error instanceof Error ? error.message : 'Shared records are currently unavailable.';
        } finally {
            signOut.disabled = false;
        }
    }, options);
    signal.addEventListener('abort', discardReceipt, { once: true });
    void refresh();
    return {
        get player() { return player; },
        issueRun: () => request('start-run', {}),
        async submit(run: { token: string; moves: Segment[] }) {
            const result = await request('submit-score', run).catch(error => {
                if (!(error instanceof RelayDeliveryError) || signal.aborted) throw error;
                return request('submit-score', run);
            });
            await refresh();
            return result;
        }
    };
}
