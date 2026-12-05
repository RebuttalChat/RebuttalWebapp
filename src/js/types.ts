import { BodyPix } from '@tensorflow-models/body-pix';
import { parser } from './parser';
import {
    type RoomUUID,
    type UserUUID,
    type v1_shared_room,
    type v1_shared_user,
    type v1_shared_context_type,
    type v1_shared_message_ephemeral,
    type v1_shared_message_real,
    type v1_shared_message_update,
    type v1_shared_context_menu_collection,
    type v1_shared_groups_list,
    type v1_shared_group_change
} from 'rebuttal-protocol/iface/v1/shared.iface';
import { any_cts_packet } from 'rebuttal-protocol/iface/all.iface';
import { type WindowManager } from './windows';

export type MediaContentRole = "main" | "slides";

export type ConnUUID = string;

export type VideoPayload =
    | RTCIceCandidateInit
    | RTCSessionDescriptionInit
    | { renegotiate: MediaContentRole };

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
    permissionRequired: string,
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

}

export interface ContextMenuItem {
    text: string,
    class: string,
    slider?: number,
    callback: () => void,
}

export type exact_device = {
    exact: string
};

export interface ClientCredentials {
    invite?: string,
    username?: string,
    password?: string,
    autoconnect: boolean,
}

// The app is the instance of a whole application. This is One window, with any number of Clients in tabs
export interface RebuttalApp {
    get_all_clients(): MapIterator<RebuttalClient>,
    get_client(id: ConnUUID): RebuttalClient | null,
    set_active_tab(id: ConnUUID | null): void,
    get_active_tab(): ConnUUID | null,
    add_tab(element: HTMLImageElement): void,
    remove_tab(id: ConnUUID): void,

    is_showing_popup(): boolean,
    is_showing_server_settings(): boolean,
    is_showing_client_settings(): boolean,

    update_device_state(): void,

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

    room_list: HTMLDivElement,
    add_room_button: HTMLDivElement,

    user_list: HTMLDivElement,
    add_user_button: HTMLDivElement,

    core_view: HTMLDivElement,
    text_view: HTMLDivElement,

    voice_view: HTMLDivElement,

    text_chat_scroller: HTMLDivElement,
    text_input: HTMLInputElement,
    text_input_form: HTMLFormElement,
    text_auto_complete: HTMLDivElement,
    load_more_text: HTMLDivElement,

    dnd_outer: HTMLDivElement,
    dnd: HTMLDivElement,
    dnd_img: HTMLImageElement,
    dnd_cancel: HTMLDivElement,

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
    get_server_name(): string,
    get_server_url(): URL
    get_user_uuid(): UserUUID | null,
    set_user_uuid(userid: UserUUID | null);
    get_username(): string, // The friendly name of the user on this server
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
    set_current_view(room: RoomUUID): void,
    get_current_voice_room(): v1_shared_room | null,
    set_current_voice_room(room: RoomUUID | null),
    get_server_groups(): v1_shared_groups_list,
    set_server_groups(groups: v1_shared_groups_list): void,
    on_invite_code(invite_code: string): void,
    get_window_manager(): WindowManager | null,

    get_connection_id(): ConnUUID,

    is_showing_popup(): boolean,

    el: ClientHTML,

    hide_popups(): void,

    show_app(),
    show_login(),
    show_sign_up(),
    add_error(message: string),

    get_user_by_uuid(uuid: UserUUID | null): v1_shared_user | null,
    get_users_by_partial_name(bit: string): v1_shared_user[],
    load_more_text(),

    send: Sender,
    connect(): void,

    hang_up(),
    close_connections(),

    populate_streams_in_voice_room(): void,
    replace_all_peer_media(): Promise<void>,
    replace_peer_media(userid: UserUUID): Promise<void>,

    show_custom_window(custom_window: unknown),
    close_custom_window(windowid: string): void,

    get_live_stream(userid: UserUUID): MediaStream | null,
    get_webcam_stream(userid: UserUUID): MediaStream | null,

    user_is_me(user: UserUUID | null): boolean,
    is_in_voice_room(room: RoomUUID): boolean,

    update_device_state(): void,
    update_remote_device_state(userid: UserUUID, has_video: boolean, has_audio: boolean),

    start_call(userid: UserUUID, force_offer?: boolean),
    create_peer_connection(userid: UserUUID): void,
    get_peer_connection(userid: UserUUID): RTCPeerConnection | undefined,

