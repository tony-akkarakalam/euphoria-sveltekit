const faces = ['800 1em "Big Shoulders Display"', '400 1em "Hanken Grotesk"', '500 1em "JetBrains Mono"'];
const fontDeadlineMs = 1800;
let loading: Promise<boolean> | undefined;

export function prepareDoomsdayFonts() {
    if (!document.fonts?.load) return Promise.resolve(false);
    loading ??= Promise.all(faces.map(face => document.fonts.load(face)))
        .then(result => result.every(font => font.length > 0), () => false);
    return loading;
}

export async function doomsdayFontsReady(signal: AbortSignal) {
    let deadline: number | undefined;
    let stop: () => void = () => {};
    try {
        const fallback = new Promise<boolean>(resolve => {
            stop = () => resolve(false);
            deadline = window.setTimeout(stop, fontDeadlineMs);
            signal.addEventListener('abort', stop, { once: true });
            if (signal.aborted) stop();
        });
        return await Promise.race([prepareDoomsdayFonts(), fallback]);
    } finally {
        clearTimeout(deadline);
        signal.removeEventListener('abort', stop);
    }
}
