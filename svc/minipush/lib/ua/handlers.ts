import { ServerMessage } from './server-schema.ts';
import { env } from '../env.ts';
import { HTTPStatus } from '../rfc/7231.ts';

import * as UAID from './uaid.ts';
import * as g_state from './state.ts';
import type * as C from './client-schema.ts';
import * as Channel from '../webpush/chid.ts';
import * as Vapid from '../webpush/vapid.ts';

type HandlerReturn = ServerMessage | null;
type Handler<T extends C.ClientMessage> = (
    state: g_state.ConnectionState,
    message: T,
) => HandlerReturn | Promise<HandlerReturn>;

const handleHello: Handler<C.ClientHello> = async (state, msg) => {
    if (state.uaidInternal) {
        throw 'hello already handled';
    }

    let uaid = msg.uaid;
    let uaidInternal = uaid && await UAID.unwrap(uaid).catch(() => undefined);

    if (
        !uaid || !uaidInternal ||
        (msg.channelIDs?.length ?? 0) > env.maxChannelsPerUaid
    ) {
        uaid = await UAID.generate();
        uaidInternal = await UAID.unwrap(uaid);
    } else if (msg.channelIDs) {
        for (const channel of msg.channelIDs) {
            g_state.onChannelRegistered(state, channel);
        }
    }

    state.uaidInternal = uaidInternal;

    // TODO: handle registration for msg.broadcasts
    return {
        messageType: 'hello',
        uaid,
        status: 200,
        use_webpush: true,
        broadcasts: msg.broadcasts,
    };
};

const handleRegister: Handler<C.ClientRegister> = async (state, msg) => {
    if (!state.uaidInternal) {
        return null;
    }

    const isKeyAllowed = msg.key === undefined
        ? !env.requireVapid
        : Vapid.isValidKey(msg.key);
    if (!isKeyAllowed) {
        return {
            messageType: 'register',
            channelID: msg.channelID,
            status: HTTPStatus.BAD_REQUEST,
        };
    }

    if (!g_state.onChannelRegistered(state, msg.channelID)) {
        return {
            messageType: 'register',
            channelID: msg.channelID,
            status: HTTPStatus.PAYLOAD_TOO_LARGE,
        };
    }

    return {
        messageType: 'register',
        channelID: msg.channelID,
        status: 200,
        pushEndpoint: await Channel.makeEndpoint(
            state.uaidInternal,
            msg.channelID,
            msg.key,
        ),
    };
};

const handleUnregister: Handler<C.ClientUnregister> = (state, msg) => {
    if (!state.uaidInternal) {
        return null;
    }

    g_state.onChannelUnregistered(state, msg.channelID);

    return {
        messageType: 'unregister',
        channelID: msg.channelID,
        status: 200,
    };
};

const handleBroadcastSubscribe: Handler<C.ClientBroadcastSubscribe> = (
    _state,
    _msg,
) => {
    // TODO: implement broadcasts
    return null;
};

const handleAck: Handler<C.ClientAck> = (state, msg) => {
    if (state.uaidInternal) {
        g_state.onClientAck(state, msg.updates.map((u) => u.version));
    }

    return null;
};

const handleNack: Handler<C.ClientNack> = (state, msg) => {
    if (state.uaidInternal) {
        g_state.onClientNack(state, msg.version);
    }

    return null;
};

const handlePingMessage: Handler<C.ClientPing> = () => {
    return {};
};

export const handleMessage: Handler<C.ClientMessage> = (state, msg) => {
    switch (msg.messageType) {
        case 'hello':
            return handleHello(state, msg);
        case 'register':
            return handleRegister(state, msg);
        case 'unregister':
            return handleUnregister(state, msg);
        case 'broadcastSubscribe':
            return handleBroadcastSubscribe(state, msg);
        case 'ack':
            return handleAck(state, msg);
        case 'nack':
            return handleNack(state, msg);
        case 'ping':
        case undefined:
            return handlePingMessage(state, msg);
    }
};
