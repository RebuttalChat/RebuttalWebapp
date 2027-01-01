import type { ConnUUID, v0_shared_device } from 'rebuttal-protocol/iface/v0/shared.iface';
import type { ProfileUUID } from '../app/types';
import type {
    PeerUUID,
    RoomUUID,
    UserUUID,
    v1_shared_context_menu_collection,
    v1_shared_context_type,
    v1_shared_device_metadata,
    v1_shared_group_change,
    v1_shared_groups_list,
    v1_shared_message_ephemeral,
    v1_shared_message_real,
    v1_shared_message_reference,
    v1_shared_message_update,
    v1_shared_reacts,
    v1_shared_room,
    v1_shared_room_type,
    v1_shared_server_config,
    v1_shared_upload,
    v1_shared_user,
} from 'rebuttal-protocol/iface/v1/shared.iface';
import type { any_cts_packet, any_stc_packet } from 'rebuttal-protocol/iface/all.iface';
import type { EventSource } from '../core/emitter';
import type { RemoteDeviceState, VideoPayload, VoiceEngine } from '../voice/types';

export enum ServerState {
    NO_CONNECTION,
    CONNECTED_NOT_AUTHED,
    CONNECTED,
    DISCONNECTED,
    ERROR,
}

export interface ClientCredentials {
    invite?: string;
    username?: string;
    password?: string;
    autoconnect: boolean;
    conn_uuid?: ConnUUID;
    device?: v0_shared_device;
    remember_password?: boolean;
}

export interface ContextMenu {
    label: string;
    permission_required: string;
    option: string;
}

export interface RoomMessageState {
    segments: Map<number, v1_shared_message_real[]>;
    seen_by_user: Map<UserUUID, number>;
    last_sent_seen?: number;
}

export interface SocketTransport {
    readonly readyState: number;
    send(data: string): void;
    close(code?: number, reason?: string): void;
    onopen: (() => void) | null;
    onmessage: ((data: string) => void) | null;
    onclose: ((code: number, reason: string) => void) | null;
    onerror: ((err: unknown) => void) | null;
}

export type SocketFactory = (url: string) => SocketTransport;

export interface Sender {
    packet(json: any_cts_packet): void;
    login(
        username: string,
        password: string,
        protocol_to: string,
        conn_uuid: ConnUUID,
        device: v0_shared_device,
    ): void;
    login_two_factor(code: string): void;
    peer_video(payload: VideoPayload, to: PeerUUID): void;
    peer_device_state(state: Partial<RemoteDeviceState>): void;
    update_message(message: v1_shared_message_update): void;
    context_option(context: v1_shared_context_type, option: string, value: string): void;
    message(roomid: RoomUUID, message: v1_shared_message_ephemeral, req_id?: string): string;
    get_messages(roomid: RoomUUID, segment?: number): void;
    create_room(roomname: string, roomtype: v1_shared_room_type, position: number): void;
    join_room(roomid: RoomUUID): void;
    leave_room(): void;
    stage_raise(value: boolean): void;
    stage_speaker(peer_id: PeerUUID, value: boolean): void;
    invite(groupName: string): void;
    signup(
        invite: string,
        friendly_name: string,
        username: string,
        password: string,
        conn_uuid: ConnUUID,
        device: v0_shared_device,
    ): void;
    remove_message(roomid: RoomUUID, messageid: number): void;
    window_input(
        windowid: string,
        inputid: string,
        value: string,
        allinputs: Record<string, string>,
    ): void;
    update_room(roomid: RoomUUID, roomName: string, position: number): void;
    remove_room(roomid: RoomUUID): void;
    update_user(userid: UserUUID, userName: string): void;
    remove_user(touserid: UserUUID, withvengence: boolean): void;
    set_user_group(userid: UserUUID, groupName: string): void;
    server_mute(userid: UserUUID, suppress: boolean): void;
    create_group(groupName: string): void;
    update_group(groupName: string, changes: v1_shared_group_change[]): void;
    remove_group(groupName: string): void;
    change_password(old_password: string, new_password: string, code?: string): void;
    revoke_device(conn_id: ConnUUID): void;
    begin_two_factor_setup(): void;
    confirm_two_factor_setup(code: string): void;
    disable_two_factor(password: string, code: string): void;
    list_uploads(user_id?: UserUUID): void;
    delete_upload(path: string, user_id?: UserUUID): void;
    set_avatar(path: string | null): void;
    set_server_image(path: string | null): void;
    set_server_name(name: string): void;
    set_server_motd(message: string): void;
    set_gravatar_fallback(gravatar_fallback: string): void;
    set_infinite_signup(group_name: string | null): void;
    set_external_address(external_domain: string | null, external_port: number | null): void;
    set_plugin_enabled(plugin_name: string, enabled: boolean): void;
    set_storage(storage: string): void;
    delete_account(password: string, code?: string): void;
    seen(ref: v1_shared_message_reference): void;
    message_react(ref: v1_shared_message_reference, reaction: string): void;
    public_seen(value: boolean): void;
    create_private_room(
        room_type: v1_shared_room_type,
        members: UserUUID[],
        room_name?: string,
        req_id?: string,
    ): string;
    invite_private_room(room_id: RoomUUID, user_ids: UserUUID[]): void;
    leave_private_room(room_id: RoomUUID, user_id: UserUUID): void;
}

