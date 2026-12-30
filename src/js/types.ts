import { BodyPix } from '@tensorflow-models/body-pix';
import { parser } from './parser';
import {
    type ConnUUID,
    type v0_shared_device,
} from 'rebuttal-protocol/iface/v0/shared.iface';
import {
    type RoomUUID,
    type UserUUID,
    type v1_shared_room,
    type v1_shared_user,
    type v1_shared_context_type,
    type v1_shared_message_ephemeral,
    type v1_shared_message_real,
    type v1_shared_message_update,
    type v1_shared_message_reference,
    type v1_shared_reacts,
    type v1_shared_context_menu_collection,
    type v1_shared_groups_list,
    type v1_shared_group_change,
    type v1_shared_device_metadata,
    type v1_shared_upload,
    type v1_shared_server_config,
    PeerUUID,
    v1_shared_room_type,
} from 'rebuttal-protocol/iface/v1/shared.iface';
import { any_cts_packet } from 'rebuttal-protocol/iface/all.iface';
import { type WindowManager } from './windows';
import { VoiceRecording } from './voice_recorder';
import { OverlayPosition } from './overlay-types';

export type MediaContentRole = "main" | "slides";

export interface RemoteDeviceState {
    webcam: boolean;
    audio: boolean;
    livestream: string | null;
    talking: boolean;
}

export type VideoPayload =
    | RTCIceCandidateInit
    | RTCSessionDescriptionInit
    | { renegotiate: MediaContentRole }
    | "stream_on"
    | "stream_off";

export enum ServerState {
    NO_CONNECTION,
    CONNECTED_NOT_AUTHED,
    CONNECTED,
    DISCONNECTED,
    ERROR,
}

export interface AudioList {
    [key: string]: HTMLAudioElement,
}

export interface Theme {
    id: string,
    name: string,
    description: string,
}

export type WatchList = Map<UserUUID, boolean>;

export interface ContextMenu {
    label: string, // TODO i18n
    permission_required: string,
    option: string,
}


export enum FullscreenType {
    WEBCAM, IMAGE, LIVESTREAM,
}

export interface FullscreenMetadata {
    userid?: UserUUID,
    type: FullscreenType,
    closed_callback?: () => void,
}

export interface AppSettings {
    get_detect_talking(): boolean,
    get_detect_talking_level(): number,
    get_theme(): string,
    get_sound_theme(): string,
    get_font(): string | null,
    get_sfx_volume(): number,
    get_blur_user(): boolean,
    get_hide_duplicate_name(): boolean,
    get_webcam_flip(): boolean,
    get_camera_device(): string,
    get_audio_device(): string,
    get_audio_echo_cancel(): boolean,
    get_audio_noise_suppress(): boolean,


    set_detect_talking(talking: boolean),
    set_detect_talking_level(level: number),
    set_theme(theme: string),
    set_sound_theme(theme: string),
    set_font(font: string),
    set_sfx_volume(vol: number),
    set_blur_user(blur: boolean),
    set_hide_duplicate_name(hide: boolean),
    set_webcam_flip(flip: boolean),
    set_camera_device(dev: string),
    set_audio_device(dev: string),
    set_audio_echo_cancel(cancel: boolean),
    set_audio_noise_suppress(suppress: boolean),
    get_overlay_position: () => OverlayPosition,
    set_overlay_position: (pos: OverlayPosition) => void,
    get_overlay_theme: () => string,
    set_overlay_theme: (theme: string) => void,
    get_overlay_font: () => string,
    set_overlay_font: (font: string) => void,
    get_overlay_font_size: () => number,
    set_overlay_font_size: (size: number) => void,
    get_overlay_avatar_size: () => number,
    set_overlay_avatar_size: (size: number) => void,
    get_overlay_max_videos: () => number,
    set_overlay_max_videos: (max: number) => void,
    get_overlay_show_own_video: () => boolean,
    set_overlay_show_own_video: (show: boolean) => void,
};

export interface ContextMenuItem {
    text: string,
    class: string,
    slider?: number,
    callback: () => void,
}

export type exact_device = {
    exact: string
};
export type ProfileUUID = string;

