import { assertEquals } from '@std/assert';
import { encodeBase64Url } from '@std/encoding/base64url';
import { FakeUA, push, startNode } from './helpers.ts';

const makeSigner = async () => {
    const { privateKey, publicKey } = await crypto.subtle.generateKey(
        { name: 'ECDSA', namedCurve: 'P-256' },
        true,
        ['sign', 'verify'],
    );
    const key = encodeBase64Url(
        await crypto.subtle.exportKey('raw', publicKey),
    );

    const sign = async (claims: unknown) => {
        const input = [{ alg: 'ES256' }, claims]
            .map((part) => encodeBase64Url(JSON.stringify(part)))
            .join('.');
        const signature = await crypto.subtle.sign(
            { name: 'ECDSA', hash: 'SHA-256' },
            privateKey,
            new TextEncoder().encode(input),
        );
        return `${input}.${encodeBase64Url(signature)}`;
    };

    return { key, sign };
};

const inHours = (n: number) => Math.floor(Date.now() / 1000) + n * 60 * 60;

const setup = async (env?: Record<string, string>) => {
    const node = await startNode(env);
    const ua = await FakeUA.connect(node.wsUrl);
    await ua.hello();

    return {
        node,
        ua,
        app: await makeSigner(),
        claims: { aud: new URL(node.url).origin, exp: inHours(1) },
        stop: async () => {
            await ua.close();
            await node.stop();
        },
    };
};

Deno.test('accepts pushes signed with the right key', async () => {
    const { ua, app, claims, stop } = await setup();
    try {
        const { endpoint } = await ua.register(undefined, app.key);
        const token = await app.sign(claims);

        const credentials: Record<string, string>[] = [
            { authorization: `vapid t=${token}, k=${app.key}` },
            { authorization: `Vapid k="${app.key}",t="${token}"` },
            {
                authorization: `WebPush ${token}`,
                'crypto-key': `dh=abc;p256ecdsa=${app.key}`,
            },
            {
                authorization: `Bearer ${token}`,
                'crypto-key': `p256ecdsa=${app.key}, dh=abc`,
            },
        ];

        for (const headers of credentials) {
            assertEquals((await push(endpoint, 'x', headers)).status, 201);
            const message = await ua.notification();
            assertEquals(
                message.headers.crypto_key,
                headers['crypto-key'] && 'dh=abc',
            );
        }
    } finally {
        await stop();
    }
});

Deno.test('rejects pushes with missing or invalid credentials', async () => {
    const { ua, app, claims, stop } = await setup({
        MINIPUSH_RATE_LIMIT_PER_CHANNEL: '1',
    });
    const other = await makeSigner();
    try {
        const { endpoint } = await ua.register(undefined, app.key);
        const send = async (token: string, key = app.key) => {
            const authorization = `vapid t=${token}, k=${key}`;
            return (await push(endpoint, 'x', { authorization })).status;
        };

        const res = await push(endpoint, 'x');
        assertEquals(res.status, 401);
        assertEquals(res.headers.get('www-authenticate'), 'vapid');

        const valid = await app.sign(claims);
        const [header, , signature] = valid.split('.');
        const [, forged] = (await other.sign({ ...claims, exp: inHours(2) }))
            .split('.');

        assertEquals(await send(await other.sign(claims), other.key), 403);
        assertEquals(await send(await other.sign(claims)), 403);
        assertEquals(await send(`${header}.${forged}.${signature}`), 403);
        assertEquals(await send(valid, 'garbage'), 403);
        assertEquals(await send('garbage'), 403);

        for (
            const invalid of [
                { aud: 'https://example.com' },
                { aud: undefined },
                { exp: undefined },
                { exp: inHours(-1) },
                { exp: inHours(48) },
            ]
        ) {
            const token = await app.sign({ ...claims, ...invalid });
            assertEquals(await send(token), 403);
        }

        // none of the above counted towards the rate limit
        assertEquals(await send(valid), 201);
        assertEquals(await send(valid), 429);
    } finally {
        await stop();
    }
});

Deno.test('refuses invalid keys without disconnecting', async () => {
    const { ua, stop } = await setup();
    try {
        for (const key of ['', '1234567890123', '103953800507']) {
            ua.send({
                messageType: 'register',
                channelID: crypto.randomUUID(),
                key,
            });
            const res = await ua.next((m) => m.messageType === 'register');
            assertEquals(res.status, 400);
        }

        await ua.register();
    } finally {
        await stop();
    }
});

Deno.test('can require vapid', async () => {
    const lax = await setup();
    const { endpoint } = await lax.ua.register();
    await lax.stop();

    const { ua, app, stop } = await setup({
        ...lax.node.env,
        MINIPUSH_REQUIRE_VAPID: 'true',
    });
    try {
        assertEquals((await push(endpoint, 'x')).status, 401);

        ua.send({ messageType: 'register', channelID: crypto.randomUUID() });
        const res = await ua.next((m) => m.messageType === 'register');
        assertEquals(res.status, 400);

        await ua.register(undefined, app.key);
    } finally {
        await stop();
    }
});
