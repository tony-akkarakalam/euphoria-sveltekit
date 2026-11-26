export type Trace = (event: string, details?: Record<string, unknown>) => void;

declare global {
    interface Window {
        euphoriaIntroDebug?: {
            log: Trace;
            snapshot(): {
                features: Record<string, unknown>;
                events: { ms: number; event: string; details?: Record<string, unknown> }[];
            };
        };
    }
}

export function errorName(error: unknown): string {
    return error instanceof Error ? error.name : 'UnknownError';
}