    // Methods to change the client UI
    cleanup_stream(user: ConnUUID),
    set_watching(user: UserUUID, watching: boolean),
    set_watching_me(userid: UserUUID, watching: boolean): Promise<void>,
    populate_room(),
    populate_room_video(user: v1_shared_user),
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
    login: (username: string, password: string, protocol_to: string) => void,
    video: (payload: VideoPayload, touserid: UserUUID) => void,
    letmesee: (touserid: UserUUID, message: boolean) => void,
    chatdev: (audio: boolean, video: boolean) => void,
    update_message: (message: v1_shared_message_update) => void,
    contextoption: (context: v1_shared_context_type, option: string, value: string) => void,
    message: (roomid: RoomUUID, message: v1_shared_message_ephemeral) => void,
    message_with_upload: (roomid: RoomUUID, message: v1_shared_message_ephemeral, filename: string, b64_contents: string) => void,
    get_messages: (roomid: RoomUUID, segment?: number) => void,
    create_room: (roomname: string, roomtype: "voice" | "text", position: number) => void,
    join_room: (roomid: RoomUUID) => void,
    leave_room: () => void,
    invite: (groupName: string) => void,
    signup: (invite: string, friendly_name: string, username: string, password: string) => void,
    talking: (talking: boolean) => void,
    golive: (livestate: boolean, livelabel: string) => void,
    remove_message: (roomid: RoomUUID, messageid: number) => void,
    window_input: (windowid: string, inputid: string, value: string, allinputs: { [key: string]: string }) => void,
    update_room: (roomid: RoomUUID, roomName: string) => void,
    remove_room: (roomid: RoomUUID) => void,
    update_user: (userid: UserUUID, userName: string) => void,
    remove_user: (touserid: UserUUID, withvengence: boolean) => void,
    set_user_group: (userid: UserUUID, groupName: string) => void,
    server_mute: (userid: UserUUID, suppress: boolean) => void,
    create_group: (groupName: string) => void,
    update_group: (groupName: string, changes: v1_shared_group_change[]) => void,
    remove_group: (groupName: string) => void,

}

// A Super-type with extra storage. Used similar to private members in other languages
export type RebuttalClientInternal = RebuttalClient & {
    app: RebuttalApp,
    ws: WebSocket | null,
    autoconnect: boolean,
    connection_id: ConnUUID;
    hostname: URL,
    username: string | undefined,
    password: string | undefined,
    invite: string | undefined,
    user_list: v1_shared_user[],
    room_list: v1_shared_room[],
    messages: Map<RoomUUID, Map<number, v1_shared_message_real[]>>,
    current_view: RoomUUID | null,
    current_voice: RoomUUID | null,
    context_menus: Map<string, ContextMenu[]>,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    popups: any, // TODO Popup GUI
    state: ServerState,
    server_image_url: string,
    server_name: string,
    user_uuid: UserUUID | null,
    user_friendly_name: string,
    user_email: string,
    user_permissions: string[],
    server_groups: v1_shared_groups_list,
    i_am_watching: UserUUID[],
    watching_me: UserUUID[],
    peer_connection: Map<UserUUID, RTCPeerConnection>,
    pending_candidates: Map<UserUUID, RTCIceCandidateInit[]>,
    last_chat_y_pos: number,
    cached_file_upload: Blob | null,
    cached_tags: UserUUID[],
    autocompleteing: boolean,
    autocompletestart: number | null,
    autocompleteselection: number,
    live_streams: Map<UserUUID, MediaStream>,
    webcam_streams: Map<UserUUID, MediaStream>,
    skip_scroll_calc: boolean,
    pending_calls: Set<UserUUID>,
    voice_evicted_reason: string | null,
    voluntary_voice_leave: boolean,
    pending_voice_room: RoomUUID | null,
    remote_video_roles: Map<UserUUID, Map<string, MediaContentRole>>,
    local_video_transceivers: Map<UserUUID, { main?: RTCRtpTransceiver; slides?: RTCRtpTransceiver }>,
    remote_device_state: Map<UserUUID, { audio: boolean; video: boolean }>
    window_mgr: WindowManager | null,
    get_local_video_roles_by_mid(userid: UserUUID, pc: RTCPeerConnection): Map<string, MediaContentRole>,
    ensure_impolite_video_transceiver(userid: UserUUID, role: MediaContentRole, remote_requested: boolean): Promise<void>,

    update_autocomplete(userlist: v1_shared_user[] | null),
    autocomplete(userid: UserUUID | null),
    am_i_watching(userid: UserUUID),
    is_watching_me(userid: UserUUID): boolean,

    restart_stream(userid: UserUUID),

    perform_body_pix(net: BodyPix, canvas: HTMLCanvasElement, video: HTMLVideoElement): Promise<void>,
    get_earliest_text_segment(roomid: RoomUUID): number | undefined,

    popup_change_message(message: v1_shared_message_real),
    has_perm(perm: string): boolean,
    reconstitute(template: string, values: ReconstituteValues): HTMLElement,
    get_or_reconstitute(id: string, template: string, values: ReconstituteValues): HTMLElement,
    init: () => void,
    send_message: () => void,
    update_connection_overlay(user: UserUUID, pc?: RTCPeerConnection),
    populate_voice_lobby(room: v1_shared_room): void,
};