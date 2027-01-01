import { v4 as uuidv4 } from 'uuid';
import type { ConnUUID, v0_shared_device } from 'rebuttal-protocol/iface/v0/shared.iface';
import type {
    PeerUUID,
    RoomUUID,
    UserUUID,
    v1_shared_context_menu_collection,
    v1_shared_device_metadata,
    v1_shared_groups_list,
    v1_shared_message_real,
    v1_shared_message_reference,
    v1_shared_room,
    v1_shared_server_config,
    v1_shared_upload,
    v1_shared_user,
} from 'rebuttal-protocol/iface/v1/shared.iface';
import type { any_stc_packet } from 'rebuttal-protocol/iface/all.iface';
import { checker } from 'rebuttal-protocol/checker';
import { TypedEmitter } from '../core/emitter';
import type { VideoPayload } from '../voice/types';
import { create_sender } from './sender';
import {
    ServerState,
    UserAvatarInfo,
    type ClientAction,
    type ClientCredentials,
    type ClientEngine,
    type ClientEngineDeps,
    type ClientEventMap,
    type RoomMessageState,
    type SocketTransport,
} from './types';

const DEFAULT_DEVICE_DESCRIPTOR: v0_shared_device = {
    os: 'Web',
    client: 'Rebuttal WebApp',
    type: 'desktop',
};

const EMPTY_CONTEXT_MENUS: v1_shared_context_menu_collection = {
    user: [],
    text_room: [],
    voice_room: [],
    private_text_room: [],
    private_voice_room: [],
    message: [],
};