export interface SavedProfile {
    profile_id: ProfileUUID;
    hostname: string;
    conn_uuid: ConnUUID;
    username: string;
    password?: string;
    remember_password: boolean;
    autoconnect: boolean;
    server_name?: string;
    server_image?: string;
}

export interface ClientCredentials {
    invite?: string,
    username?: string,
    password?: string,
    autoconnect: boolean,
    conn_uuid?: ConnUUID,
    device?: v0_shared_device,
    remember_password?: boolean,
}


// The app is the instance of a whole application. This is One window, with any number of Clients in tabs
export interface RebuttalApp {
    get_all_clients(): MapIterator<RebuttalClient>,
    get_client(id: ConnUUID): RebuttalClient | null,
    set_active_tab(id: ConnUUID | null): void,
    get_active_tab(): ConnUUID | null,
    add_tab(element: HTMLImageElement): void,
    remove_tab(id: ConnUUID): void,

    is_showing_server_settings(): boolean,
    is_showing_client_settings(): boolean,

    update_device_state(): void,
    sync_overlay(): void,

    hang_up(),
    has_mic(): boolean,
    has_webcam(): boolean,
    has_live_stream(): boolean,
    has_live_stream_audio(): boolean,

    toggle_allow_mic(),
    toggle_allow_webcam(),
    toggle_allow_livestream(),
    toggle_allow_livestream_audio(),

    ensure_device_permission(),
    ensure_livestream_permission(),
    close_webcam_device(),
    close_livestream(),
    stop_all_devices(),
    create_audio_constraints(): MediaTrackConstraints,
    create_video_constraints(): MediaTrackConstraints,
    create_constraints(): MediaStreamConstraints,

    set_theme(theme: string),
    set_sound_theme(theme: string),

    is_running_in_electron(): boolean,

    get_settings(): AppSettings,

    play_sound(soundName: string),

    get_local_webcam_stream(): MediaStream | null,
    get_local_filtered_stream(): MediaStream | null,
    get_local_live_stream(): MediaStream | null,

    update_themes(new_themes: Theme[]),

    // Changes to client GUI
    set_fullscreen_element(element: HTMLElement, metadata: FullscreenMetadata),
    get_fullscreen_metadata(): FullscreenMetadata | null,
    close_fullscreen(),
    get_parser(): typeof parser,

    show_context_menu(list: ContextMenuItem[], e: Event),
    close_context_menu(),
    show_custom(custom_popup: HTMLElement),
    hide_custom(),
    reconstitute(template: string, values: ReconstituteValues): HTMLElement,
    get_or_reconstitute(id: string, template: string, values: ReconstituteValues): HTMLElement,
}

export interface ReconstituteValues {
    [key: string]: string,
}

export interface ClientHTML {
    login_form: HTMLFormElement,
    login_view: HTMLDivElement,
    login_image: HTMLImageElement,
    login_name: HTMLInputElement,
    login_password: HTMLInputElement,
    login_desc: HTMLParagraphElement,
    login_reply: HTMLParagraphElement,
    login_disconnected: HTMLImageElement,
    login_twofa: HTMLInputElement,
    login_twofa_label: HTMLLabelElement,
    login_go_signup: HTMLSpanElement,

    signup_view: HTMLDivElement,
    signup_form: HTMLFormElement,
    signup_image: HTMLImageElement,
    signup_desc: HTMLParagraphElement,
    signup_name: HTMLInputElement,
    signup_friendly_name: HTMLInputElement,
    signup_pass1: HTMLInputElement,
    signup_pass2: HTMLInputElement,
    signup_reply: HTMLParagraphElement,
    signup_disconnected: HTMLImageElement,
    signup_go_login: HTMLSpanElement,

    room_list: HTMLDivElement,
    user_list: HTMLDivElement,
    add_user_button: HTMLButtonElement,
    add_room_button: HTMLButtonElement,
    add_private_room_button: HTMLButtonElement,

    core_view: HTMLDivElement,
    mid_view: HTMLDivElement,
    stage_text_pane: HTMLDivElement,
    stage_audience_bar: HTMLDivElement,
    announcement_view: HTMLDivElement,
    text_view: HTMLDivElement,

    voice_view: HTMLDivElement,

