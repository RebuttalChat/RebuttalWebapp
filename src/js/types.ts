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
    getDetectTalking(): boolean,
    getDetectTalkingLevel(): number,
    getTheme(): string,
    getSoundTheme(): string,
    getFont(): string | null,
    getSfxVolume(): number,
    getBlurUser(): boolean,
    getHideDuplicateName(): boolean,
    getWebcamFlip(): boolean,
    getCameraDevice(): string,
    getAudioDevice(): string,
    getAudioEchoCancel(): boolean,
    getAudioNoiseSuppress(): boolean,


    setDetectTalking(talking: boolean),
    setDetectTalkingLevel(level: number),
    setTheme(theme: string),
    setSoundTheme(theme: string),
    setFont(font: string),
    setSfxVolume(vol: number),
    setBlurUser(blur: boolean),
    setHideDuplicateName(hide: boolean),
    setWebcamFlip(flip: boolean),
    setCameraDevice(dev: string),
    setAudioDevice(dev: string),
    setAudioEchoCancel(cancel: boolean),
    setAudioNoiseSuppress(suppress: boolean),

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
    getAllClients(): MapIterator<RebuttalClient>,
    getClient(id: ConnUUID): RebuttalClient | null,
    setActiveTab(id: ConnUUID | null): void,
    getActiveTab(): ConnUUID | null,
    addTab(element: HTMLImageElement): void,
    removeTab(id: ConnUUID): void,

    isShowingPopup(): boolean,
    isShowingServerSettings(): boolean,
    isShowingClientSettings(): boolean,

    updateDeviceState(): void,

    hangUp(),
    hasMic(): boolean,
    hasWebcam(): boolean,
    hasLiveStream(): boolean,
    hasLiveStreamAudio(): boolean,

    toggleAllowMic(),
    toggleAllowWebcam(),
    toggleAllowLivestream(),
    toggleAllowLivestreamAudio(),

    ensureDevicePermission(),
    ensureLivestreamPermission(),
    closeWebcamDevice(),
    closeLivestream(),
    createAudioConstraints(): MediaTrackConstraints,
    createVideoConstraints(): MediaTrackConstraints,
    createConstraints(): MediaStreamConstraints,

    setTheme(theme: string),
    setSoundTheme(theme: string),

    isRunningInElectron(): boolean,

    getSettings(): AppSettings,

    playSound(soundName: string),

    getLocalWebcamStream(): MediaStream | null,
    getLocalFilteredStream(): MediaStream | null,
    getLocalLiveStream(): MediaStream | null,

    updateThemes(new_themes: Theme[]),

    // Changes to client GUI
    setFullscreenElement(element: HTMLElement, metadata: FullscreenMetadata),
    getFullscreenMetadata(): FullscreenMetadata | null,
    closeFullscreen(),
    getParser(): typeof parser,

    show_context_menu(list: ContextMenuItem[], e: Event),
    close_context_menu(),
    showCustom(custom_popup: HTMLElement),
    hideCustom(),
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
    getState(): ServerState,
    getApp(): RebuttalApp,
    getServerImage(): string, // URL for the server img
    getServerName(): string,
    getServerURL(): URL
    getUserUUID(): UserUUID | null,
    setUserUUID(userid: UserUUID | null);
    getUsername(): string, // The friendly name of the user on this server
    getLogin(): string, // Get the email address used to log the user in
    getUserPermissions(): string[], // List of permissions the server has told us we have
    setUserPermissions(permissions: string[]),
    getContextMenuPermissions(): string[],
    setServerGroups(groups: v1_shared_groups_list),

    getRoom(roomid: RoomUUID): v1_shared_room | null,
    getRoomList(): v1_shared_room[],
    setRoomList(roomlist: v1_shared_room[]),
    getUserList(): v1_shared_user[],
    setUserList(userlist: v1_shared_user[]),
    updateRoomMessageSegment(roomid: RoomUUID, idx: number, messages: v1_shared_message_real[]),
    setContextMenus(new_menus: v1_shared_context_menu_collection): void,
    getCurrentView(): v1_shared_room | null,
    getCurrentViewUUID(): RoomUUID | null
    setCurrentView(room: RoomUUID): void,
    getCurrentVoiceRoom(): v1_shared_room | null,
    setCurrentVoiceRoom(room: RoomUUID | null),
    getServerGroups(): v1_shared_groups_list,
    setServerGroups(groups: v1_shared_groups_list): void,
    onInviteCode(invite_code: string): void,
    getWindowManager(): WindowManager | null,

    get_connection_id(): ConnUUID,

    isShowingPopup(): boolean,

    el: ClientHTML,

    hidePopups(): void,

    showApp(),
    showLogin(),
    showSignUp(),
    addError(message: string),

    getUserByUUID(uuid: UserUUID | null): v1_shared_user | null,
    getUsersByPartialName(bit: string): v1_shared_user[],
    loadMoreText(),

    send: Sender,
    connect(): void,

    hangUp(),
    closeConnections(),

    populateStreamsInVoiceRoom(): void,
    replaceAllPeerMedia(): Promise<void>,
    replacePeerMedia(userid: UserUUID): Promise<void>,

    showCustomWindow(custom_window: unknown),
    closeCustomWindow(windowid: string): void,

    getLiveStream(userid: UserUUID): MediaStream | null,
    getWebcamStream(userid: UserUUID): MediaStream | null,

    userIsMe(user: UserUUID | null): boolean,
    isInVoiceRoom(room: RoomUUID): boolean,

    updateDeviceState(): void,
    updateRemoteDeviceState(userid: UserUUID, has_video: boolean, has_audio: boolean),

    startCall(userid: UserUUID, force_offer?: boolean),
    createPeerConnection(userid: UserUUID): void,
    getPeerConnection(userid: UserUUID): RTCPeerConnection | undefined,

    // Methods to change the client UI
    cleanupStream(user: ConnUUID),
    setWatching(user: UserUUID, watching: boolean),
    setWatchingMe(userid: UserUUID, watching: boolean): Promise<void>,
    populateRoom(),
    populateRoomVideo(user: v1_shared_user),
    populateUserList(),
    populateRoomList(),
    updatePerms(),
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
    ensureImpoliteVideoTransceiver(userid: UserUUID, role: MediaContentRole, remote_requested: boolean): Promise<void>,

    updateAutocomplete(userlist: v1_shared_user[] | null),
    autocomplete(userid: UserUUID | null),
    amIWatching(userid: UserUUID),
    isWatchingMe(userid: UserUUID): boolean,

    restartStream(userid: UserUUID),

    performBodyPix(net: BodyPix, canvas: HTMLCanvasElement, video: HTMLVideoElement): Promise<void>,
    getEarliestTextSegment(roomid: RoomUUID): number | undefined,

    popup_change_message(message: v1_shared_message_real),
    has_perm(perm: string): boolean,
    reconstitute(template: string, values: ReconstituteValues): HTMLElement,
    get_or_reconstitute(id: string, template: string, values: ReconstituteValues): HTMLElement,
    init: () => void,
    send_message: () => void,
    updateConnectionOverlay(user: UserUUID, pc?: RTCPeerConnection),
    populateVoiceLobby(room: v1_shared_room): void,
};