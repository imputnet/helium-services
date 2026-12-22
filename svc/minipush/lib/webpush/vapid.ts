import * as z from '@zod/zod';
import { decodeBase64Url, encodeBase64Url } from '@std/encoding/base64url';
import { env } from '../env.ts';
import * as Buf from '../util/buffer.ts';
import * as Crypto from '../util/crypto.ts';
import * as HTTP from '../util/http.ts';

// https://datatracker.ietf.org/doc/html/rfc8292

const ORIGIN = new URL(env.baseUrl).origin;
const MAX_LIFETIME_SECONDS = 24 * 60 * 60;
const CLOCK_SKEW_SECONDS = 60;

const claimsSchema = z.object({ aud: z.string(), exp: z.number() });

export const isValidKey = (key: string) => {
    try {
        const bytes = decodeBase64Url(key);
        return bytes.length === 65 && bytes[0] === 4;
    } catch {
        return false;
    }
};

const getParam = (value: string, name: string) =>
    value
        .split(/[,;]/)
        .map((param) => param.trim())
        .find((param) => param.startsWith(`${name}=`))
        ?.slice(name.length + 1)
        .replaceAll('"', '');

export const stripKey = (cryptoKey?: string) =>
    cryptoKey
        ?.split(/[,;]/)
        .map((param) => param.trim())
        .filter((param) => !param.startsWith('p256ecdsa='))
        .join(';');

const getCredentials = (headers: Headers) => {
    const [scheme, ...rest] = (headers.get('authorization') ?? '').split(' ');
    const value = rest.join(' ');

    switch (scheme.toLowerCase()) {
        case 'vapid':
            return { token: getParam(value, 't'), key: getParam(value, 'k') };
        case 'webpush':
        case 'bearer':
            return {
                token: value,
                key: getParam(headers.get('crypto-key') ?? '', 'p256ecdsa'),
            };
        default:
            return {};
    }
};

const verify = async (token: string, key: string, keyHash: string) => {
    const keyBytes = decodeBase64Url(key);
    if (encodeBase64Url(await Crypto.sha256(keyBytes)) !== keyHash) {
        return false;
    }

    const [header, claims, signature] = token.split('.');
    const { aud, exp } = claimsSchema.parse(
        JSON.parse(new TextDecoder().decode(decodeBase64Url(claims))),
    );

    const lifetime = exp - Date.now() / 1000;
    if (
        new URL(aud).origin !== ORIGIN ||
        lifetime < -CLOCK_SKEW_SECONDS ||
        lifetime > MAX_LIFETIME_SECONDS + CLOCK_SKEW_SECONDS
    ) {
        return false;
    }

    const publicKey = await crypto.subtle.importKey(
        'raw',
        keyBytes,
        { name: 'ECDSA', namedCurve: 'P-256' },
        false,
        ['verify'],
    );

    return await crypto.subtle.verify(
        { name: 'ECDSA', hash: 'SHA-256' },
        publicKey,
        decodeBase64Url(signature),
        Buf.toBytes(`${header}.${claims}`),
    );
};

export const checkAuth = async (headers: Headers, keyHash?: string) => {
    const { token, key } = getCredentials(headers);
    if (!token || !key || !keyHash) {
        return new Response(null, {
            status: HTTP.status.UNAUTHORIZED,
            headers: { 'WWW-Authenticate': 'vapid' },
        });
    }

    if (!await verify(token, key, keyHash).catch(() => false)) {
        return new Response(null, { status: HTTP.status.FORBIDDEN });
    }
};