export type ClientAction =
    | { type: 'CLIENT_CONNECT'; credentials?: ClientCredentials }
    | { type: 'CLIENT_DISCONNECT' }
    | { type: 'CLIENT_LOGIN'; username: string; password: string }
    | { type: 'CLIENT_SIGNUP'; invite: string; friendly_name: string; username: string; password: string }
    | { type: 'CLIENT_LOGIN_2FA'; code: string }
    | { type: 'CLIENT_SERVER_PACKET'; packet: any_stc_packet }
    | { type: 'CLIENT_SELECT_ROOM'; room_id: RoomUUID; follow_bottom?: boolean }
    | { type: 'CLIENT_JOIN_VOICE'; room_id: RoomUUID }
    | { type: 'CLIENT_LEAVE_VOICE' }
    | { type: 'CLIENT_STAGE_RAISE'; raised: boolean }
    | { type: 'CLIENT_STAGE_SET_SPEAKER'; peer_id: PeerUUID; focused: boolean }
    | {
        type: 'CLIENT_SEND_MESSAGE';
        room_id: RoomUUID;
        message: v1_shared_message_ephemeral;
        req_id?: string;
    }
    | { type: 'CLIENT_LOAD_OLDER_MESSAGES'; room_id: RoomUUID }
    | { type: 'CLIENT_MARK_SEEN'; ref: v1_shared_message_reference }
    | { type: 'CLIENT_UPLOAD_FILES'; files: File[]; batch_id: string }
    | { type: 'CLIENT_SET_THEME'; theme: string };

