// Instance of types.ts RebuttalClient
import { handle_message } from './protocol';
import { create_sender } from './sender';
import { ServerState, type RebuttalClientInternal, type RebuttalApp, FullscreenType, type ContextMenuItem, type ClientCredentials, type ConnUUID, MediaContentRole, type ContextMenu } from './types';
import client_template from '../templates/client.html';
import client_template_text_segment from '../templates/client-text-segment.html';
import client_template_text_message from '../templates/client-text-message.html';
import client_template_video from '../templates/client-video.html';
import client_template_text_complete from '../templates/client-text-autocomplete.html';
import client_template_room_selector from '../templates/client-room-selector.html';
import client_template_user_selector from '../templates/client-user-selector.html';
import client_template_lobby from '../templates/voice-lobby.html';
import client_template_lobby_user from '../templates/voice-lobby-user.html';
import app_template_server_icon from '../templates/app_server_icon.html';
import { drawBokehEffect, load } from '@tensorflow-models/body-pix';
import * as tf from '@tensorflow/tfjs';
import { type v1_shared_context_menu_collection, type RoomUUID, type UserUUID, type v1_shared_message_real, type v1_shared_room, type v1_shared_user, type v1_shared_context_type, type v1_shared_custom_window } from 'rebuttal-protocol/iface/v1/shared.iface';
import { stamp_video_content_by_mid } from './sdp_content';
import { create_custom_window_manager } from './window';