    text_chat_scroller: HTMLDivElement,
    scroll_bottom_btn: HTMLButtonElement,
    text_input: HTMLInputElement,
    text_input_form: HTMLFormElement,
    text_send_btn: HTMLInputElement,
    pending_spinner: HTMLSpanElement,
    voice_record_btn: HTMLButtonElement,
    voice_record_bar: HTMLDivElement,
    voice_record_cancel: HTMLButtonElement,
    voice_record_timer: HTMLSpanElement,
    text_auto_complete: HTMLDivElement,
    load_more_text: HTMLDivElement,

    dnd_outer: HTMLDivElement,
    dnd: HTMLDivElement,
    dnd_cancel: HTMLDivElement,
    reply_queue: HTMLDivElement,

    invite_popup: HTMLFormElement,
    invite: HTMLDivElement,
    invite_user_groups: HTMLSelectElement,
    invite_user_reply: HTMLDivElement,
    invite_qr_code: HTMLCanvasElement,

    popup_container: HTMLDivElement,
    popup_close: HTMLImageElement,

    add_room_popup: HTMLFormElement,
    add_room_name: HTMLInputElement,
    add_room_type: HTMLSelectElement,
    add_room_position: HTMLInputElement,

    add_user_popup: HTMLFormElement,
    add_user_name: HTMLInputElement,
    add_user_group: HTMLSelectElement,
    add_user_email: HTMLInputElement,

    room_drawer: HTMLDivElement,
    user_drawer: HTMLDivElement,
    room_drawer_toggle: HTMLButtonElement,
    user_drawer_toggle: HTMLButtonElement,
    drawer_backdrop: HTMLDivElement,
}

export interface AppHTML {
    hang_up_img: HTMLImageElement,
    server_img: HTMLImageElement,
    fullscreen_div: HTMLDivElement,
    popup_custom_outer: HTMLDivElement,
    context_menu: HTMLDivElement,
    context_menu_outer: HTMLDivElement,
    toggle_webcam_img: HTMLImageElement,
    toggle_mic_img: HTMLImageElement,
    toggle_livestream_img: HTMLImageElement,
    disconnect_img: HTMLImageElement,
    settings_img: HTMLImageElement,
    server_settings_img: HTMLImageElement,
    server_list: HTMLDivElement,
    server_add_input: HTMLInputElement,
    server_add_form: HTMLFormElement,
    server_add_remember_password: HTMLInputElement,
    server_add_auto_connect: HTMLInputElement,
    add_server_tab: HTMLImageElement,
    all_client_content: HTMLDivElement,
}

// A client is logical object connecting to a server.
// The connection may not yet be made, may be in error state or closed, the logical object must remain
export interface RebuttalClient {
    get_state(): ServerState,
    get_app(): RebuttalApp,
    get_server_image(): string, // URL for the server img
    set_server_image(img_url: string): void,
    get_server_name(): string,
    set_server_name(name: string): void,
    get_server_motd(): string,
    set_server_motd(motd: string): void,
    get_server_url(): URL,
    get_user_uuid(): UserUUID | null,
    set_user_uuid(userid: UserUUID | null);
    get_user_name(): string, // The friendly name of the user on this server
    get_login(): string, // Get the email address used to log the user in
    get_user_permissions(): string[], // List of permissions the server has told us we have
    set_user_permissions(permissions: string[]),
    get_context_menu_permissions(): string[],
    set_server_groups(groups: v1_shared_groups_list),

    get_room(roomid: RoomUUID): v1_shared_room | null,
    get_room_list(): v1_shared_room[],
    set_room_list(roomlist: v1_shared_room[]),
    get_user_list(): v1_shared_user[],
    set_user_list(userlist: v1_shared_user[]),
    update_room_message_segment(roomid: RoomUUID, idx: number, messages: v1_shared_message_real[]),
    set_context_menus(new_menus: v1_shared_context_menu_collection): void,
    get_current_view(): v1_shared_room | null,
    get_current_view_uuid(): RoomUUID | null
    set_current_view(room: RoomUUID, follow_bottom?: boolean): void,
    get_current_voice_room(): v1_shared_room | null,
    set_current_voice_room(room: RoomUUID | null),
    get_server_groups(): v1_shared_groups_list,
    set_server_groups(groups: v1_shared_groups_list): void,
    on_invite_code(invite_code: string): void,
    get_window_manager(): WindowManager | null,

