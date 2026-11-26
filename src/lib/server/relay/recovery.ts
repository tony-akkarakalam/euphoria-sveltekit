import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { RelayError } from './db.ts';

// The negative lookahead enforces absolute end-of-input, including line terminators.
const hex = /^[a-f0-9]{64}(?![\s\S])/;
const nativeHash = /^scrypt-v1\$([a-f0-9]{32})\$([a-f0-9]{64})(?![\s\S])/;
const bcryptHash = /^\$2[aby]\$(0[4-9]|1[0-4])\$[./A-Za-z0-9]{53}(?![\s\S])/;
const dummyHash = `scrypt-v1$${'0'.repeat(32)}$${'0'.repeat(64)}`;
let active = 0;

export const pilotIdFormat = /^LS-[a-f0-9]{16}(?![\s\S])/;
export const pilotNameFormat = /^[A-Za-z0-9_-]{3,20}(?![\s\S])/;
export const secretFormat = hex;
export const legacyRecoveryHash = (value: string) => bcryptHash.test(value);
export const trimLegacy = (value: unknown) => typeof value === 'string' ? value.replace(/^[ \t\r\n\v\0]+|[ \t\r\n\v\0]+$/g, '') : '';

function derive(credential: string, salt: Buffer): Promise<Buffer> {
    return new Promise((resolve, reject) => {
        scrypt(credential, salt, 32, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 },
            (error, key) => error ? reject(error) : resolve(key));
    });
}

async function budget<T>(work: () => Promise<T>) {
    if (active >= 3) throw new RelayError(503, 'The relay is busy. Try again shortly.');
    active++;
    try { return await work(); }
    finally { active--; }
}

async function newHash(credential: string) {
    const salt = randomBytes(16);
    const key = await derive(credential, salt);
    return `scrypt-v1$${salt.toString('hex')}$${key.toString('hex')}`;
}

export function hashRecovery(credential: string) {
    return budget(() => newHash(credential));
}

export function verifyRecovery(credential: string, stored: string | undefined): Promise<{ replacement?: string } | null> {
    return budget(async () => {
        if (stored && legacyRecoveryHash(stored)) {
            // Give legacy failures the same scrypt work as a missing or native record.
            // Reuse the result for migration only after bcrypt proves the credential.
            const [verified, replacement] = await Promise.allSettled([bcrypt.compare(credential, stored), newHash(credential)]);
            if (replacement.status === 'rejected') throw replacement.reason;
            return verified.status === 'fulfilled' && verified.value ? { replacement: replacement.value } : null;
        }
        const native = nativeHash.exec(stored ?? '');
        const match = native ?? nativeHash.exec(dummyHash)!;
        const candidate = await derive(credential, Buffer.from(match[1], 'hex'));
        const matches = timingSafeEqual(candidate, Buffer.from(match[2], 'hex'));
        return native && matches ? {} : null;
    });
}
