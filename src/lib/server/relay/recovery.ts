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

export function hashRecovery(credential: string) {
    return budget(async () => {
        const salt = randomBytes(16);
        const key = await derive(credential, salt);
        return `scrypt-v1$${salt.toString('hex')}$${key.toString('hex')}`;
    });
}

export function verifyRecovery(credential: string, stored: string | undefined) {
    return budget(async () => {
        if (stored && legacyRecoveryHash(stored)) {
            return bcrypt.compare(credential, stored);
        }
        const match = nativeHash.exec(stored ?? '') ?? nativeHash.exec(dummyHash)!;
        const candidate = await derive(credential, Buffer.from(match[1], 'hex'));
        return timingSafeEqual(candidate, Buffer.from(match[2], 'hex')) && Boolean(stored && nativeHash.test(stored));
    });
}