    get_connection_id(): ConnUUID,
    get_session_conn_uuid(): ConnUUID,
    rotate_session_conn_uuid(): ConnUUID,
    get_device_descriptor(): v0_shared_device,

    get_two_factor_enabled(): boolean,
    set_two_factor_enabled(enabled: boolean): void,
    on_two_factor_setup_challenge(secret: string, otpauth_uri: string): void,
    get_devices(): v1_shared_device_metadata[],
    set_devices(devices: v1_shared_device_metadata[]): void,
    get_uploads(): v1_shared_upload[],
    set_uploads(uploads: v1_shared_upload[]): void,
    get_server_config(): v1_shared_server_config | null,
    set_server_config(config: v1_shared_server_config): void,

    on_message_react(ref: v1_shared_message_reference, reacts: v1_shared_reacts): void,
    on_update_seen(user_id: UserUUID, ref: v1_shared_message_reference): void,
    on_message_receipt(req_id: string, ref?: v1_shared_message_reference): void,
    upload_file(file: File | Blob, file_name?: string): Promise<v1_shared_upload>,

    el: ClientHTML,

    hide_popups(): void,

    show_app(),
    show_login(),
    show_login_two_factor(),
    show_sign_up(),
    add_error(message: string),
    clear_errors(),

    get_peer_id(): PeerUUID | null,
    set_peer_id(peer_id: PeerUUID | null): void,
    get_user_by_uuid(uuid: UserUUID | null): v1_shared_user | null,
    get_user_by_peer_id(peer_id: PeerUUID): v1_shared_user | null,
    get_users_by_partial_name(bit: string): v1_shared_user[],
    load_more_text(),

    send: Sender,
    connect(): void,

    hang_up(),
    close_connections(),

    replace_all_peer_media(): Promise<void>,
    replace_peer_media(peer_id: PeerUUID, in_answer?: boolean): Promise<void>,

    show_custom_window(custom_window: unknown),
    close_custom_window(windowid: string): void,

    get_live_stream(peer_id: PeerUUID): MediaStream | null,
    get_webcam_stream(peer_id: PeerUUID): MediaStream | null,

    user_is_me(user: UserUUID | null): boolean,
    peer_is_me(peer_id: PeerUUID | null): boolean,
    is_in_voice_room(room: RoomUUID): boolean,

    update_device_state(): void,
    update_remote_device_state(peer_id: PeerUUID, state: RemoteDeviceState): void,

    start_call(peer_id: PeerUUID, force_offer?: boolean),
    create_peer_connection(peer_id: PeerUUID): void,
    get_peer_connection(peer_id: PeerUUID): RTCPeerConnection | undefined,

    // Methods to change the client UI
    cleanup_stream(peer_id: PeerUUID),
    set_watching(peer_id: PeerUUID, watching: boolean),
    set_watching_me(peer_id: PeerUUID, watching: boolean): Promise<void>,
    populate_room(),
    populate_room_video(peer_id: PeerUUID),
    populate_user_list(),
    populate_room_list(),
    update_perms(),
}

export interface VideoReqType {
    message: string,
}