console.log('Using TensorFlow backend: ', tf.getBackend());
export function create_client(connection_id: ConnUUID, app: RebuttalApp, hostname: URL, credentials: ClientCredentials) {
    let reconnect_time = 500;
    // Create room HTML.
    const app_window = document.getElementById("appWindow");
    const client_html = app.reconstitute(client_template, { client: connection_id })
    if (app_window != null) {
        app_window.innerHTML = app_window.innerHTML + client_html.innerHTML;
    }

    const login_form = <HTMLFormElement>document.getElementById(connection_id + "-login-form");
    const login_view = <HTMLDivElement>document.getElementById(connection_id + "-login-view");
    const login_desc = <HTMLParagraphElement>document.getElementById(connection_id + "-login-desc");
    const login_name = <HTMLInputElement>document.getElementById(connection_id + "-login-name");
    const login_password = <HTMLInputElement>document.getElementById(connection_id + "-login-pass");
    const login_image = <HTMLImageElement>document.getElementById(connection_id + "-login-img");
    const login_reply = <HTMLParagraphElement>document.getElementById(connection_id + "-login-reply");
    const login_disconnected = <HTMLImageElement>document.getElementById(connection_id + "-login-disconnected");

    const signup_view = <HTMLDivElement>document.getElementById(connection_id + "-signup-view");
    const signup_form = <HTMLFormElement>document.getElementById(connection_id + "-signup-form");
    const signup_image = <HTMLImageElement>document.getElementById(connection_id + "-signup-img");
    const signup_desc = <HTMLParagraphElement>document.getElementById(connection_id + "-signup-desc");
    const signup_friendly_name = <HTMLInputElement>document.getElementById(connection_id + "-signup-friendly-name");
    const signup_name = <HTMLInputElement>document.getElementById(connection_id + "-signup-name");
    const signup_pass1 = <HTMLInputElement>document.getElementById(connection_id + "-signup-pass");
    const signup_pass2 = <HTMLInputElement>document.getElementById(connection_id + "-signup-pass2");
    const signup_reply = <HTMLParagraphElement>document.getElementById(connection_id + "-signup-reply");
    const signup_disconnected = <HTMLImageElement>document.getElementById(connection_id + "-signup-disconnected");

    const room_list = <HTMLDivElement>document.getElementById(connection_id + "-room-list");
    const user_list = <HTMLDivElement>document.getElementById(connection_id + "-user-list");
    const core_view = <HTMLDivElement>document.getElementById(connection_id + "-core-view");

    const text_view = <HTMLDivElement>document.getElementById(connection_id + "-text-view");
    const text_chat_scroller = <HTMLDivElement>document.getElementById(connection_id + "-chat-scroller");
    const text_input = <HTMLInputElement>document.getElementById(connection_id + "-text-input");
    const text_input_form = <HTMLFormElement>document.getElementById(connection_id + "-text-input-form");
    const text_drag_and_drop_outer = <HTMLDivElement>document.getElementById(connection_id + "-drag-and-drop-outer");
    const text_drag_and_drop = <HTMLDivElement>document.getElementById(connection_id + "-drag-and-drop");
    const text_drag_and_drop_image = <HTMLImageElement>document.getElementById(connection_id + "-drag-and-drop-img");
    const text_drag_and_drop_cancel = <HTMLDivElement>document.getElementById(connection_id + "-drag-and-drop-cancel");
    const text_auto_complete = <HTMLDivElement>document.getElementById(connection_id + "-autocomplete");
    const load_more_text = <HTMLDivElement>document.getElementById(connection_id + "-load-more-text");

    const add_room_button = <HTMLDivElement>document.getElementById(connection_id + "-room-add");
    const add_user_button = <HTMLDivElement>document.getElementById(connection_id + "-user-add");

    const popup_container = <HTMLDivElement>document.getElementById(connection_id + "-popup-blur");
    const popup_close = <HTMLImageElement>document.getElementById(connection_id + "-popup-close");

    const invite = <HTMLDivElement>document.getElementById(connection_id + "-invite");
    const invite_user_groups = <HTMLSelectElement>document.getElementById(connection_id + "-invite-user-group");
    const invite_user_reply = <HTMLDivElement>document.getElementById(connection_id + "-invite-user-reply");
    const invite_qr_code = <HTMLCanvasElement>document.getElementById(connection_id + "-invite-qr-code");
    const invite_popup = <HTMLFormElement>document.getElementById(connection_id + "-invite-user");

    const add_room_popup = <HTMLFormElement>document.getElementById(connection_id + "-create-room");
    const add_room_name = <HTMLInputElement>document.getElementById(connection_id + "-create-room-name");
    const add_room_type = <HTMLSelectElement>document.getElementById(connection_id + "-create-room-type");
    const add_room_position = <HTMLInputElement>document.getElementById(connection_id + "-create-room-position");

    const add_user_popup = <HTMLFormElement>document.getElementById(connection_id + "-create-user");
    const add_user_name = <HTMLInputElement>document.getElementById(connection_id + "-create-user-name");
    const add_user_group = <HTMLSelectElement>document.getElementById(connection_id + '-create-user-group');
    const add_user_email = <HTMLInputElement>document.getElementById(connection_id + '-create-user-email');

    const voice_view = <HTMLDivElement>document.getElementById(connection_id + "-voice-view");

    const rebuttal: RebuttalClientInternal = {
        app,
        ws: null,
        user_list: [],
        room_list: [],
        messages: new Map(),
        current_view: null,
        current_voice: null,
        connection_id,
        context_menus: new Map(),
        send: create_sender(),
        popups: {},
        state: ServerState.NO_CONNECTION,
        server_image_url: "",
        server_name: "",
        user_uuid: null,
        user_friendly_name: "",
        user_email: "",
        user_permissions: [],
        server_group_names: [],
        i_am_watching: [],
        watching_me: [],
        last_chat_y_pos: 0,
        cached_file_upload: null,
        peer_connection: new Map(),
        cached_tags: [],
        autocompleteing: false,
        autocompletestart: null,
        autocompleteselection: 0,
        live_streams: new Map(),
        webcam_streams: new Map(),
        voluntary_voice_leave: false,
        voice_evicted_reason: null,
        pending_voice_room: null,
        custom_window_mgr: null,
        hostname,
        username: credentials.username,
        password: credentials.password,
        autoconnect: credentials.autoconnect,
        invite: credentials.invite,
        skip_scroll_calc: false,
        pending_calls: new Set<UserUUID>(),
        pending_candidates: new Map(),
        remote_video_roles: new Map(),
        local_video_transceivers: new Map(),
        remote_device_state: new Map(),
        el: {
            load_more_text,
            room_list,
            user_list,
            core_view,
            text_view,
            text_input,
            voice_view,
            login_form,
            login_view,
            login_name,
            login_password,
            login_image,
            login_desc,
            login_reply,
            login_disconnected,
            text_chat_scroller,
            text_input_form,
            text_auto_complete,
            dnd: text_drag_and_drop,
            dnd_outer: text_drag_and_drop_outer,
            dnd_img: text_drag_and_drop_image,
            dnd_cancel: text_drag_and_drop_cancel,
            add_room_button,
            add_user_button,
            popup_container,
            popup_close,
            invite,
            invite_popup,
            invite_qr_code,
            invite_user_groups,
            invite_user_reply,
            signup_view,
            signup_desc,
            signup_form,
            signup_image,
            signup_friendly_name,
            signup_name,
            signup_pass1,
            signup_pass2,
            signup_reply,
            signup_disconnected,
            add_room_popup,
            add_room_name,
            add_room_type,
            add_room_position,
            add_user_popup,
            add_user_name,
            add_user_email,
            add_user_group,
        },
        showSignUp() {
            this.hidePopups();
            this.el.login_view.style.display = "none";
            this.el.core_view.style.display = "none";
            this.el.signup_view.style.display = '';
        },
        showApp() {
            this.el.core_view.style.display = "";
            this.el.login_view.style.display = "none";
            this.el.signup_view.style.display = 'none';
        },
        showLogin() {
            this.hidePopups();
            this.el.core_view.style.display = "none";
            this.el.login_view.style.display = "";
            this.el.signup_view.style.display = 'none';
        },
        addError(message: string) {
            this.el.login_reply.innerHTML = this.el.signup_reply.innerHTML = this.el.signup_reply.innerHTML + "\n" + message;
        },
        setUserUUID(userid: UserUUID) {
            this.user_uuid = userid;
        },
        setUserList(userlist: v1_shared_user[]) {
            this.user_list = userlist;
            this.populateUserList();
        },
        getApp: function (): RebuttalApp {
            return app;
        },
        getState: function (): ServerState {
            return this.state;
        },
        getServerImage: function (): string {
            return this.server_image_url;
        },
        getServerName: function (): string {
            return this.server_name;
        },
        getServerURL: function (): URL {
            return this.hostname;
        },
        getUserUUID: function (): UserUUID | null {
            return this.user_uuid;
        },
        getUsername: function (): string {
            return this.user_friendly_name;
        },
        getLogin: function (): string {
            return this.user_email;
        },
        getUserPermissions: function (): string[] {
            return this.user_permissions;
        },
        setUserPermissions(data: string[]) {
            this.user_permissions = data;
            this.updatePerms();
        },
        updatePerms() {
            this.el.add_room_button.style.display = this.has_perm("createRoom") ? '' : 'none';
            this.el.add_user_button.style.display = this.has_perm("inviteUserAny") ? '' : 'none';
        },
        getServerGroups: function (): string[] {
            return this.server_group_names;
        },
        setServerGroups(groups: string[]) {
            this.server_group_names = groups;

            this.el.invite_user_groups.innerHTML = '';
            for (const group_name of groups) {
                const option = this.reconstitute("<option value='{{value}}'>{{value}}</option>", { value: group_name });
                this.el.invite_user_groups.appendChild(option);
            }
        },
        getRoom(roomid: RoomUUID): v1_shared_room | null {
            for (const room of this.room_list) {
                if (room.id == roomid) {
                    return room;
                }
            }
            return null;
        },
        getRoomList: function (): v1_shared_room[] {
            return this.room_list;
        },
        setRoomList: function (roomlist: v1_shared_room[]) {
            this.room_list = roomlist;
            this.populateRoomList();
            this.populateRoom();
        },
        getUserList: function (): v1_shared_user[] {
            return this.user_list;
        },
        updateRoomMessageSegment: function (roomid: RoomUUID, idx: number, messages: v1_shared_message_real[]) {
            if (!this.messages.has(roomid)) {
                this.messages.set(roomid, new Map());
            }
            const room = this.messages.get(roomid);
            if (room != undefined) {
                room.set(idx, messages);
                if (roomid == this.current_view) {
                    this.el.load_more_text.textContent = "";
                    this.populateRoom();
                }

            }
        },
        setContextMenus(new_menus: v1_shared_context_menu_collection): void {
            this.context_menus.clear();
            this.context_menus.set('user', new_menus.user ?? []);
            this.context_menus.set('room', new_menus.room ?? []);
            this.context_menus.set('textroom', new_menus.textroom ?? []);
            this.context_menus.set('voiceroom', new_menus.voiceroom ?? []);
            this.context_menus.set('message', new_menus.message ?? []);
        },
        getCurrentView: function (): v1_shared_room | null {
            if (this.current_view != null) {
                for (const room of this.room_list) {
                    if (room.id == this.current_view) {
                        return room;
                    }
                }
            }
            return null;
        },
        getCurrentViewUUID: function (): RoomUUID | null {
            return this.current_view;
        },
        setCurrentView(roomid: RoomUUID): void {
            const room = this.getRoom(roomid);
            if (room != null) {
                this.current_view = roomid;
                if (room.type === 'text') {
                    this.send.get_messages(roomid);
                }
                this.populateRoomList();
                this.populateRoom();
            }
        },
        getCurrentVoiceRoom: function (): v1_shared_room | null {
            if (this.current_voice != null) {
                for (const room of this.room_list) {
                    if (room.id == this.current_voice) {
                        return room;
                    }
                }
            }
            return null;
        },
        hidePopups: function (): void {
            this.el.invite_popup.style.display = 'none';
            this.el.popup_container.style.display = 'none';
            this.el.add_user_popup.style.display = 'none';
            this.el.add_room_popup.style.display = 'none';
        },
        isShowingPopup: function (): boolean {
            throw new Error('Function not implemented.');
        },
        getUserByUUID: function (uuid: string | null): v1_shared_user | null {
            if (uuid == null) {
                return null;
            }
            for (const user of this.user_list) {
                if (user.id == uuid) {
                    return user;
                }
            }
            return null;
        },
        getUsersByPartialName: function (bit: string): v1_shared_user[] {
            const ret: v1_shared_user[] = [];
            for (const user of this.user_list) {
                if (user.name.toLowerCase().indexOf(bit.toLowerCase()) == 0) {
                    ret.push(user);
                }
            };
            return ret;
        },
        loadMoreText: function () {
            if (this.current_view == null) {
                return;
            }
            if (!this.messages.has(this.current_view)) {
                console.log("We currently have no room.");
                return;
            }
            const segment = this.getEarliestTextSegment(this.current_view);
            if (segment != undefined && segment <= 0) {
                return;
            }
            this.el.load_more_text.textContent = "Loading more...";
            if (segment == undefined) {
                this.send.get_messages(this.current_view);
            } else {
                this.send.get_messages(this.current_view, segment - 1);
            }
            // If this was caused by putting scroll to top then reposition so we don't loop on it
            if (this.el.text_chat_scroller.scrollTop < 1) {
                this.el.text_chat_scroller.scrollTop = 1;
            }
        },
        connect: function (): void {
            let ipc_location: string = "";
            if (!app.isRunningInElectron()) {
                ipc_location = "wss://" + location.hostname + (location.port ? ':' + location.port : '') + "/ipc";
            } else {
                if (!this.hostname) {
                    return;
                }
                ipc_location = this.hostname.href;
            }
            if (ipc_location == "") {
                throw new Error("No url to connect to");
            }
            try {
                this.ws = new WebSocket(ipc_location);
            } catch (e) {
                this.el.login_disconnected.style.display = '';
                this.el.signup_disconnected.style.display = '';
                console.log(e);
                return;
            }
            reconnect_time = 1000;
            this.send.ws = this.ws;
            this.ws.onmessage = (message) => {
                if (!message.data || !(typeof message.data === 'string')) {
                    console.log("Message missing data");
                    return;
                }
                const unknown_packet: unknown = JSON.parse(message.data);
                handle_message(this, unknown_packet);
            };
            this.ws.onclose = () => {
                this.el.login_disconnected.style.display = '';
                this.el.signup_disconnected.style.display = '';
                this.showLogin();
                this.ws = null;
                setTimeout(() => { this.connect() }, reconnect_time);
                reconnect_time += 1000;
                if (reconnect_time > 60000) {
                    reconnect_time = 60000;
                }
            };
        },
        populateStreamsInVoiceRoom: function (): void {
            throw new Error('Function not implemented.');
        },
        async replaceAllPeerMedia(): Promise<void> {
            const vr = this.getCurrentVoiceRoom();
            if (vr != null) {
                const promises: Promise<void>[] = [];
                for (const user of vr.userlist) {
                    promises.push(this.replacePeerMedia(user.id));
                }
                await Promise.all(promises);
            }
            this.populateRoom();
        },

        async replacePeerMedia(user: UserUUID, in_answer = false): Promise<void> {
            const pc = this.peer_connection.get(user);
            if (!pc) {
                return;
            }
            const is_polite = Boolean(this.user_uuid && this.user_uuid < user);
            const was_ready = pc.remoteDescription != null;
            const slots = this.local_video_transceivers.get(user) ?? {};
            this.local_video_transceivers.set(user, slots);
            const remote_roles = this.remote_video_roles.get(user);

            for (const tr of pc.getTransceivers()) {
                if (!tr.mid) continue;
                const r = remote_roles?.get(tr.mid);
                if (r === "main" && !slots.main) slots.main = tr;
                if (r === "slides" && !slots.slides) slots.slides = tr;
            }

            const blur_canvas = <HTMLCanvasElement>document.getElementById('blurcanvas');
            const local_webcam = this.getApp().getLocalWebcamStream();
            const local_filtered_stream = this.getApp().getLocalFilteredStream();
            const local_live_stream = this.getApp().getLocalLiveStream();

            let audio_track: MediaStreamTrack | null = null;
            if (this.getApp().hasMic() && this.getApp().getSettings().getDetectTalking() && local_filtered_stream && local_filtered_stream.getAudioTracks().length > 0) {
                audio_track = local_filtered_stream.getAudioTracks()[0];
            } else if (this.getApp().hasMic() && local_webcam && local_webcam.getAudioTracks().length > 0) {
                audio_track = local_webcam.getAudioTracks()[0];
            }
            const audio_tr = pc.getTransceivers().find((t) => t.receiver.track?.kind === "audio" || t.sender.track?.kind === "audio");
            if (audio_tr) {
                audio_tr.direction = "sendrecv";
                await audio_tr.sender.replaceTrack(audio_track).catch(() => { });
            }

            const sync_video_role = async (role: MediaContentRole, track: MediaStreamTrack | null) => {
                let tr = slots[role];
                const want_send = track != null;

                if (want_send) {
                    if (tr && tr.direction !== "stopped") {
                        await tr.sender.replaceTrack(track).catch(() => { });
                        if (tr.direction !== "sendrecv") {
                            tr.direction = "sendrecv";
                            if (is_polite && was_ready && !in_answer) {
                                this.send.video({ renegotiate: role }, user);
                            }
                        }
                    } else if (!is_polite) {
                        tr = pc.addTransceiver(track, { direction: "sendrecv" });
                        slots[role] = tr;
                    } else if (was_ready && !in_answer) {
                        this.send.video({ renegotiate: role }, user);
                    }

                    if (role === "slides" && tr) {
                        const sender = tr.sender;
                        setTimeout(() => {
                            void sender.getStats().then((stats) => {
                                stats.forEach((report: Record<string, unknown>) => {
                                    if (report.type === "outbound-rtp") {
                                        console.log("[slides-ts] outbound-rtp:", {
                                            framesEncoded: report.framesEncoded,
                                            keyFramesEncoded: report.keyFramesEncoded,
                                            bytesSent: report.bytesSent,
                                            frameWidth: report.frameWidth,
                                            frameHeight: report.frameHeight,
                                        });
                                    }
                                });
                            });
                        }, 1500);
                    }
                } else if (tr && tr.direction !== "stopped") {
                    const had_track = tr.sender.track != null;
                    if (had_track) {
                        await tr.sender.replaceTrack(null).catch(() => { });
                    }
                    const remote_sending = tr.direction === "sendrecv" || tr.direction === "recvonly"
                        || tr.currentDirection === "sendrecv" || tr.currentDirection === "recvonly";
                    const next_dir: RTCRtpTransceiverDirection = remote_sending ? "sendrecv" : "inactive";
                    if (tr.direction !== next_dir) {
                        tr.direction = next_dir;
                        if (is_polite && was_ready && !in_answer) {
                            this.send.video({ renegotiate: role }, user);
                        }
                    }
                }
            };

            let webcam_track: MediaStreamTrack | null = null;
            if (this.getApp().hasWebcam() && local_webcam && this.getApp().getSettings().getBlurUser() && blur_canvas) {
                webcam_track = blur_canvas.captureStream().getVideoTracks()[0] ?? null;
            } else if (this.getApp().hasWebcam() && local_webcam && local_webcam.getVideoTracks().length > 0) {
                webcam_track = local_webcam.getVideoTracks()[0];
            }
            if (was_ready || !is_polite) {
                await sync_video_role("main", was_ready ? webcam_track : null);
            }

            let live_track: MediaStreamTrack | null = null;
            if (this.getApp().hasLiveStream() && local_live_stream && local_live_stream.getVideoTracks().length > 0 && this.isWatchingMe(user)) {
                live_track = local_live_stream.getVideoTracks()[0];
            }
            if (was_ready || !is_polite) {
                await sync_video_role("slides", was_ready ? live_track : null);
            }
        },
        cleanupStream: function (userid: UserUUID) {
            this.pending_calls.delete(userid);
            const pc = this.peer_connection.get(userid);
            if (pc) {
                pc.close();
                this.peer_connection.delete(userid);
            }
            this.webcam_streams.delete(userid);
            this.live_streams.delete(userid);
            const video_pair = document.getElementById(connection_id + "-video-pair-" + userid);
            if (video_pair) {
                video_pair.outerHTML = '';
            }
        },
        amIWatching(userid: UserUUID): boolean {
            return this.i_am_watching.includes(userid);
        },
        isWatchingMe(userid: UserUUID): boolean {
            return this.watching_me.includes(userid);
        },
        setWatchingMe(userid: UserUUID, watching: boolean) {
            if (watching) {
                if (!this.watching_me.includes(userid)) {
                    this.watching_me.push(userid);
                }
            } else {
                this.watching_me = this.watching_me.filter((item) => item != userid);
            }
            return this.replacePeerMedia(userid);
        },
        setWatching: function (user: UserUUID, watching: boolean) {
            if (this.i_am_watching.includes(user) === watching) {
                return;
            }
            if (watching) {
                this.i_am_watching.push(user);
            } else {
                // We no longer have data from this stream, if they're fullscreen close it
                const metadata = this.getApp().getFullscreenMetadata();
                if (metadata && metadata.type == FullscreenType.WEBCAM && 'userid' in metadata && metadata.userid == user) {
                    this.getApp().closeFullscreen();
                }
                this.i_am_watching = this.i_am_watching.filter(item => item != user);
            }
            this.populateRoom();
            this.send.letmesee(user, watching);

        },
        populateRoom() {
            if (!this.current_view) {
                // TODO A server page, or client view for this connection to server
                this.el.core_view.replaceChildren();
                return;
            }
            const room = this.getCurrentView();
            const voiceroom = this.getCurrentVoiceRoom();
            if (!room) {
                // Error, maybe the server hasn't updated us correctly that a room was added
                this.el.core_view.replaceChildren();
                return;
            }
            if (voiceroom) {
                const lobby = this.el.voice_view.querySelector('.voice-lobby');
                if (lobby) {
                    lobby.remove();
                }
                let userid_elements: HTMLElement[] = [];
                for (const child_element of this.el.voice_view.children) {
                    if (child_element instanceof HTMLElement && typeof child_element.dataset.userid === 'string') {
                        userid_elements.push(child_element);
                    }
                }
                const sorted_users = [...voiceroom.userlist].sort((a, b) => a.id.localeCompare(b.id));
                // Update all users, remove from above list
                for (const user of sorted_users) {
                    this.populateRoomVideo(user);
                    userid_elements = userid_elements.filter((x) => (x.dataset.userid !== user.id));
                }
                // Any left over no longer exist, remove from view
                for (const delete_element of userid_elements) {
                    this.el.voice_view.removeChild(delete_element);
                }
            } else {
                this.el.voice_view.replaceChildren();
            }

            if (room.type === 'voice') {
                this.el.voice_view.style.display = '';
                this.el.text_view.style.display = 'none';
                this.el.text_input.style.display = 'none';

                if (!voiceroom || voiceroom.id !== room.id) {
                    this.populateVoiceLobby(room);
                }
            }
            if (room.type === 'text') {
                this.el.voice_view.style.display = 'none';
                this.el.text_view.style.display = '';
                this.el.text_input.style.display = '';
                const curent_view_messages = this.messages.get(this.current_view);
                if (curent_view_messages !== undefined) {
                    let previous_user_uuid: UserUUID | null = null;
                    for (const segment_key of curent_view_messages.keys()) {
                        const segment_div = this.get_or_reconstitute(
                            this.connection_id + '-text-segment-' + segment_key,
                            client_template_text_segment,
                            { segment: '' + segment_key },
                        );
                        const segment = curent_view_messages.get(segment_key);
                        if (segment !== undefined) {
                            for (const message of segment) {

                                const message_div = this.get_or_reconstitute(
                                    this.connection_id + '-text-message-' + message.idx,
                                    client_template_text_message,
                                    { messageid: '' + message.idx },
                                );
                                const message_user_text = <HTMLElement>message_div.getElementsByClassName('messageusertext')[0];
                                const message_user_image = <HTMLImageElement>message_div.getElementsByClassName('messageavatar')[0];
                                const message_message = <HTMLSpanElement>message_div.getElementsByClassName('messagemessage')[0];
                                const message_user = <HTMLSpanElement>message_div.getElementsByClassName('messageuser')[0];
                                const message_url = <HTMLLinkElement>message_div.getElementsByClassName('messageurl')[0];
                                const message_img = <HTMLImageElement>message_div.getElementsByClassName('messageimg')[0];

                                if (!message.userid) {
                                    message_message.textContent = 'Message has no user';
                                    continue;
                                }
                                segment_div.append(message_div);

                                if (message.type && message.type === 'webhook' && message.img) {
                                    message_user_text.textContent = message.username;
                                    message_user_image.src = message.img;
                                    message_message.innerHTML = this.getApp().getParser().parse(message.text).innerHTML;
                                    const url = message.url;
                                    if (url != null) {
                                        message_message.onclick = () => window.open(url, '_blank')?.focus();
                                    }
                                } else {
                                    const user = this.getUserByUUID(message.userid);

                                    const username = user ? user.name : '[deleted user]';
                                    const me = this.getUserUUID();
                                    if (message.tags && me && message.tags.includes(me)) {
                                        message_div.classList.add('tagged');
                                    }
                                    if (user && user.avatar) {
                                        message_user_image.src = user.avatar;
                                    } else {
                                        // Use theme-specific avatar
                                        message_user_image.src = 'img/' + this.getApp().getSettings().getTheme() + '/avatar.svg';
                                        message_user_image.dataset.src = 'avatar.svg';
                                    }
                                    message_user_text.textContent = username + ":";
                                    if ('text' in message) {
                                        message_message.innerHTML = this.getApp().getParser().parse(message.text).innerHTML;
                                        this.bind_message_context_menu(message_div, message);
                                    }

                                    if (message.url) {
                                        message_url.setAttribute('href', message.url);
                                        message_url.textContent = message.url;
                                        message_url.style.display = '';
                                    } else {
                                        message_url.style.display = 'none';
                                    }
                                    if (message.img && message.height && message.width) {
                                        message_img.setAttribute('height', "" + message.height);
                                        message_img.setAttribute('width', "" + message.width);
                                        message_img.src = message['img'];
                                        message_img.setAttribute('alt', 'user submitted image');
                                        message_img.style.display = "flex";
                                    } else {
                                        message_img.style.display = 'none';
                                    }
                                }
                                if (this.getApp().getSettings().getHideDuplicateName()) {
                                    if (previous_user_uuid === message.userid) {
                                        message_user.style.opacity = "0.0";
                                        previous_user_uuid = message.userid;
                                    }
                                }
                            }
                        }

                        this.el.text_chat_scroller.appendChild(segment_div);

                    }
                    if (this.el.text_chat_scroller.clientHeight >= this.el.text_chat_scroller.scrollHeight) {
                        console.log("Not a full screen of text yet...");
                        const earliest_seg_num = this.getEarliestTextSegment(this.current_view);
                        if (earliest_seg_num === undefined || earliest_seg_num > 0) {
                            this.loadMoreText();
                        }
                    }
                    // If the user was scrolled to the bottom, move down to bottom of new message.
                    // If the user has scrolled away to another message, don't jolt the screen! 
                    if (this.last_chat_y_pos === 0) {
                        this.skip_scroll_calc = true;
                        this.el.text_chat_scroller.scrollTo(
                            0,
                            this.el.text_chat_scroller.scrollHeight - this.last_chat_y_pos - this.el.text_chat_scroller.clientHeight,
                        );
                        this.skip_scroll_calc = false;
                    } else {
                        // TODO Show a 'new messages!' thing to alert the user they might be missing convo
                    }
                }
                // Input Section
                if (this.cached_file_upload) {
                    this.el.dnd_outer.style.display = '';
                    const image = this.el.dnd_img;
                    const reader = new FileReader();
                    reader.onload = function (event) {
                        if (event.target) {
                            const result = event.target.result;
                            if (result && typeof (result) === "string") {
                                image.src = result;
                            }
                        }
                    };
                    reader.readAsDataURL(this.cached_file_upload);
                } else {
                    this.el.dnd_outer.style.display = 'none';
                }
            }
        },
        populateRoomList() {
            for (const room of this.room_list) {
                if (room.type == 'text' && this.current_view == null) {
                    this.setCurrentView(room.id);
                    return; // We'll return after the current view is set
                }

                const room_label = this.get_or_reconstitute(this.connection_id + "-room-" + room.id + "-selector", client_template_room_selector,
                    {
                        roomid: room.id,
                        roomname: room.name,
                        roomimg: room.type == 'text' ? 'room.svg' : 'vroom.svg'
                    }
                );

                if (this.current_view == room.id) {
                    room_label.classList.add("selected");
                } else {
                    room_label.classList.remove("selected");
                }

                room_label.onclick = () => { this.setCurrentView(room.id) };
                (<HTMLDivElement>room_label.getElementsByClassName("room-selector-text")[0]).textContent = room.name;


                room_label.oncontextmenu = (e) => {
                    e.preventDefault();
                    const list = this.populate_context_menu(
                        room.type === 'voice' ? 'voiceroom' : 'textroom',
                        room.id
                    );
                    if (room.type === 'voice') {
                        if (room.id === this.current_voice) {
                            list.push({
                                text: "Leave chat",
                                class: "",
                                callback: () => {
                                    this.voluntary_voice_leave = true;
                                    this.send.leave_room();
                                }
                            });
                        } else {
                            list.push({
                                text: "Join chat",
                                class: "",
                                callback: () => {
                                    this.pending_voice_room = room.id;
                                    this.send.join_room(room.id);
                                }
                            });
                        }
                    }
                    this.getApp().show_context_menu(list, e);
                };

                if (room_label.parentElement != this.el.room_list) {
                    this.el.room_list.appendChild(room_label);
                }

            }

        },
        populateVoiceLobby(room: v1_shared_room) {
            this.el.voice_view.replaceChildren();

            const lobby = this.reconstitute(client_template_lobby, {
                client: this.connection_id,
                roomid: room.id,
            });

            const title = lobby.querySelector<HTMLElement>('.voice-lobby-title');
            if (title) {
                title.textContent = room.name;
            }

            const notice = lobby.querySelector<HTMLElement>('.voice-lobby-notice');
            if (notice) {
                if (this.voice_evicted_reason) {
                    notice.textContent = this.voice_evicted_reason;
                    notice.style.display = '';
                } else {
                    notice.style.display = 'none';
                }
            }

            const list = lobby.querySelector<HTMLElement>('.voice-lobby-users');
            const empty = lobby.querySelector<HTMLElement>('.voice-lobby-empty');
            const more = lobby.querySelector<HTMLElement>('.voice-lobby-more');

            const max_preview_users = 8;
            const sorted = [...room.userlist].sort((a, b) => a.id.localeCompare(b.id));
            const visible = sorted.slice(0, max_preview_users);
            const overflow = sorted.length - visible.length;

            if (list && empty && more) {
                if (visible.length === 0) {
                    empty.style.display = '';
                    more.style.display = 'none';
                } else {
                    empty.style.display = 'none';
                    for (const room_user of visible) {
                        const full_user = this.getUserByUUID(room_user.id) ?? room_user;
                        const row = this.reconstitute(client_template_lobby_user, {
                            client: this.connection_id,
                            userid: full_user.id,
                        });

                        const img = row.querySelector<HTMLImageElement>('.voice-lobby-avatar');
                        if (img) {
                            img.src = full_user.avatar
                                ? full_user.avatar
                                : 'img/' + this.getApp().getSettings().getTheme() + '/avatar.svg';
                        }

                        const name = row.querySelector<HTMLElement>('.voice-lobby-name');
                        if (name) {
                            name.textContent = full_user.name;
                        }

                        row.oncontextmenu = (e: MouseEvent) => {
                            e.preventDefault();
                            const menu_list = this.populate_context_menu('user', full_user.id);
                            if (menu_list.length > 0) {
                                this.getApp().show_context_menu(menu_list, e);
                            }
                        };

                        list.insertBefore(row, more);
                    }

                    if (overflow > 0) {
                        more.textContent = `+ ${overflow} more`;
                        more.style.display = '';
                    } else {
                        more.style.display = 'none';
                    }
                }
            }

            const join_btn = lobby.querySelector<HTMLButtonElement>('.voice-lobby-join');
            if (join_btn) {
                join_btn.onclick = () => {
                    this.voice_evicted_reason = null;
                    this.pending_voice_room = room.id;
                    this.send.join_room(room.id);
                };
            }

            this.el.voice_view.appendChild(lobby);
        },

        getEarliestTextSegment(roomid: RoomUUID): number | undefined {
            const room_messages = this.messages.get(roomid);
            if (room_messages == undefined) {
                return undefined;
            }
            const keys = room_messages.keys();
            const seg_id = Math.min(...keys);
            return seg_id;
        },
        populateUserList() {
            for (const user of this.user_list) {
                const user_label = this.get_or_reconstitute(
                    this.connection_id + "-user-" + user.id + "-selector",
                    client_template_user_selector,
                    {
                        userid: user.id,
                        username: user.name,
                    }
                );

                const user_text = <HTMLDivElement>user_label.getElementsByClassName("user-selector-text")[0];
                const user_img = <HTMLImageElement>user_label.getElementsByClassName('user-selector-image')[0];
                user_text.textContent = user.name;
                if (user.avatar) {
                    user_img.src = user.avatar;
                }

                user_label.oncontextmenu = (e: MouseEvent) => {
                    e.preventDefault();
                    const list = this.populate_context_menu('user', user.id);
                    if (list.length > 0) {
                        this.getApp().show_context_menu(list, e);
                    }
                };

                if (user_label.parentElement != this.el.user_list) {
                    this.el.user_list.appendChild(user_label);
                }
            }
        },
        getLiveStream(userid: UserUUID): MediaStream | null {
            if (userid == this.getUserUUID()) {
                return this.getApp().getLocalLiveStream();
            }
            const stream = this.live_streams.get(userid);
            return stream ? stream : null;
        },
        getWebcamStream(userid: UserUUID): MediaStream | null {
            if (userid == this.getUserUUID()) {
                return this.getApp().getLocalWebcamStream();
            }
            const stream = this.webcam_streams.get(userid);
            return stream ? stream : null;
        },
        populateRoomVideo(room_user: v1_shared_user) {
            const user = this.getUserByUUID(room_user.id) ?? room_user;
            const avatar_url = user.avatar
                ? user.avatar
                : 'img/' + this.getApp().getSettings().getTheme() + '/avatar.svg';

            const user_video = this.get_or_reconstitute(
                this.connection_id + "-video-pair-" + user.id,
                client_template_video,
                { userid: user.id, avatar: avatar_url, uservolume: "1.0" }
            );
            this.el.voice_view.appendChild(user_video);

            const webcam_video = <HTMLVideoElement>user_video.getElementsByClassName('videovideo')[0];
            const webcam_no_conn = <HTMLImageElement>user_video.getElementsByClassName("videonoconn")[0];
            const webcam_info = <HTMLDivElement>user_video.getElementsByClassName("videouserinfo")[0];
            const webcam_avatar = <HTMLImageElement>webcam_info.getElementsByClassName("videoavatar")[0];
            const webcam_name = <HTMLSpanElement>webcam_info.getElementsByClassName("videoname")[0];
            const webcam_label = <HTMLDivElement>user_video.getElementsByClassName("videonamelabel")[0];

            const livestream_container = <HTMLDivElement>user_video.getElementsByClassName("livediv")[0];
            const livestream_video = <HTMLVideoElement>user_video.getElementsByClassName("livestreamvideo")[0];
            const livestream_message = <HTMLDivElement>user_video.getElementsByClassName("livestreamavailable")[0];
            const live_avatar = <HTMLImageElement>livestream_message.getElementsByClassName("videoavatar")[0];
            const live_title = <HTMLSpanElement>livestream_message.getElementsByClassName("videoname")[0];
            const live_label = <HTMLDivElement>user_video.getElementsByClassName("videonamelabel")[1];

            const is_me = user.id === this.getUserUUID();
            const is_live = is_me ? this.getApp().hasLiveStream() : user.livestate;

            webcam_avatar.src = avatar_url;
            webcam_name.textContent = user.name;
            webcam_label.textContent = user.name;

            if (is_live) {
                const stream_title = user.livelabel
                    ? `${user.name} — ${user.livelabel}`
                    : `${user.name} — Screen Share`;

                live_avatar.src = avatar_url;
                live_title.textContent = stream_title;
                live_label.textContent = stream_title;
                livestream_container.style.display = '';

                if (is_me || this.amIWatching(user.id)) {
                    const live_stream_media = this.getLiveStream(user.id);
                    if (is_me) {
                        livestream_video.muted = true;
                    }
                    if (livestream_video.srcObject !== live_stream_media) {
                        livestream_video.srcObject = live_stream_media;
                    }
                    if (live_stream_media) {
                        void livestream_video.play().catch(() => { });
                    }

                    livestream_container.oncontextmenu = (e) => {
                        e.preventDefault();
                        const list = this.populate_context_menu('livestream', user.id);
                        if (!is_me) {
                            list.push({
                                text: 'Stop watching',
                                callback: () => {
                                    console.log("Stop watching " + user.id);
                                    this.setWatching(user.id, false);
                                },
                                class: 'contextstopstream'
                            });
                        }
                        list.push({
                            text: 'Fullscreen',
                            callback: () => {
                                this.getApp().setFullscreenElement(livestream_video, { userid: user.id, type: FullscreenType.LIVESTREAM });
                            },
                            class: 'contextfullscreen'
                        });
                        this.getApp().show_context_menu(list, e);
                    };

                    livestream_container.onclick = null;
                    livestream_message.style.display = 'none';
                    livestream_video.style.display = '';
                    live_label.style.display = '';
                } else {
                    livestream_container.oncontextmenu = (e) => {
                        e.preventDefault();
                        const list = this.populate_context_menu('livestream', user.id);
                        list.push({
                            text: 'Watch',
                            callback: () => {
                                this.setWatching(user.id, true);
                            },
                            class: 'contextstartstream'
                        });
                        this.getApp().show_context_menu(list, e);
                    };

                    livestream_container.onclick = () => {
                        this.setWatching(user.id, true);
                    };

                    livestream_message.style.display = '';
                    livestream_video.style.display = 'none';
                    live_label.style.display = 'none';
                }
            } else {
                livestream_container.style.display = 'none';
                livestream_container.onclick = null;
                livestream_container.oncontextmenu = null;
                livestream_video.srcObject = null;
                livestream_video.style.display = 'none';
                livestream_message.style.display = 'none';
                live_label.style.display = 'none';
            }

            const show_webcam = is_me
                ? this.getApp().hasWebcam()
                : (this.remote_device_state.get(user.id)?.video ?? false);

            const stream = this.getWebcamStream(user.id);

            if (is_me) {
                const canvas = <HTMLCanvasElement>document.getElementById(this.connection_id + "-blur-" + user.id);
                if (canvas == null) {
                    throw new Error("No canvas for user");
                }

                webcam_video.muted = true;
                webcam_video.classList.add('selfie');
                webcam_no_conn.style.display = 'none';

                if (this.getApp().getSettings().getWebcamFlip()) {
                    webcam_video.style.transform = 'rotateY(180deg)';
                    canvas.style.transform = 'rotateY(180deg)';
                } else {
                    webcam_video.style.transform = '';
                    canvas.style.transform = '';
                }

                if (show_webcam) {
                    if (webcam_video.srcObject !== stream) {
                        webcam_video.srcObject = stream;
                    }
                    if (stream) {
                        void webcam_video.play().catch(() => { });
                    }
                    webcam_info.style.display = 'none';
                    webcam_label.style.display = '';

                    if (this.getApp().getSettings().getBlurUser()) {
                        webcam_video.hidden = true;
                        canvas.hidden = false;
                        webcam_video.onloadeddata = () => {
                            console.log("Attach onload for bodypix");
                            load({
                                architecture: 'MobileNetV1',
                                multiplier: 0.75,
                                outputStride: 16,
                                quantBytes: 4,
                            })
                                .then(net => this.performBodyPix(net, canvas, webcam_video))
                                .catch(err => console.log(err));
                        };
                    } else {
                        webcam_video.hidden = false;
                        canvas.hidden = true;
                    }
                } else {
                    webcam_video.srcObject = null;
                    webcam_video.hidden = true;
                    canvas.hidden = true;
                    webcam_info.style.display = '';
                    webcam_label.style.display = 'none';
                }
            } else {
                if (!stream) {
                    this.startCall(user.id);
                }
                this.updateConnectionOverlay(user.id, this.getPeerConnection(user.id));

                if (webcam_video.srcObject !== stream) {
                    webcam_video.srcObject = stream;
                }

                if (show_webcam) {
                    if (stream) {
                        void webcam_video.play().catch(() => { });
                    }
                    webcam_video.hidden = false;
                    webcam_info.style.display = 'none';
                    webcam_label.style.display = '';
                } else {
                    webcam_video.hidden = true;
                    webcam_info.style.display = '';
                    webcam_label.style.display = 'none';
                }
            }
        },
        updateConnectionOverlay(userid: UserUUID, pc?: RTCPeerConnection) {
            const vc = document.getElementById(this.connection_id + "-noconn-" + userid);
            if (!vc) return;
            const connected = pc != null && (
                pc.connectionState === "connected"
                || pc.iceConnectionState === "connected"
                || pc.iceConnectionState === "completed"
            );
            vc.style.display = connected ? "none" : "block";
        },

        startCall(userid: UserUUID) {
            if (this.user_uuid == null || this.peer_connection.has(userid)) {
                return;
            }
            if (this.user_uuid > userid) {
                this.createPeerConnection(userid);
            }
        },

        getPeerConnection(userid: UserUUID): RTCPeerConnection | undefined {
            return this.peer_connection.get(userid);
        },
        createPeerConnection(userid: UserUUID): void {
            if (!this.user_uuid) {
                throw new Error("Cannot create peers without knowing our User ID");
            }
            const peer = this.peer_connection.get(userid);
            if (this.userIsMe(userid)) {
                throw new Error("That's us.");
            }
            if (peer != undefined) {
                return;
            }
            const pc = new RTCPeerConnection({
                bundlePolicy: 'max-bundle',
                iceServers: [
                    {
                        urls: ["stun:stun2.l.google.com:19302", "stun:stun3.l.google.com:19302"]
                    }
                ]
            });
            this.local_video_transceivers.set(userid, {});

            pc.onicecandidate = (event) => {
                console.log("onicecandidate");
                if (event.candidate && event.candidate.candidate) {
                    this.send.video(event.candidate.toJSON(), userid);
                }
            };
            pc.ontrack = (event) => {
                console.log("ontrack");
                const ele = <HTMLVideoElement>document.getElementById(connection_id + '-video-' + userid);
                const ele2 = <HTMLVideoElement>document.getElementById(connection_id + '-live-' + userid);

                if (event.track.kind === 'audio') {
                    let webcam_stream = this.webcam_streams.get(userid);
                    if (!webcam_stream) {
                        webcam_stream = new MediaStream();
                        this.webcam_streams.set(userid, webcam_stream);
                    }
                    if (!webcam_stream.getAudioTracks().includes(event.track)) {
                        webcam_stream.addTrack(event.track);
                    }
                    if (ele && ele.srcObject !== webcam_stream) {
                        ele.srcObject = webcam_stream;
                    }
                    return;
                }

                if (event.track.kind === 'video') {
                    const mid = event.transceiver?.mid ?? "";
                    const role = this.remote_video_roles.get(userid)?.get(mid) ?? "main";

                    if (role === "slides") {
                        const live_stream = new MediaStream([event.track]);
                        this.live_streams.set(userid, live_stream);
                        if (ele2) {
                            ele2.srcObject = live_stream;
                        }
                    } else {
                        let webcam_stream = this.webcam_streams.get(userid);
                        if (!webcam_stream) {
                            webcam_stream = new MediaStream();
                            this.webcam_streams.set(userid, webcam_stream);
                        }
                        for (const old of webcam_stream.getVideoTracks()) {
                            webcam_stream.removeTrack(old);
                        }
                        webcam_stream.addTrack(event.track);
                        if (ele) {
                            ele.srcObject = webcam_stream;
                        }
                    }
                    this.populateRoom();
                }
            };

            pc.oniceconnectionstatechange = () => {
                console.log("oniceconnectionstatechange");
                const current = this.peer_connection.get(userid);
                if (!current) return;
                if (current.iceConnectionState === 'failed') {
                    this.restartStream(userid);
                } else if (current.iceConnectionState === 'connected' || current.iceConnectionState === 'completed') {
                    void this.replacePeerMedia(userid);
                }
                this.updateConnectionOverlay(userid, current);

            };

            pc.onconnectionstatechange = () => {
                console.log("onconnectionstatechange");
                if (pc.connectionState === 'failed') {
                    this.restartStream(userid);
                }
                this.updateConnectionOverlay(userid, pc);
            };

            pc.onnegotiationneeded = () => {
                if (pc.signalingState !== "stable") {
                    return;
                }
                console.log("onnegotiationneeded ");
                if (this.user_uuid && this.user_uuid < userid) {
                    return;
                }
                pc.createOffer()
                    .then((offer) => pc.setLocalDescription(offer))
                    .then(() => {
                        if (!pc.localDescription?.sdp) return;
                        const tagged_sdp = stamp_video_content_by_mid(
                            pc.localDescription.sdp,
                            this.get_local_video_roles_by_mid(userid, pc)
                        );
                        this.send.video({ type: "offer", sdp: tagged_sdp }, userid);
                    })
                    .catch((e) => console.log("Failed to offer call " + e));
            };

            this.peer_connection.set(userid, pc);

            if (this.user_uuid > userid) {
                pc.addTransceiver("audio", { direction: "sendrecv" });
                void this.replacePeerMedia(userid);
            }
        },
        get_local_video_roles_by_mid(userid: UserUUID, pc: RTCPeerConnection): Map<string, MediaContentRole> {
            const roles = new Map<string, MediaContentRole>();
            const slots = this.local_video_transceivers.get(userid);
            const remote_roles = this.remote_video_roles.get(userid);

            for (const tr of pc.getTransceivers()) {
                const mid = tr.mid;
                if (!mid) continue;
                if (slots?.slides === tr) {
                    roles.set(mid, "slides");
                } else if (slots?.main === tr) {
                    roles.set(mid, "main");
                } else if (remote_roles?.has(mid)) {
                    roles.set(mid, remote_roles.get(mid)!);
                }
            }
            return roles;
        },
        async ensureImpoliteVideoTransceiver(userid: UserUUID, role: MediaContentRole, remote_requested: boolean) {
            const pc = this.peer_connection.get(userid);
            if (!pc || !this.user_uuid || this.user_uuid < userid) return;

            const slots = this.local_video_transceivers.get(userid) ?? {};
            this.local_video_transceivers.set(userid, slots);

            let tr = slots[role];
            if (role === "slides") {
                console.log("[slides-ts] ensureImpoliteVideoTransceiver:", {
                    user: userid.slice(0, 8),
                    remote_requested,
                    hasExistingTr: Boolean(tr),
                    trState: tr ? { mid: tr.mid, direction: tr.direction, currentDirection: tr.currentDirection, senderTrack: tr.sender.track?.id ?? null } : null,
                    hasLiveStream: this.getApp().hasLiveStream(),
                    watchingMe: this.isWatchingMe(userid),
                });
            }

            if (tr && tr.direction !== "stopped") {
                const remote_active = remote_requested
                    || tr.currentDirection === "sendrecv"
                    || tr.currentDirection === "recvonly";
                const local_active = tr.sender.track != null;
                const next_dir: RTCRtpTransceiverDirection = (local_active || remote_active) ? "sendrecv" : "inactive";
                if (tr.direction !== next_dir) {
                    tr.direction = next_dir;
                } else if (remote_requested && pc.signalingState === "stable") {
                    pc.createOffer()
                        .then((offer) => pc.setLocalDescription(offer))
                        .then(() => {
                            if (!pc.localDescription?.sdp) return;
                            const tagged_sdp = stamp_video_content_by_mid(
                                pc.localDescription.sdp,
                                this.get_local_video_roles_by_mid(userid, pc)
                            );
                            this.send.video({ type: "offer", sdp: tagged_sdp }, userid);
                        })
                        .catch((e) => console.log("Renegotiation offer failed: " + e));
                }
                return;
            }

            const live_stream = this.getApp().getLocalLiveStream();
            const initial_track = (role === "slides"
                && this.getApp().hasLiveStream()
                && live_stream
                && this.isWatchingMe(userid))
                ? (live_stream.getVideoTracks()[0] ?? null)
                : null;

            tr = initial_track
                ? pc.addTransceiver(initial_track, { direction: "sendrecv" })
                : pc.addTransceiver("video", { direction: "sendrecv" });
            slots[role] = tr;

            if (role === "slides") {
                console.log("[slides-ts] created slides transceiver:", {
                    user: userid.slice(0, 8),
                    mid: tr.mid,
                    direction: tr.direction,
                    senderTrack: tr.sender.track ? { id: tr.sender.track.id, enabled: tr.sender.track.enabled, readyState: tr.sender.track.readyState } : null,
                });
            }

            return this.replacePeerMedia(userid);
        },
        restartStream(userid: UserUUID) {
            this.cleanupStream(userid);// Have you tried turning it off and on again
            if (this.user_uuid && this.user_uuid > userid) {
                this.createPeerConnection(userid);
            }
        },
        updateDeviceState() {
            if (this.getCurrentVoiceRoom != null) {
                this.send.chatdev(this.getApp().hasMic(), this.getApp().hasWebcam());
                void this.replaceAllPeerMedia();
            }
        },
        updateRemoteDeviceState(userid: UserUUID, has_video: boolean, has_audio: boolean) {
            this.remote_device_state.set(userid, { audio: has_audio, video: has_video });

            const no_video_img = <HTMLImageElement>document.getElementById(this.connection_id + "-novideo-" + userid);
            if (no_video_img) {
                no_video_img.style.display = has_video ? "none" : "flex";
            }
            const no_audio_img = <HTMLImageElement>document.getElementById(this.connection_id + "-noaudio-" + userid);
            if (no_audio_img) {
                no_audio_img.style.display = has_audio ? "none" : "flex";
            }

            const user = this.getUserByUUID(userid);
            if (user && this.getCurrentVoiceRoom()) {
                this.populateRoomVideo(user);
            }
        },
        async performBodyPix(net, canvas, video) {
            while (canvas && video && document.body.contains(canvas) && document.contains(video) && this.getApp().getLocalWebcamStream != null) {
                const segm = await net.segmentPerson(video);
                drawBokehEffect(
                    canvas,
                    video,
                    segm,
                    5,
                    3,
                    false
                );
            }
            console.log("Stopped blur thread");
        },
        isInVoiceRoom(voice_room: RoomUUID) {
            return this.current_voice == voice_room;
        },
        userIsMe(user: UserUUID | null) {
            if (user == null) {
                return false;
            }
            return user == this.user_uuid;
        },
        closeConnections() {
            for (const pc of this.peer_connection.values()) {
                pc.close();
            }
            this.peer_connection.clear();
            this.webcam_streams.clear();
            this.live_streams.clear();
            this.i_am_watching = [];
            this.watching_me = [];
            this.el.voice_view.innerHTML = "";
        },
        setCurrentVoiceRoom(room: RoomUUID | null) {
            if (this.current_voice && (!room || room != this.current_voice)) {
                this.closeConnections();
            }
            this.current_voice = room;
        },
        popup_change_message(message) {
            if (message.idx && message.roomid) {
                const form = document.createElement('form');
                const input = document.createElement('textarea');
                const submit = document.createElement('input')
                input.value = message.text;
                submit.type = 'submit';
                submit.value = 'Change message';
                form.onsubmit = (e) => {
                    e.preventDefault();
                    if (!message.idx) {
                        return;
                    }
                    message.text = input.value;
                    this.send.update_message(
                        { text: message.text, roomid: message.roomid, idx: message.idx }
                    );
                    this.getApp().hideCustom();
                    return false;
                }
                form.appendChild(input);
                form.appendChild(submit);
                this.getApp().showCustom(form);
            } else {
                console.log("Details missing - can't edit");
            }
        },
        hangUp() {
            this.send.leave_room();

            this.current_voice = null;
            this.closeConnections();
        },
        showCustomWindow(custom_window: v1_shared_custom_window) {
            if (this.custom_window_mgr) {
                this.custom_window_mgr.present(custom_window);
            }
        },
        closeCustomWindow(windowid: string) {
            if (this.custom_window_mgr) {
                this.custom_window_mgr.close(windowid);
            }
        },

        bind_message_context_menu(target: HTMLElement, message: v1_shared_message_real): void {
            target.oncontextmenu = (e: MouseEvent) => {
                e.preventDefault();
                if (message.text === '*Message Removed*' || message.idx === null) {
                    return;
                }
                const msg_idx = message.idx;
                const value_id = `${message.roomid}:${msg_idx}`;
                const list = this.populate_context_menu('message', value_id);

                if (message.userid === this.getUserUUID() || this.has_perm('changeMessage')) {
                    list.push({
                        text: 'Edit Message',
                        callback: () => {
                            this.popup_change_message(message);
                        },
                        class: 'contexteditmessage',
                    });
                }
                if (message.userid === this.getUserUUID() || this.has_perm('removeMessage')) {
                    list.push({
                        text: 'Delete Message',
                        callback: () => {
                            this.send.remove_message(message.roomid, msg_idx);
                        },
                        class: 'contextremovemessage',
                    });
                }
                if (list.length > 0) {
                    this.getApp().show_context_menu(list, e);
                }
            };
        },


        populate_context_menu(type: v1_shared_context_type, id: string): ContextMenuItem[] {
            const list: ContextMenuItem[] = [];
            const sources: { ctx: v1_shared_context_type; items: ContextMenu[] }[] = [];

            if (type === 'textroom' || type === 'voiceroom') {
                sources.push({ ctx: 'room', items: this.context_menus.get('room') ?? [] });
            }
            sources.push({ ctx: type, items: this.context_menus.get(type) ?? [] });

            for (const source of sources) {
                for (const option of source.items) {
                    if (option.permissionRequired !== '' && !this.has_perm(option.permissionRequired)) {
                        continue;
                    }
                    list.push({
                        text: option.label,
                        class: '',
                        callback: () => {
                            this.send.contextoption(source.ctx, option.option, id);
                        },
                    });
                }
            }
            return list;
        }, has_perm(perm: string): boolean {
            return this.user_permissions.indexOf(perm) > -1;
        },
        get_or_reconstitute(id, template, values) {
            values.client = this.connection_id;
            return this.getApp().get_or_reconstitute(id, template, values);
        },
        reconstitute(input: string, values): HTMLElement {
            values.client = this.connection_id;
            return this.getApp().reconstitute(input, values);
        },
        updateAutocomplete(userlist: v1_shared_user[] | null) {
            let count = 0;
            const ac = document.getElementById('autocomplete')
            if (ac == null) {
                return;
            }
            if (userlist == null) {
                this.el.text_auto_complete.style.display = 'none';
                ac.textContent = '';
                return;
            }
            this.el.text_auto_complete.style.display = '';
            this.el.text_auto_complete.innerHTML = '';
            for (const user of userlist) {
                const selected = (count == this.autocompleteselection) ? "selected" : "";
                const complete = this.get_or_reconstitute(connection_id + "-complete-" + user.id, client_template_text_complete, { selected, userid: user.id, username: user.name, src: "" + user.avatar });
                complete.onclick = () => {
                    this.autocomplete(user.id);
                }
                this.el.text_auto_complete.appendChild(complete);
                count++;
            }
        },
        autocomplete(userid: UserUUID | null) {
            if (this.autocompleteing && this.autocompletestart != null) {
                if (this.el.text_input == null) {
                    return;
                }
                if (!this.el.text_input.selectionStart) {
                    return;
                }
                const so_far = this.el.text_input.value.substring(this.autocompletestart, this.el.text_input.selectionStart);
                const user_list = this.getUsersByPartialName(so_far);
                const user = userid != null ? this.getUserByUUID(userid) : user_list[this.autocompleteselection];
                if (user == null) {
                    return;
                }
                this.autocompleteing = false;
                let text = this.el.text_input.value;
                let endtext = text.substring(this.el.text_input.selectionStart, text.length);
                if (endtext.length < 1) {
                    endtext = " ";
                }
                text = text.substring(0, this.autocompletestart) + user.name + endtext;
                this.cached_tags.push(user.id);
                this.el.text_input.value = text;
                this.el.text_input.selectionEnd = this.el.text_input.selectionStart = text.length;
                this.updateAutocomplete(null);
            }

        },
        get_connection_id() {
            return this.connection_id;
        },
        init() {
            rebuttal.custom_window_mgr = create_custom_window_manager(this);
            if (credentials.invite) {
                this.showSignUp();
            } else {
                this.showLogin();
            }
            // Add callback to cancel sending attachment
            this.el.dnd_cancel.onclick = () => { this.cached_file_upload = null; this.populateRoom(); };

            // Callback to scroller moved
            const scroller = this.el.text_chat_scroller;
            new ResizeObserver(entries => {
                entries.forEach(() => {
                    if (scroller.clientHeight === 0) { return; }
                    console.log("Setting scroll to " + this.last_chat_y_pos);
                    this.skip_scroll_calc = true;
                    scroller.scrollTo(0, scroller.scrollHeight - this.last_chat_y_pos - scroller.clientHeight);
                    this.skip_scroll_calc = false;
                })
            }).observe(this.el.text_chat_scroller);

            scroller.onscroll = () => {
                if (this.skip_scroll_calc) { return; } // Used to skip code running scrollTo
                this.last_chat_y_pos = scroller.scrollHeight - (scroller.scrollTop + scroller.clientHeight);
            }

            const server_icon = <HTMLImageElement>this.reconstitute(app_template_server_icon, {});
            server_icon.onclick = () => { this.app.setActiveTab(this.connection_id) };
            this.app.addTab(server_icon);
            server_icon.onclick = () => {
                this.getApp().setActiveTab(this.connection_id);
            }

            // Callback for create-room
            this.el.add_room_button.onclick = () => {
                this.el.add_room_popup.style.display = '';
                this.el.popup_container.style.display = '';
            };

            // Callback for create-user-invite
            this.el.add_user_button.onclick = () => {
                this.el.invite_popup.style.display = '';
                this.el.popup_container.style.display = '';
            };
            this.el.popup_close.onclick = () => { this.hidePopups() };
            // Hide all Popups now
            this.hidePopups();
            // Callback to scroller reached top
            new IntersectionObserver((entries) => {
                entries.forEach(entry => {
                    if (entry.intersectionRatio > 0) {
                        this.loadMoreText();
                    }
                });
            }, { root: scroller }).observe(this.el.load_more_text);
            /* Helper to clear form */
            const clear_room_form = () => {
                this.el.add_room_name.value = "";
                this.el.add_room_position.value = "0";
                this.el.add_room_popup.style.display = 'none';
            }
            /* Create room */
            this.el.add_room_popup.onsubmit = (e) => {
                e.preventDefault();
                const name = this.el.add_room_name.value;
                const type = this.el.add_room_type.value;
                if (type != "voice" && type != "text") {
                    return;
                }
                try {
                    const position = parseInt(this.el.add_room_position.value);
                    if (name.length > 0 && type.length > 0) {
                        clear_room_form();
                        this.hidePopups();
                        this.send.create_room(name, type, position);
                    }
                } catch (_err) {
                    return;
                }
            }
            /* Create invite */
            this.el.invite_popup.onsubmit = (event) => {
                event.preventDefault();
                this.send.invite(this.el.invite_user_groups.value);
            }
            /* Use invite to create account */
            this.el.signup_form.onsubmit = (event) => {
                event.preventDefault();
                if (!this.invite) {
                    this.el.signup_reply.textContent = "Invalid invite code";
                    return;
                }
                if (this.el.signup_pass1.value == this.el.signup_pass2.value && this.el.signup_pass1.value.length >= 7) {
                    this.username = this.el.login_name.value = this.el.signup_name.value;
                    this.password = this.el.login_password.value = this.el.signup_pass1.value;
                    const friendly_name = this.el.signup_friendly_name.value;
                    if (friendly_name.length > 3 && friendly_name.match(/^[a-zA-Z0-9-_ ]+$/)) {
                        this.send.signup(this.invite, friendly_name, this.username, this.password);
                    } else {
                        this.el.signup_reply.textContent = "Friendly name must be at least 3 characters long and /a-zA-Z0-9-_ /";
                    }
                } else {
                    this.el.signup_reply.textContent = "Passwords must match and be at least 7 characters long.";
                }
            }
            /* Login */
            this.el.login_form.onsubmit = (event) => {
                event.preventDefault();
                this.username = this.el.login_name.value;
                this.password = this.el.login_password.value;
                console.log("Logging in : " + this.username);
                this.send.login(this.username, this.password, 'v1');
            };
            // Callback to send message
            this.el.text_input.oninput = (event: Event) => {
                console.log(event);
                const ievent = event as InputEvent;
                if (ievent.target == null) { return; }

                // We've written an @ and not already autocompleteing
                if ((!this.autocompleteing) && ievent.inputType === 'insertText' && ievent.data === '@') {
                    this.autocompleteing = true;
                    this.autocompletestart = this.el.text_input.selectionStart;
                    this.autocompleteselection = 0;
                    return;
                }
                // We've moved before the @. Stop autocompleteing
                if (this.el.text_input.selectionStart != null && this.autocompletestart && this.el.text_input.selectionStart < this.autocompletestart) {
                    this.autocompleteing = false;
                    this.autocompletestart = 0;
                    this.autocompleteselection = 0;
                    return;
                }
                // We're currently autocompleteing
                if (this.autocompleteing && this.autocompletestart && this.el.text_input.selectionStart != null) {
                    console.log("Caret : " + this.el.text_input.selectionStart + " End : " + this.el.text_input.value.length);
                    const so_far = this.el.text_input.value.substring(this.autocompletestart, this.el.text_input.selectionStart);
                    console.log(so_far);
                    const user_list = this.getUsersByPartialName(so_far);
                    console.log(user_list);
                    this.updateAutocomplete(user_list);
                }
            }
            this.el.text_input.onkeydown = (event) => {
                if (this.autocompleteing && this.autocompletestart && this.el.text_input.selectionStart != null) {
                    const so_far = this.el.text_input.value.substring(this.autocompletestart, this.el.text_input.selectionStart - 1);
                    const user_list = this.getUsersByPartialName(so_far);
                    if (event.key === ' ' || event.key === 'Enter' || event.key === 'Tab') {
                        this.autocomplete(null);
                        return false;
                    }
                    if (event.key == 'ArrowUp') {
                        if (this.autocompleteselection > 0) {
                            this.autocompleteselection--;
                        }
                        this.updateAutocomplete(user_list);
                        return false;
                    }
                    if (event.key == 'ArrowDown') {
                        if (this.autocompleteselection < (user_list.length - 1)) {
                            this.autocompleteselection++;
                        }
                        this.updateAutocomplete(user_list);
                        return false;
                    }
                    if (event.key == 'Escape') {
                        this.autocompleteselection = 0;
                        this.autocompleteing = false;
                        this.autocompletestart = 0;
                        this.updateAutocomplete(null);
                        return false;
                    }
                }

                if (event.key === "Enter") {
                    if (event.shiftKey) {
                        return true;
                    }
                    event.preventDefault();
                    this.send_message();
                    return false;
                }
            }
            this.el.text_input_form.onsubmit = (event) => {
                if (event) { event.preventDefault(); }
                this.send_message();
                return false;
            };
            this.el.dnd.style.display = 'none';
            this.connect();
        },
        send_message() {
            const text = this.el.text_input.value;

            if (this.cached_file_upload) {
                const reader = new FileReader();
                reader.onload = (event) => {
                    if (!this.cached_file_upload) {
                        return;
                    }
                    if (event.target) {
                        const result = event.target.result as string;
                        const split = result.split(',');
                        this.send.message_with_upload(
                            rebuttal.getCurrentView()!.id,
                            {
                                text,
                                tags: rebuttal.cached_tags,
                                url: null
                            },
                            "upload",
                            split[1]
                        );

                    }
                };
                reader.readAsDataURL(this.cached_file_upload);
            } else {
                this.send.message(this.getCurrentView()!.id,
                    {
                        text,
                        tags: this.cached_tags,
                        url: null
                    }
                );
            }
            rebuttal.el.text_input.value = '';
            rebuttal.cached_tags = [];
            rebuttal.cached_file_upload = null;
            rebuttal.populateRoom();
            rebuttal.el.text_input.focus();
        },
    };

    rebuttal.init();
    return rebuttal;
}