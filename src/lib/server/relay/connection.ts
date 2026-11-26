/** Keep remote connections on hostname-verified TLS, including operator scripts. */
export function postgresUrl(value: string | undefined) {
    const invalid = () => new Error('Invalid PostgreSQL connection settings.');
    let url: URL;
    try { url = new URL(value ?? ''); }
    catch { throw invalid(); }
    if (!['postgresql:', 'postgres:'].includes(url.protocol) || !url.hostname || url.pathname.length < 2
        || url.hash || url.searchParams.has('host')) throw invalid();
    const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    if (!loopback && (url.searchParams.getAll('sslmode').join(',') !== 'verify-full'
        || url.searchParams.has('ssl') || process.env.NODE_TLS_REJECT_UNAUTHORIZED === '0')) throw invalid();
    return url.href;
}

export function poolSize(value: string | undefined) {
    if (value === undefined || value === '') return 8;
    if (!/^(?:[1-9]|1[0-9]|20)$/.test(value)) throw new Error('Invalid PostgreSQL pool size.');
    return Number(value);
}