export interface Sender {
    ws: WebSocket | null,
    packet: (json: any_cts_packet) => void,
    login: (username: string, password: string, protocol_to: string, conn_uuid: ConnUUID, device: v0_shared_device) => void,
    login_two_factor: (code: string) => void,
    peer_video: (payload: VideoPayload, to: PeerUUID) => void,
    peer_device_state: (state: { webcam?: boolean, audio?: boolean, livestream?: string | null, talking?: boolean }) => void,
    update_message: (message: v1_shared_message_update) => void,
    context_option: (context: v1_shared_context_type, option: string, value: string) => void,
    message: (roomid: RoomUUID, message: v1_shared_message_ephemeral, req_id?: string) => string,
    get_messages: (roomid: RoomUUID, segment?: number) => void,
    create_room: (roomname: string, roomtype: v1_shared_room_type, position: number) => void,
    join_room: (roomid: RoomUUID) => void,
    leave_room: () => void,
    stage_raise: (value: boolean) => void,
    stage_speaker: (peer_id: PeerUUID, value: boolean) => void,
    invite: (groupName: string) => void,
    signup: (invite: string, friendly_name: string, username: string, password: string, conn_uuid: ConnUUID, device: v0_shared_device) => void,
    remove_message: (roomid: RoomUUID, messageid: number) => void,
    window_input: (windowid: string, inputid: string, value: string, allinputs: { [key: string]: string }) => void,
    update_room: (roomid: RoomUUID, roomName: string, position: number) => void,
    remove_room: (roomid: RoomUUID) => void,
    update_user: (userid: UserUUID, userName: string) => void,
    remove_user: (touserid: UserUUID, withvengence: boolean) => void,
    set_user_group: (userid: UserUUID, groupName: string) => void,
    server_mute: (userid: UserUUID, suppress: boolean) => void,
    create_group: (groupName: string) => void,
    update_group: (groupName: string, changes: v1_shared_group_change[]) => void,
    remove_group: (groupName: string) => void,
    change_password: (old_password: string, new_password: string, code?: string) => void,
    revoke_device: (conn_id: ConnUUID) => void,
    begin_two_factor_setup: () => void,
    confirm_two_factor_setup: (code: string) => void,
    disable_two_factor: (password: string, code: string) => void,
    list_uploads: (user_id?: UserUUID) => void,
    delete_upload: (path: string, user_id?: UserUUID) => void,
    set_avatar: (path: string | null) => void,
    set_server_image: (path: string | null) => void,
    set_server_name: (name: string) => void,
    set_server_motd: (message: string) => void,
    set_gravatar_fallback: (gravatar_fallback: string) => void,
    set_infinite_signup: (group_name: string | null) => void,
    set_external_address: (external_domain: string | null, external_port: number | null) => void,
    set_plugin_enabled: (plugin_name: string, enabled: boolean) => void,
    set_storage: (storage: string) => void,
    delete_account: (password: string, code?: string) => void,
    seen: (ref: v1_shared_message_reference) => void,
    message_react: (ref: v1_shared_message_reference, reaction: string) => void,
    public_seen(value: boolean): void,
    create_private_room: (
        room_type: v1_shared_room_type,
        members: UserUUID[],
        room_name?: string,
        req_id?: string,
    ) => string,
    invite_private_room: (room_id: RoomUUID, user_ids: UserUUID[]) => void,
    leave_private_room: (room_id: RoomUUID, user_id: UserUUID) => void,
}

export interface PeerSession {
    pc?: RTCPeerConnection;
    pending_call: boolean;
    pending_candidates: RTCIceCandidateInit[];
    remote_video_roles: Map<string, MediaContentRole>;
    local_video_transceivers: { main?: RTCRtpTransceiver; slides?: RTCRtpTransceiver };
    device_state?: RemoteDeviceState;
    live_stream?: MediaStream;
    webcam_stream?: MediaStream;
    i_am_watching: boolean;
    watching_me: boolean;
}

export interface RoomState {
    segments: Map<number, v1_shared_message_real[]>;
    seen_by_user: Map<UserUUID, number>;
    last_sent_seen?: number;
}

