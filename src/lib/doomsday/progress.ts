export type Progress = {
    broadcast: boolean;
    receiver: boolean;
    received: number[];
    terminalUnlocked: boolean;
    decrypted: boolean;
    complete: boolean;
    diagnostics?: number[];
};

const progressKey = 'euphoria.doomsday.v1';

export const transmissions = [
    {
        id: 1, from: 713, to: 714, title: 'The warning',
        message: 'THE SIGNAL WAS NOT MEANT TO BE FOUND.',
        note: 'NOT EVERY NUMBER IS A COORDINATE. SOME ARE DESTINATIONS. THE NEXT LIES JUST BEYOND THE FIRST GAP.'
    },
    {
        id: 2, from: 716, to: 717, title: 'The coordinates',
        message: 'FOLLOW THE FREQUENCY. THE ANSWER IS BURIED DEEPER.',
        note: 'ARCHIVE ROUTE RECOVERED. THE KEY REPEATS ON THE FAR SIDE OF THE NEXT SILENCE.'
    },
    {
        id: 3, from: 719, to: 720, title: 'The key',
        message: 'THE SYSTEM REMEMBERS THOSE WHO LISTEN.',
        note: 'THREE FRAGMENTS. ONE INSTRUCTION. THE LOCK REMEMBERS.'
    }
];

export function validateProgress(input?: unknown): Progress {
    const value = input && typeof input === 'object' ? input as Record<string, unknown> : {};
    const broadcast = value.broadcast === true;
    const receiver = broadcast && value.receiver === true;
    const saved = value.received;
    const received = receiver && Array.isArray(saved)
        ? transmissions.filter(({ id }) => saved.includes(id)).map(({ id }) => id)
        : [];
    const terminalUnlocked = received.includes(2);
    const decrypted = received.length === transmissions.length && value?.decrypted === true;
    const state: Progress = { broadcast, receiver, received, terminalUnlocked, decrypted, complete: decrypted && value?.complete === true };
    const savedDiagnostics = value.diagnostics;
    if (receiver && Array.isArray(savedDiagnostics)) {
        const diagnostics = transmissions.map(({ id }) => {
            const tier: unknown = savedDiagnostics[id - 1];
            return typeof tier === 'number' && Number.isInteger(tier) && tier > 0 && tier <= 3 ? tier : 0;
        });
        if (diagnostics.some(Boolean)) state.diagnostics = diagnostics;
    }
    return state;
}

export type DoomsdayProgress = ReturnType<typeof createDoomsdayProgress>;

export function createDoomsdayProgress() {
    let progress = validateProgress();
    try {
        progress = validateProgress(JSON.parse(localStorage.getItem(progressKey) ?? 'null'));
    } catch {
        // The visit can continue with in-memory progress.
    }

    return {
        get value() { return progress; },
        record(change: Partial<Progress>) {
            const next = validateProgress({ ...progress, ...change });
            if (JSON.stringify(next) === JSON.stringify(progress)) return;
            progress = next;
            try {
                localStorage.setItem(progressKey, JSON.stringify(progress));
            } catch {
                // Browsers with unavailable storage keep this visit's discoveries in memory.
            }
        }
    };
}