export function create_client_engine(deps: ClientEngineDeps): ClientEngine {
    const emitter = new TypedEmitter<ClientEventMap>();
    const generate_id = deps.generate_id ?? uuidv4;

    let socket: SocketTransport | null = null;
    const send = create_sender(() => socket);

    let state: ServerState = ServerState.NO_CONNECTION;
    let credentials: ClientCredentials = { ...deps.credentials };
    let session_conn_uuid: ConnUUID = credentials.conn_uuid ?? generate_id();
    const device_descriptor: v0_shared_device = credentials.device ?? { ...DEFAULT_DEVICE_DESCRIPTOR };

    let server_name = '';
    let server_image = 'img/logo.svg';
    let server_motd = '';
    let server_config: v1_shared_server_config | null = null;
    let server_groups: v1_shared_groups_list = {};
    let user_permissions: string[] = [];
    let context_menus: v1_shared_context_menu_collection = { ...EMPTY_CONTEXT_MENUS };

    let user_uuid: UserUUID | null = null;
    let peer_id: PeerUUID | null = null;
    let two_factor_enabled = false;
    let pending_two_factor: { secret: string; otpauth_uri: string } | null = null;
    let pending_auth_action: 'login' | 'signup' | null = null;
    let pending_signup_friendly_name = '';

    let active_theme = deps.initial_theme ?? 'dark';
    const last_emitted_avatars = new Map<UserUUID, string>();

    let room_list: v1_shared_room[] = [];
    let user_list: v1_shared_user[] = [];
    let devices: v1_shared_device_metadata[] = [];
    let uploads: v1_shared_upload[] = [];


    let current_view: RoomUUID | null = null;
    let current_voice: RoomUUID | null = null;
    const rooms = new Map<RoomUUID, RoomMessageState>();

    const set_state = (next: ServerState, error?: string): void => {
        if (state === next && !error) {
            return;
        }
        state = next;
        emitter.emit('client:state_changed', { profile_id: deps.profile_id, state, error });
    };

    const get_or_create_room_messages = (room_id: RoomUUID): RoomMessageState => {
        let entry = rooms.get(room_id);
        if (!entry) {
            entry = {
                segments: new Map(),
                seen_by_user: new Map(),
            };
            rooms.set(room_id, entry);
        }
        return entry;
    };

    const get_room = (room_id: RoomUUID): v1_shared_room | null =>
        room_list.find((r) => r.id === room_id) ?? null;

    const get_user_by_id = (uid: UserUUID | null): v1_shared_user | null => {
        if (!uid) {
            return null;
        }
        return user_list.find((u) => u.id === uid) ?? null;
    };

    const get_user_by_peer_id = (pid: PeerUUID): v1_shared_user | null =>
        user_list.find((u) => u.peers.includes(pid)) ?? null;

    const emit_stage_for_room = (room: v1_shared_room): void => {
        if (room.type !== 'stage') {
            return;
        }
        const focused_set = new Set(room.focused);
        const audience = room.peers.filter((pid) => !focused_set.has(pid));
        emitter.emit('client:stage_updated', {
            profile_id: deps.profile_id,
            room_id: room.id,
            focused: [...room.focused],
            raised: [...room.raised],
            audience,
        });
    };

    const get_user_avatar = (uid: UserUUID | null): UserAvatarInfo => {
        const user = get_user_by_id(uid);
        if (user?.avatar) {
            return {
                src: resolve_asset_url(deps.hostname, Boolean(deps.is_electron), user.avatar),
                is_fallback: false,
            };
        }
        return {
            src: `img/${active_theme}/avatar.svg`,
            is_fallback: true,
        };
    };

    const sync_user_avatars = (): void => {
        const seen_ids = new Set<UserUUID>();
        for (const user of user_list) {
            seen_ids.add(user.id);
            const info = get_user_avatar(user.id);
            if (last_emitted_avatars.get(user.id) !== info.src) {
                last_emitted_avatars.set(user.id, info.src);
                emitter.emit('client:user_avatar_changed', {
                    profile_id: deps.profile_id,
                    user_id: user.id,
                    src: info.src,
                    is_fallback: info.is_fallback,
                });
            }
        }
        for (const id of [...last_emitted_avatars.keys()]) {
            if (!seen_ids.has(id)) {
                last_emitted_avatars.delete(id);
            }
        }
    };

    const handle_server_packet = async (raw: unknown): Promise<void> => {
        if (!checker.any_stc_packet.test(raw)) {
            emitter.emit('client:error', {
                profile_id: deps.profile_id,
                message: 'Received invalid server packet',
            });
            return;
        }
        const packet = raw as any_stc_packet;

        switch (packet.type) {
            case 'connect': {
                server_name = packet.name;
                server_image = packet.icon;
                server_motd = packet.message;
                set_state(ServerState.CONNECTED_NOT_AUTHED);
                emitter.emit('client:server_meta_changed', {
                    profile_id: deps.profile_id,
                    name: server_name,
                    image: server_image,
                    motd: server_motd,
                    config: server_config,
                });
                if (
                    credentials.autoconnect &&
                    credentials.username &&
                    credentials.password
                ) {
                    pending_auth_action = 'login';
                    send.login(
                        credentials.username,
                        credentials.password,
                        'v1',
                        session_conn_uuid,
                        device_descriptor,
                    );
                }
                return;
            }

            case 'login_challenge': {
                if (packet.reason === 'retry_new_conn_id') {
                    session_conn_uuid = generate_id();
                    if (
                        pending_auth_action === 'signup' &&
                        credentials.invite &&
                        credentials.username &&
                        credentials.password
                    ) {
                        send.signup(
                            credentials.invite,
                            pending_signup_friendly_name,
                            credentials.username,
                            credentials.password,
                            session_conn_uuid,
                            device_descriptor,
                        );
                    } else if (credentials.username && credentials.password) {
                        send.login(
                            credentials.username,
                            credentials.password,
                            'v1',
                            session_conn_uuid,
                            device_descriptor,
                        );
                    }
                } else if (packet.reason === 'two_factor_required') {
                    emitter.emit('client:auth_challenge', {
                        profile_id: deps.profile_id,
                        kind: 'two_factor',
                    });
                }
                return;
            }

            case 'login': {
                if (packet.success) {
                    pending_auth_action = null;
                    user_uuid = packet.user_id;
                    peer_id = packet.peer_id;
                    set_state(ServerState.CONNECTED);
                    emitter.emit('client:authenticated', {
                        profile_id: deps.profile_id,
                        user_id: packet.user_id,
                        peer_id: packet.peer_id,
                        session_conn_uuid,
                    });
                }
                return;
            }

            case 'disconnect': {
                const user = get_user_by_id(packet.user_id);
                if (user) {
                    for (const pid of user.peers) {
                        await deps.voice.dispatch({
                            type: 'VOICE_PEER_LEFT',
                            profile_id: deps.profile_id,
                            peer_id: pid,
                        });
                    }
                }
                return;
            }

            case 'refresh_now': {
                credentials = { ...credentials, autoconnect: false };
                emitter.emit('client:refresh_requested', { profile_id: deps.profile_id });
                return;
            }

            case 'update_users': {
                user_list = [...packet.user_list];
                emitter.emit('client:users_updated', {
                    profile_id: deps.profile_id,
                    users: [...user_list],
                });
                sync_user_avatars();
                return;
            }

            case 'update_rooms': {
                room_list = [...packet.room_list];
                emitter.emit('client:rooms_updated', {
                    profile_id: deps.profile_id,
                    rooms: [...room_list],
                });

                for (const room of room_list) {
                    if (room.type === 'stage') {
                        emit_stage_for_room(room);
                    }
                }

                if (current_voice) {
                    const vr = get_room(current_voice);
                    if (vr) {
                        await deps.voice.dispatch({
                            type: 'VOICE_ROOM_PEERS_UPDATED',
                            profile_id: deps.profile_id,
                            room_peers: [...vr.peers],
                            focused_peers: vr.type === 'stage' ? [...vr.focused] : [...vr.peers],
                        });
                    }
                }
                return;
            }

            case 'peer_device_state': {
                await deps.voice.dispatch({
                    type: 'VOICE_REMOTE_DEVICE_STATE',
                    profile_id: deps.profile_id,
                    peer_id: packet.peer_id,
                    state: {
                        webcam: packet.webcam,
                        audio: packet.audio,
                        livestream: packet.livestream,
                        talking: packet.talking,
                    },
                });
                return;
            }
            case 'voice_session_started': {
                const { room_id, routing } = packet;
                current_voice = room_id;
                emitter.emit('client:voice_room_changed', {
                    profile_id: deps.profile_id,
                    room_id,
                });
                const vr = get_room(room_id);
                if (peer_id) {
                    await deps.voice.dispatch({
                        type: 'VOICE_SESSION_STARTED',
                        profile_id: deps.profile_id,
                        room_id,
                        self_peer_id: peer_id,
                        routing,
                        is_stage: vr?.type === 'stage',
                        focused_peers: vr ? (vr.type === 'stage' ? [...vr.focused] : [...vr.peers]) : [],
                        room_peers: vr ? [...vr.peers] : [],
                    });
                }
                current_view = room_id;
                emitter.emit('client:view_changed', {
                    profile_id: deps.profile_id,
                    room: vr,
                    follow_bottom: true,
                });
                return;
            }
            case 'voice_session_ended': {
                current_voice = null;
                emitter.emit('client:voice_room_changed', {
                    profile_id: deps.profile_id,
                    room_id: null,
                });
                await deps.voice.dispatch({
                    type: 'VOICE_SESSION_ENDED',
                    profile_id: deps.profile_id,
                });
                return;
            }
            case 'join_room': {
                const { peer_id: joined_peer, room_id } = packet;
                if (current_voice === room_id && joined_peer !== peer_id) {
                    emitter.emit('client:peer_joined_voice', {
                        profile_id: deps.profile_id,
                        room_id,
                        peer_id: joined_peer,
                    });
                }
                return;
            }
            case 'leave_room': {
                const { peer_id: left_peer, room_id } = packet;
                if (current_voice === room_id && left_peer !== peer_id) {
                    await deps.voice.dispatch({
                        type: 'VOICE_PEER_LEFT',
                        profile_id: deps.profile_id,
                        peer_id: left_peer,
                    });
                    emitter.emit('client:peer_left_voice', {
                        profile_id: deps.profile_id,
                        room_id,
                        peer_id: left_peer,
                    });
                }
                return;
            }
            case 'peer_video': {
                if (packet.to !== peer_id || packet.payload == null) {
                    return;
                }
                await deps.voice.dispatch({
                    type: 'VOICE_SIGNAL_RECEIVED',
                    profile_id: deps.profile_id,
                    from: packet.from,
                    to: packet.to,
                    payload: packet.payload as VideoPayload,
                });
                return;
            }
            case 'update_text': {
                const state_entry = get_or_create_room_messages(packet.room_id);
                state_entry.segments.set(packet.segment, [...packet.messages]);
                emitter.emit('client:messages_updated', {
                    profile_id: deps.profile_id,
                    room_id: packet.room_id,
                    segment_idx: packet.segment,
                });
                return;
            }
            case 'send_message': {
                const msg = packet.message;
                const state_entry = get_or_create_room_messages(msg.ref.room_id);
                let latest_seg = 0;
                for (const k of state_entry.segments.keys()) {
                    if (k > latest_seg) {
                        latest_seg = k;
                    }
                }
                const existing = state_entry.segments.get(latest_seg) ?? [];
                const idx = existing.findIndex((m) => m.ref.idx === msg.ref.idx);
                if (idx >= 0) {
                    const copy = [...existing];
                    copy[idx] = msg;
                    state_entry.segments.set(latest_seg, copy);
                } else {
                    state_entry.segments.set(latest_seg, [...existing, msg]);
                }
                emitter.emit('client:message_received', {
                    profile_id: deps.profile_id,
                    message: msg,
                });
                emitter.emit('client:messages_updated', {
                    profile_id: deps.profile_id,
                    room_id: msg.ref.room_id,
                    segment_idx: latest_seg,
                });
                return;
            }
            case 'update_perms': {
                user_permissions = [...packet.perms];
                emitter.emit('client:permissions_changed', {
                    profile_id: deps.profile_id,
                    permissions: [...user_permissions],
                    groups: { ...server_groups },
                    context_menus,
                });
                return;
            }

            case 'update_groups': {
                server_groups = { ...packet.groups };
                emitter.emit('client:permissions_changed', {
                    profile_id: deps.profile_id,
                    permissions: [...user_permissions],
                    groups: { ...server_groups },
                    context_menus,
                });
                return;
            }

            case 'welcome': {
                context_menus = packet.context_menus;
                emitter.emit('client:permissions_changed', {
                    profile_id: deps.profile_id,
                    permissions: [...user_permissions],
                    groups: { ...server_groups },
                    context_menus,
                });
                return;
            }

            case 'invite': {
                emitter.emit('client:invite_code', {
                    profile_id: deps.profile_id,
                    invite_code: packet.invite_code,
                });
                return;
            }

            case 'server_mute': {
                emitter.emit('client:server_mute_changed', {
                    profile_id: deps.profile_id,
                    user_id: packet.user_id,
                    muted: Boolean(packet.message),
                });
                return;
            }

            case 'present_custom_window': {
                emitter.emit('client:custom_window', {
                    profile_id: deps.profile_id,
                    window: packet.window,
                });
                return;
            }

            case 'close_custom_window': {
                emitter.emit('client:close_custom_window', {
                    profile_id: deps.profile_id,
                    window_id: packet.window_id,
                });
                return;
            }

            case 'two_factor_setup_challenge': {
                pending_two_factor = {
                    secret: packet.secret,
                    otpauth_uri: packet.otpauth_uri,
                };
                emitter.emit('client:auth_challenge', {
                    profile_id: deps.profile_id,
                    kind: 'two_factor_setup',
                    secret: packet.secret,
                    otpauth_uri: packet.otpauth_uri,
                });
                return;
            }

            case 'two_factor_status': {
                two_factor_enabled = packet.enabled;
                if (two_factor_enabled) {
                    pending_two_factor = null;
                }
                emitter.emit('client:two_factor_status_changed', {
                    profile_id: deps.profile_id,
                    enabled: two_factor_enabled,
                });
                return;
            }


            case 'update_devices': {
                devices = [...packet.devices];
                emitter.emit('client:devices_updated', {
                    profile_id: deps.profile_id,
                    devices: [...devices],
                });
                return;
            }

            case 'update_uploads': {
                uploads = [...packet.uploads];
                emitter.emit('client:uploads_updated', {
                    profile_id: deps.profile_id,
                    uploads: [...uploads],
                });
                return;
            }

            case 'update_server': {
                server_name = packet.name;
                server_image = packet.img;
                server_motd = packet.message;
                emitter.emit('client:server_meta_changed', {
                    profile_id: deps.profile_id,
                    name: server_name,
                    image: server_image,
                    motd: server_motd,
                    config: server_config,
                });
                return;
            }

            case 'server_config': {
                server_config = packet.config;
                emitter.emit('client:server_meta_changed', {
                    profile_id: deps.profile_id,
                    name: server_name,
                    image: server_image,
                    motd: server_motd,
                    config: server_config,
                });
                return;
            }

            case 'message_react': {
                const room_state = rooms.get(packet.ref.room_id);
                if (room_state) {
                    for (const [seg_idx, list] of room_state.segments.entries()) {
                        const found = list.find((m) => m.ref.idx === packet.ref.idx);
                        if (found) {
                            found.reacts = { ...packet.value };
                            emitter.emit('client:messages_updated', {
                                profile_id: deps.profile_id,
                                room_id: packet.ref.room_id,
                                segment_idx: seg_idx,
                            });
                            break;
                        }
                    }
                }
                emitter.emit('client:message_react_updated', {
                    profile_id: deps.profile_id,
                    ref: packet.ref,
                    reacts: { ...packet.value },
                });
                return;
            }

            case 'update_seen': {
                const room_state = get_or_create_room_messages(packet.ref.room_id);
                const prev = room_state.seen_by_user.get(packet.user_id) ?? -1;
                if (packet.ref.idx > prev) {
                    room_state.seen_by_user.set(packet.user_id, packet.ref.idx);
                }
                emitter.emit('client:seen_updated', {
                    profile_id: deps.profile_id,
                    user_id: packet.user_id,
                    ref: packet.ref,
                });
                return;
            }

            case 'message_receipt': {
                emitter.emit('client:message_receipt', {
                    profile_id: deps.profile_id,
                    req_id: packet.req_id,
                    ref: packet.ref,
                });
                return;
            }

            case 'private_room_receipt': {
                emitter.emit('client:private_room_receipt', {
                    profile_id: deps.profile_id,
                    req_id: packet.req_id,
                    room_id: packet.room_id,
                });
                return;
            }

            case 'private_room_overview': {
                emitter.emit('client:private_room_overview', {
                    profile_id: deps.profile_id,
                    rooms: [...packet.rooms],
                });
                return;
            }

            case 'warning': {
                emitter.emit('client:warning', {
                    profile_id: deps.profile_id,
                    reason: packet.reason,
                    req_id: packet.req_id,
                });
                return;
            }
        }
    };

    const connect_socket = (): void => {
        if (socket) {
            socket.onopen = null;
            socket.onmessage = null;
            socket.onclose = null;
            socket.onerror = null;
            socket.close();
            socket = null;
        }

        const ws = deps.create_socket(deps.hostname.href);
        socket = ws;

        ws.onmessage = (raw_data: string) => {
            try {
                const parsed: unknown = JSON.parse(raw_data);
                void handle_server_packet(parsed);
            } catch {
                emitter.emit('client:error', {
                    profile_id: deps.profile_id,
                    message: 'Malformed JSON frame from server',
                });
            }
        };

        ws.onclose = () => {
            socket = null;
            if (current_voice) {
                current_voice = null;
                emitter.emit('client:voice_room_changed', {
                    profile_id: deps.profile_id,
                    room_id: null,
                });
                void deps.voice.dispatch({
                    type: 'VOICE_SESSION_ENDED',
                    profile_id: deps.profile_id,
                });
            }
            user_uuid = null;
            peer_id = null;
            set_state(ServerState.DISCONNECTED);
        };

        ws.onerror = () => {
            set_state(ServerState.ERROR, 'WebSocket transport error');
        };
    };

    const dispatch = async (action: ClientAction): Promise<void> => {
        switch (action.type) {
            case 'CLIENT_CONNECT': {
                if (action.credentials) {
                    credentials = { ...credentials, ...action.credentials };
                    if (action.credentials.conn_uuid) {
                        session_conn_uuid = action.credentials.conn_uuid;
                    }
                }
                connect_socket();
                return;
            }

            case 'CLIENT_DISCONNECT': {
                if (current_voice) {
                    send.leave_room();
                    current_voice = null;
                    await deps.voice.dispatch({
                        type: 'VOICE_SESSION_ENDED',
                        profile_id: deps.profile_id,
                    });
                }
                if (socket) {
                    const ws = socket;
                    socket = null;
                    ws.close();
                }
                set_state(ServerState.DISCONNECTED);
                return;
            }

            case 'CLIENT_LOGIN': {
                credentials = {
                    ...credentials,
                    username: action.username,
                    password: action.password,
                };
                pending_auth_action = 'login';
                send.login(
                    action.username,
                    action.password,
                    'v1',
                    session_conn_uuid,
                    device_descriptor,
                );
                return;
            }
            case 'CLIENT_SIGNUP': {
                credentials = {
                    ...credentials,
                    invite: action.invite,
                    username: action.username,
                    password: action.password,
                };
                pending_signup_friendly_name = action.friendly_name;
                pending_auth_action = 'signup';
                send.signup(
                    action.invite,
                    action.friendly_name,
                    action.username,
                    action.password,
                    session_conn_uuid,
                    device_descriptor,
                );
                return;
            }
            case 'CLIENT_LOGIN_2FA': {
                send.login_two_factor(action.code);
                return;
            }
            case 'CLIENT_SERVER_PACKET': {
                await handle_server_packet(action.packet);
                return;
            }
            case 'CLIENT_SELECT_ROOM': {
                current_view = action.room_id;
                const room = get_room(action.room_id);
                const msg_state = get_or_create_room_messages(action.room_id);
                if (msg_state.segments.size === 0) {
                    send.get_messages(action.room_id);
                }
                emitter.emit('client:view_changed', {
                    profile_id: deps.profile_id,
                    room,
                    follow_bottom: action.follow_bottom ?? true,
                });
                if (room && room.type === 'stage') {
                    emit_stage_for_room(room);
                }
                return;
            }
            case 'CLIENT_JOIN_VOICE': {
                send.join_room(action.room_id);
                return;
            }
            case 'CLIENT_LEAVE_VOICE': {
                if (current_voice) {
                    send.leave_room();
                }
                return;
            }
            case 'CLIENT_STAGE_RAISE': {
                send.stage_raise(action.raised);
                return;
            }
            case 'CLIENT_STAGE_SET_SPEAKER': {
                send.stage_speaker(action.peer_id, action.focused);
                return;
            }
            case 'CLIENT_SEND_MESSAGE': {
                send.message(action.room_id, action.message, action.req_id);
                return;
            }
            case 'CLIENT_LOAD_OLDER_MESSAGES': {
                const msg_state = rooms.get(action.room_id);
                if (!msg_state || msg_state.segments.size === 0) {
                    send.get_messages(action.room_id);
                    return;
                }
                let earliest = Infinity;
                for (const seg of msg_state.segments.keys()) {
                    if (seg < earliest) {
                        earliest = seg;
                    }
                }
                if (Number.isFinite(earliest) && earliest > 0) {
                    send.get_messages(action.room_id, earliest - 1);
                }
                return;
            }
            case 'CLIENT_MARK_SEEN': {
                const msg_state = get_or_create_room_messages(action.ref.room_id);
                if (msg_state.last_sent_seen !== undefined && action.ref.idx <= msg_state.last_sent_seen) {
                    return;
                }
                msg_state.last_sent_seen = action.ref.idx;
                send.seen(action.ref);
                return;
            }
            case 'CLIENT_SET_THEME': {
                if (active_theme !== action.theme) {
                    active_theme = action.theme;
                    sync_user_avatars();
                }
                return;
            }
            case 'CLIENT_UPLOAD_FILES': {
                const user_id = user_uuid;
                if (user_id === null || !credentials.password) {
                    console.warn('Cannot upload without login credentials');
                    emitter.emit('client:upload_batch_complete', {
                        profile_id: deps.profile_id,
                        batch_id: action.batch_id,
                        uploaded: [],
                        failed: action.files,
                    });
                    return;
                }
                const encoded_pass = btoa(
                    Array.from(new TextEncoder().encode(credentials.password ?? ''), (b) =>
                        String.fromCharCode(b),
                    ).join(''),
                );

                let upload_url = '/upload';
                if (deps.is_electron) {
                    const base = new URL(deps.hostname.href);
                    base.protocol = 'https:';
                    base.pathname = '/upload';
                    base.search = '';
                    upload_url = base.toString();
                }

                const results = await Promise.allSettled(
                    action.files.map(async (file) => {
                        const form = new FormData();
                        form.append('file', file, file.name);
                        const res = await fetch(upload_url, {
                            method: 'POST',
                            headers: {
                                'X-User-Id': user_id,
                                'X-Conn-Id': session_conn_uuid,
                                'X-Password': encoded_pass,
                            },
                            body: form,
                        });
                        if (!res.ok) {
                            const detail = await res.text().catch(() => '');
                            throw new Error(`Upload failed (${res.status}): ${detail}`);
                        }
                        return (await res.json()) as v1_shared_upload;
                    }),
                );

                const uploaded: v1_shared_upload[] = [];
                const failed: File[] = [];
                results.forEach((res, idx) => {
                    if (res.status === 'fulfilled') {
                        uploaded.push(res.value);
                    } else {
                        failed.push(action.files[idx]);
                    }
                });

                emitter.emit('client:upload_batch_complete', {
                    profile_id: deps.profile_id,
                    batch_id: action.batch_id,
                    uploaded,
                    failed,
                });
                return;
            }
        }
    };
    return {
        profile_id: deps.profile_id,
        hostname: deps.hostname,
        voice: deps.voice,
        send,
        on: emitter.on.bind(emitter),
        off: emitter.off.bind(emitter),
        dispatch,
        get_state: () => state,
        get_self_user_id: () => user_uuid,
        get_self_peer_id: () => peer_id,
        get_self_user_name: () => get_user_by_id(user_uuid)?.name ?? '',
        get_login_email: () => credentials.username ?? '',
        get_session_conn_uuid: () => session_conn_uuid,
        rotate_session_conn_uuid: () => {
            session_conn_uuid = generate_id();
            return session_conn_uuid;
        },
        get_device_descriptor: () => ({ ...device_descriptor }),
        get_server_name: () => server_name,
        get_server_image: () => server_image,
        get_server_motd: () => server_motd,
        get_server_config: () => server_config,
        get_server_groups: () => ({ ...server_groups }),
        get_context_menus: () => ({ ...context_menus }),
        get_two_factor_enabled: () => two_factor_enabled,
        get_pending_two_factor: () => (pending_two_factor ? { ...pending_two_factor } : null),
        get_devices: () => [...devices],
        get_uploads: () => [...uploads],
        get_user_permissions: () => [...user_permissions],
        has_permission: (perm: string) =>
            user_permissions.includes('*') || user_permissions.includes(perm),
        get_rooms: () => [...room_list],
        get_room,
        get_users: () => [...user_list],
        get_user_by_id,
        get_user_by_peer_id,
        get_users_by_partial_name: (bit: string) => {
            const needle = bit.toLowerCase();
            return user_list.filter((u) => !u.hidden && u.name.toLowerCase().includes(needle));
        },
        get_user_avatar,
        get_current_view: () => (current_view ? get_room(current_view) : null),
        get_current_voice_room: () => (current_voice ? get_room(current_voice) : null),
        get_room_messages: (room_id: RoomUUID) => rooms.get(room_id),
        find_cached_message: (ref: v1_shared_message_reference): v1_shared_message_real | null => {
            const room_state = rooms.get(ref.room_id);
            if (!room_state) {
                return null;
            }
            for (const list of room_state.segments.values()) {
                const found = list.find((m) => m.ref.idx === ref.idx);
                if (found) {
                    return found;
                }
            }
            return null;
        },
        user_is_me: (uid: UserUUID | null) => uid !== null && uid === user_uuid,
        peer_is_me: (pid: PeerUUID | null) => pid !== null && pid === peer_id,
        dispose: () => {
            if (socket) {
                socket.onopen = null;
                socket.onmessage = null;
                socket.onclose = null;
                socket.onerror = null;
                socket.close();
                socket = null;
            }
            emitter.clear();
        },
    };
}

export function resolve_asset_url(hostname: URL, is_electron: boolean, asset_path: string): string {
    if (!asset_path) return '';
    if (/^(https?:|data:|blob:)/i.test(asset_path)) return asset_path;
    const normalized = asset_path.startsWith('/') ? asset_path : `/${asset_path}`;
    if (is_electron && hostname) {
        return `https://${hostname.host}${normalized}`;
    }
    return normalized;
}