export type ClientEventMap = {
    'client:state_changed': { profile_id: ProfileUUID; state: ServerState; error?: string };
    'client:auth_challenge': {
        profile_id: ProfileUUID;
        kind: 'login' | 'two_factor' | 'two_factor_setup';
        secret?: string;
        otpauth_uri?: string;
    };
    'client:server_meta_changed': {
        profile_id: ProfileUUID;
        name: string;
        image: string;
        motd: string;
        config: v1_shared_server_config | null;
    };
    'client:permissions_changed': {
        profile_id: ProfileUUID;
        permissions: string[];
        groups: v1_shared_groups_list;
        context_menus: v1_shared_context_menu_collection;
    };
    'client:rooms_updated': { profile_id: ProfileUUID; rooms: v1_shared_room[] };
    'client:users_updated': { profile_id: ProfileUUID; users: v1_shared_user[] };
    'client:view_changed': {
        profile_id: ProfileUUID;
        room: v1_shared_room | null;
        follow_bottom: boolean;
    };
    'client:voice_room_changed': { profile_id: ProfileUUID; room_id: RoomUUID | null };
    'client:stage_updated': {
        profile_id: ProfileUUID;
        room_id: RoomUUID;
        focused: PeerUUID[];
        raised: PeerUUID[];
        audience: PeerUUID[];
    };
    'client:messages_updated': { profile_id: ProfileUUID; room_id: RoomUUID; segment_idx: number };
    'client:message_receipt': {
        profile_id: ProfileUUID;
        req_id: string;
        ref?: v1_shared_message_reference;
    };
    'client:message_react_updated': {
        profile_id: ProfileUUID;
        ref: v1_shared_message_reference;
        reacts: v1_shared_reacts;
    };
    'client:seen_updated': {
        profile_id: ProfileUUID;
        user_id: UserUUID;
        ref: v1_shared_message_reference;
    };
    'client:invite_code': { profile_id: ProfileUUID; invite_code: string };
    'client:devices_updated': { profile_id: ProfileUUID; devices: v1_shared_device_metadata[] };
    'client:uploads_updated': { profile_id: ProfileUUID; uploads: v1_shared_upload[] };
    'client:custom_window': { profile_id: ProfileUUID; window: unknown };
    'client:close_custom_window': { profile_id: ProfileUUID; window_id: string };
    'client:error': { profile_id: ProfileUUID; message: string };
    'client:authenticated': {
        profile_id: ProfileUUID;
        user_id: UserUUID;
        peer_id: PeerUUID;
        session_conn_uuid: ConnUUID;
    };
    'client:refresh_requested': { profile_id: ProfileUUID };
    'client:peer_joined_voice': {
        profile_id: ProfileUUID;
        room_id: RoomUUID;
        peer_id: PeerUUID;
    };
    'client:peer_left_voice': {
        profile_id: ProfileUUID;
        room_id: RoomUUID;
        peer_id: PeerUUID;
    };
    'client:message_received': {
        profile_id: ProfileUUID;
        message: v1_shared_message_real;
    };
    'client:server_mute_changed': {
        profile_id: ProfileUUID;
        user_id: UserUUID;
        muted: boolean;
    };
    'client:two_factor_status_changed': {
        profile_id: ProfileUUID;
        enabled: boolean;
    };
    'client:private_room_receipt': {
        profile_id: ProfileUUID;
        req_id: string;
        room_id?: RoomUUID;
    };
    'client:private_room_overview': {
        profile_id: ProfileUUID;
        rooms: v1_shared_room[];
    };
    'client:warning': {
        profile_id: ProfileUUID;
        reason: string;
        req_id?: string;
    };
    'client:upload_batch_complete': {
        profile_id: ProfileUUID;
        batch_id: string;
        uploaded: v1_shared_upload[];
        failed: File[];
    };
    'client:user_avatar_changed': {
        profile_id: ProfileUUID;
        user_id: UserUUID;
        src: string;
        is_fallback: boolean;
    };

};

export interface UserAvatarInfo {
    src: string;
    is_fallback: boolean;
}

export interface ClientEngine extends EventSource<ClientEventMap> {
    readonly profile_id: ProfileUUID;
    readonly hostname: URL;
    readonly voice: VoiceEngine;
    readonly send: Sender;

    dispatch(action: ClientAction): Promise<void>;

    get_state(): ServerState;
    get_self_user_id(): UserUUID | null;
    get_self_peer_id(): PeerUUID | null;
    get_self_user_name(): string;
    get_login_email(): string;
    get_session_conn_uuid(): ConnUUID;
    rotate_session_conn_uuid(): ConnUUID;
    get_device_descriptor(): v0_shared_device;

    get_server_name(): string;
    get_server_image(): string;
    get_server_motd(): string;
    get_server_config(): v1_shared_server_config | null;
    get_server_groups(): v1_shared_groups_list;
    get_context_menus(): v1_shared_context_menu_collection;
    get_two_factor_enabled(): boolean;
    get_pending_two_factor(): { secret: string; otpauth_uri: string } | null;
    get_devices(): v1_shared_device_metadata[];
    get_uploads(): v1_shared_upload[];
    get_user_permissions(): string[];
    has_permission(perm: string): boolean;

    get_rooms(): v1_shared_room[];
    get_room(room_id: RoomUUID): v1_shared_room | null;
    get_users(): v1_shared_user[];
    get_user_by_id(user_id: UserUUID | null): v1_shared_user | null;
    get_user_by_peer_id(peer_id: PeerUUID): v1_shared_user | null;
    get_users_by_partial_name(bit: string): v1_shared_user[];
    get_user_avatar(user_id: UserUUID | null): UserAvatarInfo;

    get_current_view(): v1_shared_room | null;
    get_current_voice_room(): v1_shared_room | null;
    get_room_messages(room_id: RoomUUID): RoomMessageState | undefined;
    find_cached_message(ref: v1_shared_message_reference): v1_shared_message_real | null;

    user_is_me(user_id: UserUUID | null): boolean;
    peer_is_me(peer_id: PeerUUID | null): boolean;
    dispose(): void;
}

export interface ClientEngineDeps {
    profile_id: ProfileUUID;
    hostname: URL;
    credentials: ClientCredentials;
    voice: VoiceEngine;
    create_socket: SocketFactory;
    is_electron?: boolean;
    initial_theme?: string;
    generate_id?: () => string;
}