// A Super-type with extra storage. Used similar to private members in other languages
export type RebuttalClientInternal = RebuttalClient & {
    app: RebuttalApp,
    ws: WebSocket | null,
    autoconnect: boolean,
    manual_disconnect?: boolean,
    remember_password: boolean,
    connection_id: ConnUUID;
    hostname: URL,
    username: string | undefined,
    password: string | undefined,
    invite: string | undefined,
    user_list: v1_shared_user[],
    room_list: v1_shared_room[],
    rooms: Map<RoomUUID, RoomState>,
    last_user_activity_at: number,
    get_highest_visible_idx(): number | null,
    flush_seen_for_current_view(): void,
    current_view: RoomUUID | null,
    current_voice: RoomUUID | null,
    voice_routing: 'p2p' | 'sfu',
    sfu_upstream_pc: RTCPeerConnection | null,
    sfu_upstream_transceivers: { audio?: RTCRtpTransceiver; main?: RTCRtpTransceiver; slides?: RTCRtpTransceiver },
    sfu_pending_candidates: RTCIceCandidateInit[],
    sync_sfu_upstream_media(): Promise<void>,
    handle_sfu_upstream_packet(payload: VideoPayload): Promise<void>,
    context_menus: Map<string, ContextMenu[]>,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    popups: any, // TODO Popup GUI
    state: ServerState,
    server_image_url: string,
    server_name: string,
    server_motd: string,
    session_conn_uuid: ConnUUID,
    device_descriptor: v0_shared_device,
    two_factor_enabled: boolean,
    pending_auth_action: 'login' | 'signup' | null,
    pending_two_factor_secret: string | null,
    pending_two_factor_uri: string | null,
    pending_jump_ref: v1_shared_message_reference | null,
    devices: v1_shared_device_metadata[],
    uploads: v1_shared_upload[],
    server_config: v1_shared_server_config | null,
    user_uuid: UserUUID | null,
    peer_id: PeerUUID | null,
    user_friendly_name: string,
    user_email: string,
    user_permissions: string[],
    server_groups: v1_shared_groups_list,
    peers: Map<PeerUUID, PeerSession>,
    last_chat_y_pos: number,
    following_bottom: boolean,
    cached_file_uploads: File[],
    active_voice_recording: VoiceRecording | null,
    cached_tags: UserUUID[],
    cached_replies: v1_shared_message_reference[],
    autocompleteing: boolean,
    autocompletestart: number | null,
    autocompleteselection: number,
    skip_scroll_calc: boolean,
    window_mgr: WindowManager | null,
    pending_messages: Map<string, { room_id: RoomUUID, message: v1_shared_message_ephemeral }>,
    active_upload_count: number,
    update_pending_indicator(): void,
    pending_private_rooms: Map<string, (room_id?: RoomUUID) => void>,
    admin_private_rooms: v1_shared_room[],
    on_private_room_receipt(req_id: string, room_id?: RoomUUID): void,
    on_private_room_overview(rooms: v1_shared_room[]): void,
    get_room_display_name(room: v1_shared_room): string,
    open_or_create_dm(user_id: UserUUID, room_type: v1_shared_room_type): void,
    get_local_video_roles_by_mid(userid: UserUUID, pc: RTCPeerConnection): Map<string, MediaContentRole>,
    ensure_impolite_video_transceiver(userid: UserUUID, role: MediaContentRole, remote_requested: boolean): Promise<void>,

    add_reply_reference(ref: v1_shared_message_reference): void,
    remove_reply_reference(ref: v1_shared_message_reference): void,
    render_reply_queue(): void,
    render_upload_queue(): void,
    jump_to_message(ref: v1_shared_message_reference): void,
    update_autocomplete(userlist: v1_shared_user[] | null),
    autocomplete(userid: UserUUID | null),
    am_i_watching(userid: UserUUID),
    is_watching_me(userid: UserUUID): boolean,

    restart_stream(userid: UserUUID),
    begin_voice_note(): Promise<void>,
    cancel_voice_note(): void,
    send_voice_note(): Promise<void>,

    perform_body_pix(net: BodyPix, canvas: HTMLCanvasElement, video: HTMLVideoElement): Promise<void>,
    get_earliest_text_segment(roomid: RoomUUID): number | undefined,
    find_cached_message(ref: v1_shared_message_reference): v1_shared_message_real | null,
    popup_change_message(message: v1_shared_message_real),
    has_perm(perm: string): boolean,
    reconstitute(template: string, values: ReconstituteValues): HTMLElement,
    get_or_reconstitute(id: string, template: string, values: ReconstituteValues): HTMLElement,
    init: (cred: ClientCredentials) => void,
    send_message: () => void,
    update_connection_overlay(user: UserUUID, pc?: RTCPeerConnection),
    populate_voice_lobby(room: v1_shared_room): void,
    is_portrait_aspect(): boolean,
    close_drawers(): void,
    toggle_room_drawer(): void,
    toggle_user_drawer(): void,
    set_following_bottom(following: boolean, smooth?: boolean): void,
    request_missing_segment(ref: v1_shared_message_reference): void,
    highlight_target(ref: v1_shared_message_reference): void,
    sync_video_role(peer_id: PeerUUID,
        role: MediaContentRole,
        track: MediaStreamTrack | null,
        in_answer?: boolean): Promise<void>,
    replace_peer_media(peer_id: PeerUUID, in_answer?: boolean): Promise<void>,
    get_or_create_peer(peer_id: PeerUUID): PeerSession,
    get_or_create_room(room_id: RoomUUID): RoomState,
};