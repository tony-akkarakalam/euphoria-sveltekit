import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import path from 'node:path';

const mime = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.webp': 'image/webp',
    '.woff2': 'font/woff2',
    '.mp4': 'video/mp4',
    '.webm': 'video/webm'
};

export async function serveReference(directory) {
    const root = path.resolve(directory);
    const server = createServer(async (req, res) => {
        const pathname = new URL(req.url, 'http://127.0.0.1').pathname;
        const name = pathname === '/' ? '/index.html' : pathname;
        if (!/^\/(?:index\.html|last-signal\.html|(?:css|js|assets)\/[A-Za-z0-9/_.-]+)$/.test(name) || name.includes('..')) {
            res.writeHead(404).end();
            return;
        }
        const file = path.join(root, name);
        const contentType = mime[path.extname(file)];
        const info = await stat(file).catch(() => null);
        if (!contentType || !info?.isFile()) {
            res.writeHead(404).end();
            return;
        }
        const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? '');
        const start = range ? Number(range[1]) : 0;
        const end = range?.[2] ? Math.min(Number(range[2]), info.size - 1) : info.size - 1;
        if (start > end) {
            res.writeHead(416, { 'Content-Range': `bytes */${info.size}` }).end();
            return;
        }
        res.writeHead(range ? 206 : 200, {
            'Content-Type': contentType,
            'Accept-Ranges': 'bytes',
            'Content-Length': end - start + 1,
            ...(range && { 'Content-Range': `bytes ${start}-${end}/${info.size}` })
        });
        if (req.method === 'HEAD') res.end();
        else {
            const stream = createReadStream(file, { start, end });
            res.on('close', () => stream.destroy());
            stream.pipe(res);
        }
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    return {
        url: `http://127.0.0.1:${server.address().port}/`,
        close() {
            server.closeAllConnections();
            return new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
        }
    };
}

export function chromiumOptions() {
    const executablePath = process.env.EUPHORIA_CHROMIUM || (process.platform === 'win32'
        ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : undefined);
    return executablePath ? { executablePath } : { channel: 'chrome' };
}

export async function serveBuild(base, environment = {}) {
    const child = spawn(process.execPath, ['build'], {
        env: { ...process.env, ...environment, HOST: '127.0.0.1', PORT: '0' },
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe']
    });
    const closed = once(child, 'close');
    let output = '';
    child.stderr.on('data', chunk => { output += chunk; });
    const host = await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error(`Adapter startup timed out. ${output}`)), 12000);
        child.stdout.on('data', chunk => {
            output += chunk;
            const match = /Listening on (http:\/\/[^\s]+)/.exec(output);
            if (match) {
                clearTimeout(timer);
                resolve(match[1]);
            }
        });
        child.once('error', error => { clearTimeout(timer); reject(error); });
        child.once('close', () => { clearTimeout(timer); reject(new Error(`Adapter stopped. ${output}`)); });
    }).catch(async error => {
        child.kill();
        await closed.catch(() => {});
        throw error;
    });
    return {
        url: new URL(base + '/', host).href,
        get output() { return output; },
        async close() {
            child.kill();
            await closed;
        }
    };
}
