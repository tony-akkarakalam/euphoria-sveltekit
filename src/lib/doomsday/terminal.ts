import { required } from '#lib/dom.ts';
import { transmissions, type DoomsdayProgress, type Progress } from './progress';

type ArchiveStage = 'incomplete' | 'sealed' | 'restored' | 'complete';
type TerminalActions = { close(): void; onHandshake(): void; signal: AbortSignal };

const commands: [name: string, usage: string, flag?: keyof Pick<Progress, 'decrypted' | 'complete'>][] = [
    ['help', 'List archive commands.'],
    ['status', 'Check discovery progress.'],
    ['scan', 'Review the simulated carrier scan.'],
    ['clear', 'Clear this terminal output.'],
    ['exit', 'Close the archive.'],
    ['decrypt', 'Reassemble the archive message.', 'decrypted'],
    ['euphoria', 'Confirm the archive handshake.', 'complete']
];

const archiveRecords: Partial<Record<ArchiveStage, string>> = {
    sealed: `THREE FRAGMENTS RECOVERED.
THE MESSAGE REMAINS SEALED.
WHAT MUST BE DONE TO READ WHAT IS HIDDEN?

ARCHIVE FORMAT / ENCRYPTED`,
    restored: `THE SYSTEM HAS BEEN RESTORED.
BUT RESTORATION REQUIRES A NAME.
THE NAME WAS PRESENT BEFORE THE FIRST SIGNAL.`
};

const rejectedCommands = {
    incomplete: [
        'COMMAND UNRECOGNIZED. THE CARRIER IS STILL INCOMPLETE.',
        'NO MATCH IN THE ARCHIVE. PART OF THE RECORD IS MISSING.',
        'THE ARCHIVE IS LISTENING. THE SIGNAL STILL HAS GAPS.'
    ],
    sealed: [
        'COMMAND UNRECOGNIZED. THE SYSTEM IS WAITING FOR AN ACTION.',
        'THE FRAGMENTS ARE COMPLETE. THE MESSAGE IS NOT.',
        'ACCESS DENIED. THE CONTENT REMAINS SEALED.'
    ],
    restored: [
        'COMMAND UNRECOGNIZED. NO MATCH FOR THAT NAME.',
        'THE RECORD HAS OPENED. THE IDENTITY HAS YET TO BE VERIFIED.',
        'THE SYSTEM REMEMBERS WHAT WAS HERE BEFORE THE TRANSMISSION.'
    ],
    complete: [
        'COMMAND UNRECOGNIZED. THE ARCHIVE IS OPEN.',
        'NO MATCH IN THE RECOVERED RECORD.',
        'HANDSHAKE CONFIRMED. NO FURTHER ACTION RECORDED.'
    ]
};

export function setupDoomsdayTerminal(panel: HTMLElement, progress: DoomsdayProgress, { close, onHandshake, signal }: TerminalActions) {
    const form = required<HTMLFormElement>(panel, '.terminal__form');
    const input = required<HTMLInputElement>(form, 'input');
    const log = required(panel, '.terminal__log');
    const history: string[] = [];
    let historyIndex = 0;
    let draft = '';
    let rejectionStage: ArchiveStage | undefined;
    let rejectionIndex = 0;

    function archiveStage(): ArchiveStage {
        const { complete, decrypted, received } = progress.value;
        if (complete) return 'complete';
        if (decrypted) return 'restored';
        return received.length === transmissions.length ? 'sealed' : 'incomplete';
    }

    function updateLog() {
        if (log.children.length > 24) log.firstElementChild?.remove();
        log.scrollTop = log.scrollHeight;
    }

    function addRecord(stage: ArchiveStage, parent: HTMLElement) {
        const text = archiveRecords[stage];
        if (!text) return;
        const record = document.createElement('p');
        record.className = 'terminal__record';
        record.dataset.archiveStage = stage;
        record.textContent = text;
        parent.append(record);
    }

    function showContext() {
        const stage = archiveStage();
        if (!archiveRecords[stage] || log.querySelector(`[data-archive-stage="${stage}"]`)) return;
        addRecord(stage, log);
        updateLog();
    }

    function reject() {
        const stage = archiveStage();
        if (rejectionStage !== stage) {
            rejectionStage = stage;
            rejectionIndex = 0;
        }
        const replies = rejectedCommands[stage];
        return replies[rejectionIndex++ % replies.length];
    }

    function answer(command: string) {
        const state = progress.value;
        switch (command) {
            case 'help':
                return commands.filter(([, , flag]) => !flag || state[flag])
                    .map(([name, usage]) => `${name}  ${usage}`).join('\n');
            case 'status':
                return [
                    `Broadcast: ${state.broadcast ? 'received' : 'pending'}`,
                    `Receiver: ${state.receiver ? 'online' : 'offline'}`,
                    `Fragments: ${state.received.length} / ${transmissions.length}`,
                    `Terminal: ${state.terminalUnlocked ? 'unlocked' : 'locked'}`,
                    `Message: ${state.decrypted ? 'decrypted' : 'sealed'}`,
                    `Handshake: ${state.complete ? 'complete' : 'pending'}`
                ].join('\n');
            case 'scan': {
                const found = state.received.map(id => String(id).padStart(2, '0')).join(' / ');
                return `Simulated carrier scan. Recovered fragments: ${found || 'none'}.\n${transmissions.length - state.received.length} still unaccounted for.`;
            }
            case 'decrypt':
                if (state.received.length < transmissions.length) {
                    return `Archive sealed. ${transmissions.length - state.received.length} required carrier fragment(s) missing. The carrier still has gaps.`;
                }
                progress.record({ decrypted: true });
                return 'MESSAGE DECRYPTED\nTHE END WAS NEVER A DEADLINE.\nIT WAS THE FIRST TRANSMISSION.';
            case 'euphoria':
                if (!state.decrypted) return 'THE ARCHIVE IS LISTENING. THE MESSAGE IS STILL SEALED.';
                progress.record({ complete: true });
                return 'EUPHORIA RECOGNIZED.\nARCHIVE HANDSHAKE COMPLETE.\nREVELATION UNLOCKED.';
            default:
                return reject();
        }
    }

    form.addEventListener('submit', event => {
        event.preventDefault();
        const entered = input.value.trim();
        if (!entered) return;
        if (history.at(-1) !== entered) {
            history.push(entered);
            if (history.length > 32) history.shift();
        }
        historyIndex = history.length;
        input.value = '';
        draft = '';

        const command = entered.toLowerCase();
        if (command === 'exit') {
            close();
            return;
        }
        if (command === 'clear') {
            log.replaceChildren();
            return;
        }

        const entry = document.createElement('div');
        entry.className = 'terminal__entry';
        const cue = document.createElement('p');
        cue.className = 'terminal__cue';
        cue.textContent = `7X> ${entered}`;
        const output = document.createElement('p');
        output.textContent = answer(command);
        entry.append(cue, output);
        if (command === 'decrypt' && progress.value.decrypted) addRecord('restored', entry);
        log.append(entry);
        if (command === 'euphoria' && progress.value.complete) onHandshake();
        if (command === 'status' || command === 'scan') showContext();
        updateLog();
    }, { signal });

    input.addEventListener('keydown', event => {
        if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
        event.preventDefault();
        if (!history.length) return;
        if (historyIndex === history.length) draft = input.value;
        historyIndex = Math.max(0, Math.min(history.length, historyIndex + (event.key === 'ArrowUp' ? -1 : 1)));
        input.value = history[historyIndex] ?? draft;
        input.setSelectionRange(input.value.length, input.value.length);
    }, { signal });

    return { input, showContext };
}
