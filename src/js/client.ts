// Instance of types.ts RebuttalClient
import { handle_message } from './protocol';
import { create_sender } from './sender';
import {
    ServerState,
    type RebuttalClientInternal,
    type RebuttalApp, FullscreenType,
    type ClientCredentials,
    type MediaContentRole,
} from './types.ts';
import client_template from '../templates/client.html';
import client_template_text_segment from '../templates/client-text-segment.html';
import client_template_text_message from '../templates/client-text-message.html';
import client_template_video from '../templates/client-video.html';
import client_template_text_complete from '../templates/client-text-autocomplete.html';
import client_template_room_selector from '../templates/client-room-selector.html';
import client_template_user_selector from '../templates/client-user-selector.html';
import client_template_lobby from '../templates/voice-lobby.html';
import client_template_lobby_user from '../templates/voice-lobby-user.html';
import client_template_attachment_image from '../templates/client-attachment-image.html';
import app_template_server_icon from '../templates/app_server_icon.html';
import { drawBokehEffect, load } from '@tensorflow-models/body-pix';
import * as tf from '@tensorflow/tfjs';
import { v4 as uuidv4 } from 'uuid';
import type { ConnUUID, v0_shared_device } from 'rebuttal-protocol/iface/v0/shared.iface';
import type {
    v1_shared_context_menu_collection,
    RoomUUID,
    UserUUID,
    v1_shared_message_real,
    v1_shared_room,
    v1_shared_user,
    v1_shared_custom_window,
    v1_shared_groups_list,
    v1_shared_device_metadata,
    v1_shared_upload,
    v1_shared_server_config,
    v1_shared_message_reference,
    v1_shared_reacts,
    PeerUUID,
} from 'rebuttal-protocol/iface/v1/shared.iface';
import { stamp_video_content_by_mid } from './sdp_content';
import { create_window_manager, type WindowManager } from './windows';
import {
    bind_livestream_context_menu,
    bind_message_context_menu,
    bind_textroom_context_menu,
    bind_user_context_menu,
    bind_voiceroom_context_menu,
} from './context_menus';
import { refresh_server_settings_ui } from './server_settings_ui';
import { detect_device_descriptor, load_or_create_conn_uuid, resolve_asset_url, summarize_top_reacts } from './client_helpers.ts';
import { create_inline_audio_player, format_media_duration } from './audio_player.ts';
import { start_voice_note_recording } from './voice_recorder.ts';
console.log('Using TensorFlow backend: ', tf.getBackend());
export function create_client(connection_id: ConnUUID, app: RebuttalApp, hostname: URL, credentials: ClientCredentials) {
    const initial_conn_uuid = load_or_create_conn_uuid(hostname.origin, credentials.conn_uuid);
    const initial_device = credentials.device ?? detect_device_descriptor(app.is_running_in_electron());
    let reconnect_time = 500;
    // Create room HTML.
    const app_window = document.getElementById("appWindow");
    const client_html = app.reconstitute(client_template, { client: connection_id })
    if (app_window != null) {
        app_window.innerHTML = app_window.innerHTML + client_html.innerHTML;
    }

    const login_go_signup = <HTMLSpanElement>document.getElementById(connection_id + "-login-go-signup");
    const login_form = <HTMLFormElement>document.getElementById(connection_id + "-login-form");
    const login_view = <HTMLDivElement>document.getElementById(connection_id + "-login-view");
    const login_desc = <HTMLParagraphElement>document.getElementById(connection_id + "-login-desc");
    const login_name = <HTMLInputElement>document.getElementById(connection_id + "-login-name");
    const login_password = <HTMLInputElement>document.getElementById(connection_id + "-login-pass");
    const login_image = <HTMLImageElement>document.getElementById(connection_id + "-login-img");
    const login_reply = <HTMLParagraphElement>document.getElementById(connection_id + "-login-reply");
    const login_disconnected = <HTMLImageElement>document.getElementById(connection_id + "-login-disconnected");
    const login_twofa = <HTMLInputElement>document.getElementById(connection_id + "-login-2fa-code");
    const login_twofa_label = <HTMLLabelElement>document.getElementById(connection_id + "-login-2fa-label");

    const signup_go_login = <HTMLSpanElement>document.getElementById(connection_id + "-signup-go-login");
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
    const scroll_bottom_btn = <HTMLButtonElement>document.getElementById(connection_id + "-scroll-bottom-btn");
    const text_input = <HTMLInputElement>document.getElementById(connection_id + "-text-input");
    const text_input_form = <HTMLFormElement>document.getElementById(connection_id + "-text-input-form");
    const text_send_btn = <HTMLInputElement>document.getElementById(connection_id + "-text-send-btn");
    const pending_spinner = <HTMLSpanElement>document.getElementById(connection_id + "-pending-spinner");
    const voice_record_btn = <HTMLButtonElement>document.getElementById(connection_id + "-voice-record-btn");
    const voice_record_bar = <HTMLDivElement>document.getElementById(connection_id + "-voice-record-bar");
    const voice_record_cancel = <HTMLButtonElement>document.getElementById(connection_id + "-voice-record-cancel");
    const voice_record_timer = <HTMLSpanElement>document.getElementById(connection_id + "-voice-record-timer");
    const text_drag_and_drop_outer = <HTMLDivElement>document.getElementById(connection_id + "-drag-and-drop-outer");
    const text_drag_and_drop = <HTMLDivElement>document.getElementById(connection_id + "-drag-and-drop");
    const text_drag_and_drop_cancel = <HTMLDivElement>document.getElementById(connection_id + "-drag-and-drop-cancel");
    const reply_queue = <HTMLDivElement>document.getElementById(connection_id + "-reply-queue");
    const text_auto_complete = <HTMLDivElement>document.getElementById(connection_id + "-autocomplete");
    const load_more_text = <HTMLDivElement>document.getElementById(connection_id + "-load-more-text");

    const add_room_button = <HTMLButtonElement>document.getElementById(connection_id + "-room-add");
    const add_private_room_button = <HTMLButtonElement>document.getElementById(connection_id + "-private-room-add");
    const add_user_button = <HTMLButtonElement>document.getElementById(connection_id + "-user-add");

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
    const room_drawer = <HTMLDivElement>document.getElementById(connection_id + "-room-drawer");
    const user_drawer = <HTMLDivElement>document.getElementById(connection_id + "-user-drawer");
    const room_drawer_toggle = <HTMLButtonElement>document.getElementById(connection_id + "-room-drawer-toggle");
    const user_drawer_toggle = <HTMLButtonElement>document.getElementById(connection_id + "-user-drawer-toggle");
    const drawer_backdrop = <HTMLDivElement>document.getElementById(connection_id + "-drawer-backdrop");

    const rebuttal: RebuttalClientInternal = {
        app,
        ws: null,
        user_list: [],
        room_list: [],
        messages: new Map(),
        seen_state: new Map(),
        last_sent_seen: new Map(),
        last_user_activity_at: Date.now(),
        pending_messages: new Map(),
        active_upload_count: 0,
        pending_private_rooms: new Map(),
        pending_jump_ref: null,
        admin_private_rooms: [],
        current_view: null,
        current_voice: null,
        connection_id,
        context_menus: new Map(),
        send: create_sender(),
        popups: {},
        state: ServerState.NO_CONNECTION,
        server_image_url: "",
        server_name: "",
        server_motd: "",
        session_conn_uuid: initial_conn_uuid,
        device_descriptor: initial_device,
        pending_auth_action: null,
        two_factor_enabled: false,
        pending_two_factor_secret: null,
        pending_two_factor_uri: null,
        devices: [],
        uploads: [],
        server_config: null,
        user_uuid: null,
        peer_id: null,
        user_friendly_name: "",
        user_email: "",
        user_permissions: [],
        server_groups: {},

        i_am_watching: [],
        watching_me: [],
        last_chat_y_pos: 0,
        following_bottom: true,
        cached_file_uploads: [],
        active_voice_recording: null,
        peer_connection: new Map(),
        cached_tags: [],
        cached_replies: [],
        autocompleteing: false,
        autocompletestart: null,
        autocompleteselection: 0,
        live_streams: new Map(),
        webcam_streams: new Map(),
        window_mgr: null,
        hostname,
        username: credentials.username,
        password: credentials.password,
        autoconnect: credentials.autoconnect,
        invite: credentials.invite,
        skip_scroll_calc: false,
        pending_calls: new Set<PeerUUID>(),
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
            text_send_btn,
            pending_spinner,
            voice_record_btn,
            voice_record_bar,
            voice_record_cancel,
            voice_record_timer,
            voice_view,
            login_go_signup,
            login_form,
            login_view,
            login_name,
            login_password,
            login_image,
            login_desc,
            login_reply,
            login_disconnected,
            login_twofa,
            login_twofa_label,
            text_chat_scroller,
            scroll_bottom_btn,
            text_input_form,
            text_auto_complete,
            dnd: text_drag_and_drop,
            dnd_outer: text_drag_and_drop_outer,
            dnd_cancel: text_drag_and_drop_cancel,
            reply_queue,
            add_room_button,
            add_private_room_button,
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
            signup_go_login,
            add_room_popup,
            add_room_name,
            add_room_type,
            add_room_position,
            add_user_popup,
            add_user_name,
            add_user_email,
            add_user_group,
            room_drawer,
            user_drawer,
            room_drawer_toggle,
            user_drawer_toggle,
            drawer_backdrop,
        },
        show_sign_up() {
            this.hide_popups();
            this.el.login_view.style.display = "none";
            this.el.core_view.style.display = "none";
            this.el.signup_view.style.display = '';
        },
        show_app() {
            this.el.core_view.style.display = "";
            this.el.login_view.style.display = "none";
            this.el.signup_view.style.display = 'none';
        },
        show_login() {
            this.hide_popups();

            this.el.core_view.style.display = "none";
            this.el.login_view.style.display = "";
            this.el.signup_view.style.display = 'none';

            this.el.login_twofa.style.display = 'none';
            this.el.login_twofa_label.style.display = 'none';
        },
        show_login_two_factor() {
            this.hide_popups();

            this.el.core_view.style.display = "none";
            this.el.login_view.style.display = "";
            this.el.signup_view.style.display = 'none';

            this.el.login_twofa.style.display = 'block';
            this.el.login_twofa_label.style.display = 'block';
        },
        clear_errors() {
            this.el.login_reply.textContent = '';
            this.el.signup_reply.textContent = '';
        },
        add_error(message: string) {
            const existing = this.el.signup_reply.textContent
                ? this.el.signup_reply.textContent.split("\n")
                : [];
            const updated = [...existing, message].slice(-2).join("\n");

            this.el.login_reply.textContent = this.el.signup_reply.textContent = updated;
        },
        set_user_uuid(userid: UserUUID) {
            this.user_uuid = userid;
        },
        set_user_list(userlist: v1_shared_user[]) {
            this.user_list = userlist;
            this.populate_user_list();
        },
        get_app: function (): RebuttalApp {
            return app;
        },
        get_state: function (): ServerState {
            return this.state;
        },
        get_server_image: function (): string {
            return this.server_image_url;
        },
        set_server_image(img_url: string): void {
            this.server_image_url = img_url;
            this.el.login_image.src = img_url;
            this.el.signup_image.src = img_url;
        },
        get_server_name: function (): string {
            return this.server_name;
        },
        set_server_name(name: string): void {
            this.server_name = name;
        },
        get_server_motd: function (): string {
            return this.server_motd;
        },
        set_server_motd(motd: string): void {
            this.server_motd = motd;
            this.el.login_desc.textContent = motd;
            this.el.signup_desc.textContent = motd;
        },
        get_server_url: function (): URL {
            return this.hostname;
        },
        get_session_conn_uuid(): ConnUUID {
            return this.session_conn_uuid;
        },
        rotate_session_conn_uuid(): ConnUUID {
            const next = uuidv4();
            this.session_conn_uuid = next;
            try {
                window.localStorage.setItem(`rebuttal_conn_uuid_${this.hostname.origin}`, next);
            } catch {

                // ignore storage errors
            }
            return next;
        },

        get_device_descriptor(): v0_shared_device {
            return this.device_descriptor;
        },
        get_two_factor_enabled(): boolean {
            return this.two_factor_enabled;
        },
        set_two_factor_enabled(enabled: boolean): void {
            this.two_factor_enabled = enabled;
            if (enabled) {
                this.pending_two_factor_secret = null;
                this.pending_two_factor_uri = null;
            }
            refresh_server_settings_ui();
            document.dispatchEvent(new CustomEvent('rebuttal:2fa-updated', { detail: { client: this } }));
        },
        on_two_factor_setup_challenge(secret: string, otpauth_uri: string): void {
            this.pending_two_factor_secret = secret;
            this.pending_two_factor_uri = otpauth_uri;
            refresh_server_settings_ui();
            document.dispatchEvent(new CustomEvent('rebuttal:2fa-challenge', { detail: { client: this, secret, otpauth_uri } }));
        },
        get_devices(): v1_shared_device_metadata[] {
            return this.devices;
        },
        set_devices(devices: v1_shared_device_metadata[]): void {
            this.devices = devices;
            refresh_server_settings_ui();
            document.dispatchEvent(new CustomEvent('rebuttal:devices-updated', { detail: { client: this } }));
        },
        get_uploads(): v1_shared_upload[] {
            return this.uploads;
        },
        set_uploads(uploads: v1_shared_upload[]): void {
            this.uploads = uploads;
            refresh_server_settings_ui();
            document.dispatchEvent(new CustomEvent('rebuttal:uploads-updated', { detail: { client: this } }));
        },
        get_server_config(): v1_shared_server_config | null {
            return this.server_config;
        },
        set_server_config(config: v1_shared_server_config): void {
            this.server_config = config;
            refresh_server_settings_ui();
            document.dispatchEvent(new CustomEvent('rebuttal:server-config-updated', { detail: { client: this } }));
        },

        get_user_uuid: function (): UserUUID | null {
            return this.user_uuid;
        },
        get_username: function (): string {
            return this.user_friendly_name;
        },
        get_login: function (): string {
            return this.user_email;
        },
        get_user_permissions: function (): string[] {
            return this.user_permissions;
        },
        set_user_permissions(data: string[]) {
            this.user_permissions = data;
            this.update_perms();
        },
        get_context_menu_permissions(): string[] {
            const perms = new Set<string>();
            for (const items of this.context_menus.values()) {
                for (const item of items) {
                    if (item.permission_required && item.permission_required.length > 0) {
                        perms.add(item.permission_required);
                    }
                }
            }
            return [...perms];
        },
        update_perms() {
            this.el.add_room_button.style.display = this.has_perm("createRoom") ? '' : 'none';
            this.el.add_private_room_button.style.display = this.has_perm("createPrivateRoom") ? '' : 'none';
            this.el.add_user_button.style.display = this.has_perm("inviteUserAny") ? '' : 'none';
            refresh_server_settings_ui();
        },
        get_server_groups(): v1_shared_groups_list {
            return this.server_groups;
        },
        set_server_groups(groups: v1_shared_groups_list) {
            this.server_groups = groups;

            this.el.invite_user_groups.replaceChildren();
            for (const group_name of Object.keys(groups)) {
                const option = this.reconstitute("<option value='{{value}}'>{{value}}</option>", { value: group_name });
                this.el.invite_user_groups.appendChild(option);
            }
            refresh_server_settings_ui();

        },

        on_invite_code(invite_code: string) {
            const url = this.get_server_url();
            const invite_url = `https://${url.hostname}${url.port ? ':' + url.port : ''}/?invite=${invite_code}`;
            this.window_mgr?.set_invite_result(invite_url);
        },
        get_room(roomid: RoomUUID): v1_shared_room | null {
            for (const room of this.room_list) {
                if (room.id == roomid) {
                    return room;
                }
            }
            return null;
        },
        get_room_list: function (): v1_shared_room[] {
            return this.room_list;
        },
        set_room_list: function (roomlist: v1_shared_room[]) {
            this.room_list = roomlist;
            this.populate_room_list();
            this.populate_room();
        },
        get_user_list: function (): v1_shared_user[] {
            return this.user_list;
        },
        update_room_message_segment: function (roomid: RoomUUID, idx: number, messages: v1_shared_message_real[]) {
            if (!this.messages.has(roomid)) {
                this.messages.set(roomid, new Map());
            }
            const room = this.messages.get(roomid);
            if (room != undefined) {
                room.set(idx, messages);
                if (roomid == this.current_view) {
                    this.el.load_more_text.textContent = "";
                    this.populate_room();

                    if (this.pending_jump_ref && this.pending_jump_ref.room_id === roomid) {
                        const target_ref = this.pending_jump_ref;
                        const found_in_segment = messages.some((m) => m.ref.idx === target_ref.idx);
                        if (found_in_segment || this.find_cached_message(target_ref) !== null) {
                            this.pending_jump_ref = null;
                            requestAnimationFrame(() => {
                                this.jump_to_message(target_ref);
                            });
                        } else if (idx > 0) {
                            this.el.load_more_text.textContent = "Loading referenced message...";
                            this.send.get_messages(roomid, idx - 1);
                        } else {
                            /* Reached segment 0 without finding the message */
                            this.pending_jump_ref = null;
                        }
                    }
                }

            }
        },
        set_context_menus(new_menus: v1_shared_context_menu_collection): void {
            this.context_menus.clear();
            this.context_menus.set('user', new_menus.user ?? []);
            this.context_menus.set('text_room', new_menus.text_room ?? []);
            this.context_menus.set('voice_room', new_menus.voice_room ?? []);
            this.context_menus.set('private_text_room', new_menus.private_text_room ?? []);
            this.context_menus.set('private_voice_room', new_menus.private_voice_room ?? []);
            this.context_menus.set('message', new_menus.message ?? []);
        },


        get_current_view: function (): v1_shared_room | null {
            if (this.current_view != null) {
                for (const room of this.room_list) {
                    if (room.id == this.current_view) {
                        return room;
                    }
                }
            }
            return null;
        },
        get_current_view_uuid: function (): RoomUUID | null {
            return this.current_view;
        },
        set_following_bottom(following: boolean, smooth = false): void {
            this.following_bottom = following;
            if (this.el.scroll_bottom_btn) {
                this.el.scroll_bottom_btn.style.display = following ? 'none' : 'flex';
            }
            if (following) {
                this.last_chat_y_pos = 0;
                this.el.text_chat_scroller.scrollTo({
                    top: this.el.text_chat_scroller.scrollHeight,
                    behavior: smooth ? 'smooth' : 'auto',
                });
            }
        },
        set_current_view(roomid: RoomUUID, follow_bottom = true): void {
            const room = this.get_room(roomid);
            if (room != null) {
                if (this.is_portrait_aspect()) {
                    this.close_drawers();
                }
                this.last_user_activity_at = Date.now();
                const view_changed = this.current_view !== roomid;
                this.current_view = roomid;
                if (view_changed) {
                    if (this.pending_jump_ref && this.pending_jump_ref.room_id !== roomid) {
                        this.pending_jump_ref = null;
                    }
                    this.el.load_more_text.textContent = "";
                    this.el.text_chat_scroller.replaceChildren(this.el.load_more_text);
                    this.set_following_bottom(follow_bottom, false);
                }
                if (room.type === 'text') {
                    this.send.get_messages(roomid);
                }
                this.populate_room_list();
                this.populate_room();
            }
        },
        get_current_voice_room: function (): v1_shared_room | null {
            if (this.current_voice != null) {
                for (const room of this.room_list) {
                    if (room.id == this.current_voice) {
                        return room;
                    }
                }
            }
            return null;
        },
        hide_popups: function (): void {
            this.el.invite_popup.style.display = 'none';
            this.el.popup_container.style.display = 'none';
            this.el.add_user_popup.style.display = 'none';
            this.el.add_room_popup.style.display = 'none';
        },
        is_showing_popup: function (): boolean {
            throw new Error('Function not implemented.');
        },
        get_users_by_partial_name: function (bit: string): v1_shared_user[] {
            const ret: v1_shared_user[] = [];
            for (const user of this.user_list) {
                if (user.name.toLowerCase().indexOf(bit.toLowerCase()) == 0) {
                    ret.push(user);
                }
            };
            return ret;
        },
        load_more_text: function () {
            if (this.current_view == null) {
                return;
            }
            if (!this.messages.has(this.current_view)) {
                console.log("We currently have no room.");
                return;
            }
            const segment = this.get_earliest_text_segment(this.current_view);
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
            if (!app.is_running_in_electron()) {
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
            this.ws.onclose = (event: CloseEvent) => {
                this.add_error(event.reason);
                this.el.login_disconnected.style.display = '';
                this.el.signup_disconnected.style.display = '';
                this.el.login_twofa.style.display = 'none';
                this.el.login_twofa.value = '';

                this.peer_id = null;
                this.pending_messages.clear();
                this.update_pending_indicator();
                this.current_voice = null;
                this.close_connections();
                this.set_current_voice_room(null);

                const active_tab = this.get_app().get_active_tab();
                if (active_tab === null || active_tab === this.connection_id) {
                    const client_settings = document.getElementById('popupsettings');
                    if (client_settings) {
                        client_settings.style.display = 'none';
                    }
                    const server_settings = document.getElementById('popupserver');
                    if (server_settings) {
                        server_settings.style.display = 'none';
                    }
                    this.window_mgr?.hide_overlay();
                    this.get_app().hide_custom();
                    this.get_app().close_context_menu();
                    this.get_app().close_fullscreen();
                }

                this.show_login();
                this.ws = null;
                setTimeout(() => { this.connect() }, reconnect_time);
                reconnect_time += 1000;
                if (reconnect_time > 60000) {
                    reconnect_time = 60000;
                }
            };
        },
        is_portrait_aspect(): boolean {
            return window.matchMedia("(max-aspect-ratio: 1/1)").matches;
        },
        close_drawers(): void {
            this.el.room_drawer.classList.remove("open");
            this.el.user_drawer.classList.remove("open");
            this.el.drawer_backdrop.classList.remove("visible");
        },
        toggle_room_drawer(): void {
            if (this.is_portrait_aspect()) {
                const will_open = !this.el.room_drawer.classList.contains("open");
                this.close_drawers();
                if (will_open) {
                    this.el.room_drawer.classList.add("open");
                    this.el.drawer_backdrop.classList.add("visible");
                }
            } else {
                this.el.room_drawer.classList.toggle("collapsed");
            }
        },
        toggle_user_drawer(): void {
            if (this.is_portrait_aspect()) {
                const will_open = !this.el.user_drawer.classList.contains("open");
                this.close_drawers();
                if (will_open) {
                    this.el.user_drawer.classList.add("open");
                    this.el.drawer_backdrop.classList.add("visible");
                }
            } else {
                this.el.user_drawer.classList.toggle("collapsed");
            }
            requestAnimationFrame(() => this.get_app().update_device_state());
        },
        populate_streams_in_voice_room: function (): void {
            throw new Error('Function not implemented.');
        },
        async replace_all_peer_media(): Promise<void> {
            const vr = this.get_current_voice_room();
            if (vr != null) {
                const promises: Promise<void>[] = [];
                for (const peer_id of vr.peers) {
                    if (!this.peer_is_me(peer_id)) {
                        promises.push(this.replace_peer_media(peer_id));
                    }
                }
                await Promise.all(promises);
            }
            this.populate_room();
        },
        async replace_peer_media(peer_id: PeerUUID, in_answer = false): Promise<void> {
            const pc = this.peer_connection.get(peer_id);
            if (!pc || !this.peer_id) {
                return;
            }
            const is_polite = this.peer_id < peer_id;
            const was_ready = pc.remoteDescription != null;
            const slots = this.local_video_transceivers.get(peer_id) ?? {};
            this.local_video_transceivers.set(peer_id, slots);
            const remote_roles = this.remote_video_roles.get(peer_id);

            for (const tr of pc.getTransceivers()) {
                if (!tr.mid) continue;
                const r = remote_roles?.get(tr.mid);
                if (r === "main" && !slots.main) slots.main = tr;
                if (r === "slides" && !slots.slides) slots.slides = tr;
            }

            const blur_canvas = <HTMLCanvasElement>document.getElementById('blurcanvas');
            const local_webcam = this.get_app().get_local_webcam_stream();
            const local_filtered_stream = this.get_app().get_local_filtered_stream();
            const local_live_stream = this.get_app().get_local_live_stream();

            let audio_track: MediaStreamTrack | null = null;
            if (this.get_app().has_mic() && this.get_app().get_settings().get_detect_talking() && local_filtered_stream && local_filtered_stream.getAudioTracks().length > 0) {
                audio_track = local_filtered_stream.getAudioTracks()[0];
            } else if (this.get_app().has_mic() && local_webcam && local_webcam.getAudioTracks().length > 0) {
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
                                this.send.peer_video({ renegotiate: role }, peer_id);
                            }
                        }
                    } else if (!is_polite) {
                        tr = pc.addTransceiver(track, { direction: "sendrecv" });
                        slots[role] = tr;
                    } else if (was_ready && !in_answer) {
                        this.send.peer_video({ renegotiate: role }, peer_id);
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
                            this.send.peer_video({ renegotiate: role }, peer_id);
                        }
                    }
                }
            };

            let webcam_track: MediaStreamTrack | null = null;
            if (this.get_app().has_webcam() && local_webcam && this.get_app().get_settings().get_blur_user() && blur_canvas) {
                webcam_track = blur_canvas.captureStream().getVideoTracks()[0] ?? null;
            } else if (this.get_app().has_webcam() && local_webcam && local_webcam.getVideoTracks().length > 0) {
                webcam_track = local_webcam.getVideoTracks()[0];
            }
            if (was_ready || !is_polite) {
                await sync_video_role("main", was_ready ? webcam_track : null);
            }

            let live_track: MediaStreamTrack | null = null;
            if (this.get_app().has_live_stream() && local_live_stream && local_live_stream.getVideoTracks().length > 0 && this.is_watching_me(peer_id)) {
                live_track = local_live_stream.getVideoTracks()[0];
            }
            if (was_ready || !is_polite) {
                await sync_video_role("slides", was_ready ? live_track : null);
            }
        },
        cleanup_stream: function (peer_id: PeerUUID) {
            this.pending_calls.delete(peer_id);
            const pc = this.peer_connection.get(peer_id);
            if (pc) {
                pc.close();
                this.peer_connection.delete(peer_id);
            }
            this.local_video_transceivers.delete(peer_id);
            this.remote_video_roles.delete(peer_id);
            this.remote_device_state.delete(peer_id);
            this.pending_candidates.delete(peer_id);
            this.webcam_streams.delete(peer_id);
            this.live_streams.delete(peer_id);
            this.i_am_watching = this.i_am_watching.filter((item) => item !== peer_id);
            this.watching_me = this.watching_me.filter((item) => item !== peer_id);
            const video_pair = document.getElementById(connection_id + "-video-pair-" + peer_id);
            if (video_pair) {
                video_pair.outerHTML = '';
            }
        },
        am_i_watching(peer_id: PeerUUID): boolean {
            return this.i_am_watching.includes(peer_id);
        },
        is_watching_me(peer_id: PeerUUID): boolean {
            return this.watching_me.includes(peer_id);
        },
        set_watching_me(peer_id: PeerUUID, watching: boolean) {
            if (watching) {
                if (!this.watching_me.includes(peer_id)) {
                    this.watching_me.push(peer_id);
                }
            } else {
                this.watching_me = this.watching_me.filter((item) => item !== peer_id);
            }
            return this.replace_peer_media(peer_id);
        },
        set_watching: function (peer_id: PeerUUID, watching: boolean) {
            if (this.i_am_watching.includes(peer_id) === watching) {
                return;
            }
            if (watching) {
                this.i_am_watching.push(peer_id);
            } else {
                const owner = this.get_user_by_peer_id(peer_id);
                const metadata = this.get_app().get_fullscreen_metadata();
                if (metadata && (metadata.type == FullscreenType.WEBCAM || metadata.type == FullscreenType.LIVESTREAM) && owner && metadata.userid == owner.id) {
                    this.get_app().close_fullscreen();
                }
                this.i_am_watching = this.i_am_watching.filter((item) => item !== peer_id);
            }
            this.populate_room();
            this.send.peer_video(watching ? "stream_on" : "stream_off", peer_id);
        },
        populate_room() {
            if (!this.current_view) {
                // TODO A server page, or client view for this connection to server
                // this.el.core_view.replaceChildren();
                return;
            }
            const room = this.get_current_view();
            const voiceroom = this.get_current_voice_room();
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
                let peer_elements: HTMLElement[] = [];
                for (const child_element of this.el.voice_view.children) {
                    if (child_element instanceof HTMLElement && typeof child_element.dataset.peerid === 'string') {
                        peer_elements.push(child_element);
                    }
                }
                const sorted_peers = [...voiceroom.peers].sort((a, b) => a.localeCompare(b));
                for (const peer_id of sorted_peers) {
                    this.populate_room_video(peer_id);
                    peer_elements = peer_elements.filter((x) => x.dataset.peerid !== peer_id);
                }

                for (const delete_element of peer_elements) {
                    this.el.voice_view.removeChild(delete_element);
                }
            } else {
                this.el.voice_view.replaceChildren();
            }

            if (room.type === 'voice') {
                this.el.voice_view.style.display = '';
                this.el.text_view.style.display = 'none';
                this.el.text_input_form.style.display = 'none';

                if (!voiceroom || voiceroom.id !== room.id) {
                    this.populate_voice_lobby(room);
                }
            }
            if (room.type === 'text') {
                this.el.voice_view.style.display = 'none';
                this.el.text_view.style.display = '';
                this.el.text_input_form.style.display = '';
                const curent_view_messages = this.messages.get(this.current_view);
                if (curent_view_messages !== undefined) {
                    const max_seen_avatars = 5;
                    const me = this.get_user_uuid();
                    const room_seen = this.seen_state.get(this.current_view);
                    const users_by_seen_idx = new Map<number, UserUUID[]>();
                    if (room_seen) {
                        for (const [uid, seen_idx] of room_seen.entries()) {
                            if (uid === me) continue;
                            const list = users_by_seen_idx.get(seen_idx) ?? [];
                            list.push(uid);
                            users_by_seen_idx.set(seen_idx, list);
                        }
                    }

                    let previous_user_uuid: UserUUID | null = null;
                    const sorted_segment_keys = [...curent_view_messages.keys()].sort((a, b) => a - b);
                    for (const segment_key of sorted_segment_keys) {
                        const segment_div = this.get_or_reconstitute(
                            `${this.connection_id}-text-segment-${this.current_view}-${segment_key}`,
                            client_template_text_segment,
                            { segment: `${this.current_view}-${segment_key}` },
                        );

                        const segment = curent_view_messages.get(segment_key);
                        if (segment !== undefined) {
                            for (const message of segment) {
                                const msg_idx = message.ref.idx;
                                const message_div = this.get_or_reconstitute(
                                    `${this.connection_id}-text-message-${this.current_view}-${msg_idx}`,
                                    client_template_text_message,
                                    { messageid: `${this.current_view}-${msg_idx}` },
                                );
                                message_div.classList.toggle('message-even', msg_idx % 2 === 0);
                                const message_user_text = <HTMLElement>message_div.getElementsByClassName('messageusertext')[0];
                                const message_user_image = <HTMLImageElement>message_div.getElementsByClassName('messageavatar')[0];
                                const message_message = <HTMLSpanElement>message_div.getElementsByClassName('messagemessage')[0];
                                const message_url = <HTMLLinkElement>message_div.getElementsByClassName('messageurl')[0];
                                const message_attachments = <HTMLDivElement>message_div.getElementsByClassName('messageattachments')[0];
                                message_div.dataset.roomId = message.ref.room_id;
                                message_div.dataset.msgIdx = String(message.ref.idx);

                                const message_replies = <HTMLDivElement>message_div.getElementsByClassName('messagereplies')[0];
                                const message_reacts = <HTMLDivElement>message_div.getElementsByClassName('messagereacts')[0];
                                const message_seen = <HTMLDivElement>message_div.getElementsByClassName('messageseen')[0];
                                const react_btn = <HTMLButtonElement>message_div.getElementsByClassName('message-react-btn')[0];

                                if (message_seen) {
                                    message_seen.replaceChildren();
                                    const seen_users = users_by_seen_idx.get(message.ref.idx) ?? [];
                                    if (seen_users.length > 0) {
                                        message_seen.style.display = 'flex';
                                        const visible_users = seen_users.slice(0, max_seen_avatars);
                                        const overflow = seen_users.length - visible_users.length;
                                        const theme = this.get_app().get_settings().get_theme();
                                        const seen_names: string[] = [];

                                        for (const uid of visible_users) {
                                            const u = this.get_user_by_uuid(uid);
                                            const uname = u ? u.name : '[deleted user]';
                                            seen_names.push(uname);
                                            const img = document.createElement('img');
                                            img.className = 'seen-avatar';
                                            img.title = `Seen by ${uname}`;
                                            img.src = u?.avatar ? u.avatar : `img/${theme}/avatar.svg`;
                                            message_seen.appendChild(img);
                                        }

                                        if (overflow > 0) {
                                            const extra_names = seen_users
                                                .slice(max_seen_avatars)
                                                .map((uid) => this.get_user_by_uuid(uid)?.name ?? '[deleted user]');
                                            const tag = document.createElement('span');
                                            tag.className = 'seen-more-tag';
                                            tag.textContent = `+${overflow}`;
                                            tag.title = `Seen by ${[...seen_names, ...extra_names].join(', ')}`;
                                            message_seen.appendChild(tag);
                                        }
                                    } else {
                                        message_seen.style.display = 'none';
                                    }
                                }
                                const reply_btn = <HTMLButtonElement>message_div.getElementsByClassName('message-reply-btn')[0];

                                segment_div.append(message_div);

                                if (react_btn) {
                                    react_btn.onclick = (e: MouseEvent) => {
                                        e.stopPropagation();
                                        const my_id = this.get_user_uuid();
                                        const my_react = my_id ? message.reacts?.[my_id] : undefined;
                                        this.window_mgr?.open_emoji_picker(my_react, (emoji) => {
                                            this.send.message_react(message.ref, emoji);
                                        });
                                    };
                                }
                                if (reply_btn) {
                                    reply_btn.onclick = (e: MouseEvent) => {
                                        e.stopPropagation();
                                        this.add_reply_reference({
                                            room_id: message.ref.room_id,
                                            idx: message.ref.idx,
                                        });
                                    };
                                }
                                if (message_replies) {
                                    message_replies.replaceChildren();
                                    const replies = message.reply ?? [];
                                    if (replies.length > 0) {
                                        message_replies.style.display = 'flex';
                                        const theme = this.get_app().get_settings().get_theme();
                                        for (const ref of replies) {
                                            const ref_room = this.get_room(ref.room_id);
                                            const cached_msg = this.find_cached_message(ref);
                                            const chip = document.createElement('span');
                                            chip.className = 'message-reply-ref';

                                            if (cached_msg) {
                                                const ref_user = cached_msg.user_id
                                                    ? this.get_user_by_uuid(cached_msg.user_id)
                                                    : null;
                                                const author_name = cached_msg.type === 'webhook'
                                                    ? (cached_msg.user_name || 'Webhook')
                                                    : (ref_user ? ref_user.name : '[deleted user]');
                                                const avatar_src = cached_msg.type === 'webhook'
                                                    ? (cached_msg.img || `img/${theme}/avatar.svg`)
                                                    : (ref_user?.avatar || `img/${theme}/avatar.svg`);

                                                const avatar = document.createElement('img');
                                                avatar.className = 'reply-ref-avatar';
                                                avatar.src = avatar_src;

                                                const snippet = cached_msg.text.length > 48
                                                    ? cached_msg.text.slice(0, 48).trimEnd() + '…'
                                                    : (cached_msg.text || '[attachment]');

                                                const prefix = ref.room_id !== message.ref.room_id
                                                    ? `↪ #${ref_room ? ref_room.name : ref.room_id.slice(0, 6)} `
                                                    : '↪ ';

                                                const text_el = document.createElement('span');
                                                text_el.textContent = `${prefix}${author_name}: ${snippet}`;

                                                chip.append(avatar, text_el);
                                            } else {
                                                chip.textContent = `↪ #${ref_room ? ref_room.name : ref.room_id.slice(0, 6)} #${ref.idx}`;
                                            }
                                            chip.title = 'Jump to referenced message';
                                            chip.onclick = (e: MouseEvent) => {
                                                e.stopPropagation();
                                                this.jump_to_message(ref);
                                            };
                                            message_replies.appendChild(chip);
                                        }

                                    } else {
                                        message_replies.style.display = 'none';
                                    }
                                }

                                if (message_reacts) {
                                    message_reacts.replaceChildren();
                                    const top_reacts = summarize_top_reacts(message.reacts ?? {}, 5);
                                    if (top_reacts.length > 0) {
                                        message_reacts.style.display = 'flex';
                                        const my_id = this.get_user_uuid();
                                        for (const item of top_reacts) {
                                            const pill = document.createElement('span');
                                            pill.className = 'react-pill';
                                            if (my_id && item.users.includes(my_id)) {
                                                pill.classList.add('react-pill-mine');
                                            }
                                            pill.textContent = `${item.emoji} ${item.count}`;
                                            message_reacts.appendChild(pill);
                                        }
                                        message_reacts.onclick = () => {
                                            this.window_mgr?.open_reactions_overview(message.reacts ?? {});
                                        };
                                    } else {
                                        message_reacts.style.display = 'none';
                                        message_reacts.onclick = null;
                                    }
                                }

                                const first_url = message.url.length > 0 ? message.url[0] : null;
                                const is_electron = this.get_app().is_running_in_electron();

                                const render_attachments = () => {
                                    if (!message_attachments) return;
                                    const existing_players = new Map<string, HTMLElement>();
                                    for (const el of message_attachments.querySelectorAll<HTMLElement>('.message-attachment-audio[data-audio-url]')) {
                                        if (el.dataset.audioUrl) {
                                            existing_players.set(el.dataset.audioUrl, el);
                                        }
                                    }
                                    message_attachments.replaceChildren();
                                    if (!message.attachment || message.attachment.length === 0) {
                                        message_attachments.style.display = 'none';
                                        return;
                                    }
                                    message_attachments.style.display = 'flex';

                                    for (const att of message.attachment) {
                                        const full_url = resolve_asset_url(this.hostname, is_electron, att.path);
                                        const thumb_url = att.thumbnail
                                            ? resolve_asset_url(this.hostname, is_electron, att.thumbnail)
                                            : '';
                                        const mime = att.mime_type;
                                        const label = att.file_name || 'Attachment';

                                        if (mime.startsWith('image/')) {
                                            const img = <HTMLImageElement>this.reconstitute(
                                                client_template_attachment_image,
                                                { src: thumb_url || full_url, label },
                                            );
                                            img.onclick = (e: MouseEvent) => {
                                                e.stopPropagation();
                                                const fs_img = document.createElement('img');
                                                fs_img.src = full_url;
                                                fs_img.alt = label;
                                                fs_img.style.maxWidth = '95vw';
                                                fs_img.style.maxHeight = '95vh';
                                                fs_img.style.objectFit = 'contain';
                                                this.get_app().set_fullscreen_element(fs_img, {
                                                    type: FullscreenType.IMAGE,
                                                });
                                            };
                                            message_attachments.appendChild(img);
                                        } else if (mime.startsWith('video/')) {
                                            const card = document.createElement('div');
                                            card.className = 'message-attachment-video';
                                            card.title = `Play ${label}`;

                                            if (thumb_url) {
                                                const img = document.createElement('img');
                                                img.className = 'message-attachment-video-thumb';
                                                img.src = thumb_url;
                                                img.alt = label;
                                                card.appendChild(img);
                                            } else {
                                                const placeholder = document.createElement('div');
                                                placeholder.className = 'message-attachment-video-placeholder';
                                                const name_span = document.createElement('span');
                                                name_span.className = 'message-attachment-filename';
                                                name_span.textContent = label;
                                                placeholder.appendChild(name_span);
                                                card.appendChild(placeholder);
                                            }

                                            const badge = document.createElement('span');
                                            badge.className = 'message-attachment-play-badge';
                                            const dur = format_media_duration(att.duration);
                                            badge.textContent = dur ? `▶ ${dur}` : '▶';
                                            card.appendChild(badge);

                                            card.onclick = (e: MouseEvent) => {
                                                e.stopPropagation();
                                                const fs_video = document.createElement('video');
                                                fs_video.src = full_url;
                                                fs_video.controls = true;
                                                fs_video.autoplay = true;
                                                fs_video.playsInline = true;
                                                fs_video.style.maxWidth = '95vw';
                                                fs_video.style.maxHeight = '95vh';
                                                fs_video.onclick = (ev) => ev.stopPropagation();
                                                this.get_app().set_fullscreen_element(fs_video, {
                                                    type: FullscreenType.IMAGE,
                                                    closed_callback: () => {
                                                        fs_video.pause();
                                                        fs_video.removeAttribute('src');
                                                        fs_video.load();
                                                    },
                                                });
                                            };
                                            message_attachments.appendChild(card);
                                        } else if (mime.startsWith('audio/')) {
                                            let player = existing_players.get(full_url);
                                            if (!player) {
                                                player = create_inline_audio_player(full_url, att.duration);
                                                player.dataset.audioUrl = full_url;
                                            }
                                            message_attachments.appendChild(player);
                                        } else {

                                            const link = document.createElement('a');
                                            link.className = 'message-attachment-file';
                                            link.href = full_url;
                                            link.target = '_blank';
                                            link.rel = 'noopener noreferrer';
                                            link.textContent = `📎 ${label}`;
                                            link.onclick = (e: MouseEvent) => e.stopPropagation();
                                            message_attachments.appendChild(link);
                                        }
                                    }
                                };

                                if (message.type === 'webhook') {
                                    message_user_text.textContent = (message.user_name || 'Webhook') + ':';
                                    if (message.img) {
                                        message_user_image.src = message.img;
                                        delete message_user_image.dataset.src;
                                    } else {
                                        message_user_image.src = 'img/' + this.get_app().get_settings().get_theme() + '/avatar.svg';
                                        message_user_image.dataset.src = 'avatar.svg';
                                    }
                                    message_message.innerHTML = this.get_app().get_parser().parse(message.text).innerHTML;
                                    bind_message_context_menu(this, message_div, message);

                                    if (first_url) {
                                        message_url.setAttribute('href', first_url);
                                        message_url.textContent = first_url;
                                        message_url.style.display = '';
                                        message_message.onclick = () => window.open(first_url, '_blank')?.focus();
                                    } else {
                                        message_url.style.display = 'none';
                                        message_message.onclick = null;
                                    }
                                    render_attachments();

                                    if (this.get_app().get_settings().get_hide_duplicate_name()) {
                                        message_user_text.style.opacity = '';
                                        message_user_image.style.opacity = '';
                                        previous_user_uuid = null;
                                    }
                                } else {
                                    if (!message.user_id) {
                                        message_message.textContent = 'Message has no user';
                                        continue;
                                    }
                                    const user = this.get_user_by_uuid(message.user_id);
                                    const username = user ? user.name : '[deleted user]';
                                    const me = this.get_user_uuid();
                                    if (message.tags && me && message.tags.includes(me)) {
                                        message_div.classList.add('tagged');
                                    }
                                    if (user && user.avatar) {
                                        message_user_image.src = user.avatar;
                                    } else {
                                        // Use theme-specific avatar
                                        message_user_image.src = 'img/' + this.get_app().get_settings().get_theme() + '/avatar.svg';
                                        message_user_image.dataset.src = 'avatar.svg';
                                    }
                                    message_user_text.textContent = username + ":";
                                    if ('text' in message) {
                                        message_message.innerHTML = this.get_app().get_parser().parse(message.text).innerHTML;
                                        bind_message_context_menu(this, message_div, message);
                                    }
                                    if (first_url) {
                                        message_url.setAttribute('href', first_url);
                                        message_url.textContent = first_url;
                                        message_url.style.display = '';
                                    } else {
                                        message_url.style.display = 'none';
                                    }
                                    render_attachments();
                                    if (this.get_app().get_settings().get_hide_duplicate_name()) {
                                        const hide_sender = previous_user_uuid === message.user_id;
                                        message_user_text.style.opacity = hide_sender ? "0.0" : "";
                                        message_user_image.style.opacity = hide_sender ? "0.0" : "";
                                        previous_user_uuid = message.user_id;
                                    }
                                }


                            }
                        }

                        this.el.text_chat_scroller.appendChild(segment_div);
                    }
                    requestAnimationFrame(() => {
                        this.flush_seen_for_current_view();
                    });
                    if (this.el.text_chat_scroller.clientHeight >= this.el.text_chat_scroller.scrollHeight) {
                        const earliest_seg_num = this.get_earliest_text_segment(this.current_view);
                        if (earliest_seg_num === undefined || earliest_seg_num > 0) {
                            this.load_more_text();
                        }
                    }
                    // Only auto-scroll if the user is actively following the bottom of the room.
                    if (this.following_bottom) {
                        this.el.text_chat_scroller.scrollTo({
                            top: this.el.text_chat_scroller.scrollHeight,
                            behavior: 'smooth',
                        });
                    }
                }
                this.render_upload_queue();
            }
        },
        populate_room_list() {
            /* Remove rows no longer in room list */
            const valid_ids = new Set(
                this.room_list.map((r) => `${this.connection_id}-room-${r.id}-selector`),
            );
            for (const child of [...this.el.room_list.querySelectorAll('.room-selector:not(.plugin-window-selector)')]) {
                if (!valid_ids.has(child.id)) {
                    child.remove();
                }
            }
            if (this.current_view && !this.room_list.some((r) => r.id === this.current_view)) {
                this.current_view = null;
            }

            const public_rooms = this.room_list
                .filter((r) => r.owner === undefined)
                .sort((a, b) => a.position - b.position || a.name.localeCompare(b.name));

            const private_rooms = this.room_list
                .filter((r) => r.owner !== undefined)
                .sort((a, b) =>
                    this.get_room_display_name(a).localeCompare(this.get_room_display_name(b)),
                );

            const private_header = document.getElementById(`${this.connection_id}-private-room-header`);
            const plugin_list = this.el.room_list.querySelector('.plugin-window-list');

            const insert_public_room = (el: HTMLElement) => {
                if (private_header) {
                    this.el.room_list.insertBefore(el, private_header);
                } else if (plugin_list) {
                    this.el.room_list.insertBefore(el, plugin_list);
                } else {
                    this.el.room_list.appendChild(el);
                }
            };

            const insert_private_room = (el: HTMLElement) => {
                if (plugin_list) {
                    this.el.room_list.insertBefore(el, plugin_list);
                } else {
                    this.el.room_list.appendChild(el);
                }
            };

            const render_room_row = (room: v1_shared_room, is_private: boolean): boolean => {
                if (room.type == 'text' && this.current_view == null) {
                    this.set_current_view(room.id);
                    return true;
                }

                const display_name = this.get_room_display_name(room);
                const room_label = this.get_or_reconstitute(
                    this.connection_id + "-room-" + room.id + "-selector",
                    client_template_room_selector,
                    {
                        roomid: room.id,
                        roomname: display_name,
                        roomimg: room.type == 'text' ? 'room.svg' : 'vroom.svg',
                    },
                );

                room_label.classList.toggle('private-room-selector', is_private);
                room_label.classList.toggle('selected', this.current_view == room.id);

                room_label.onclick = () => {
                    this.set_current_view(room.id);
                };
                (<HTMLDivElement>room_label.getElementsByClassName("room-selector-text")[0]).textContent =
                    display_name;

                if (room.type === 'voice') {
                    bind_voiceroom_context_menu(this, room_label, room);
                } else {
                    bind_textroom_context_menu(this, room_label, room);
                }

                if (is_private) {
                    insert_private_room(room_label);
                } else {
                    insert_public_room(room_label);
                }
                return false;
            };
            for (const room of public_rooms) {
                if (render_room_row(room, false)) return;
            }
            for (const room of private_rooms) {
                if (render_room_row(room, true)) return;
            }
        },
        populate_voice_lobby(room: v1_shared_room) {
            this.el.voice_view.replaceChildren();

            const lobby = this.reconstitute(client_template_lobby, {
                client: this.connection_id,
                roomid: room.id,
            });

            const title = lobby.querySelector<HTMLElement>('.voice-lobby-title');
            if (title) {
                title.textContent = room.name;
            }

            const list = lobby.querySelector<HTMLElement>('.voice-lobby-users');
            const empty = lobby.querySelector<HTMLElement>('.voice-lobby-empty');
            const more = lobby.querySelector<HTMLElement>('.voice-lobby-more');

            const max_preview_users = 8;
            const lobby_users = room.peers
                .map((peer_id) => this.get_user_by_peer_id(peer_id))
                .filter((u): u is v1_shared_user => u !== null)
                .sort((a, b) => a.id.localeCompare(b.id));
            const visible = lobby_users.slice(0, max_preview_users);

            const overflow = lobby_users.length - visible.length;

            if (list && empty && more) {
                if (visible.length === 0) {
                    empty.style.display = '';
                    more.style.display = 'none';
                } else {
                    empty.style.display = 'none';
                    for (const full_user of visible) {
                        const row = this.reconstitute(client_template_lobby_user, {
                            client: this.connection_id,
                            userid: full_user.id,
                        });

                        const img = row.querySelector<HTMLImageElement>('.voice-lobby-avatar');
                        if (img) {
                            img.src = full_user.avatar
                                ? full_user.avatar
                                : 'img/' + this.get_app().get_settings().get_theme() + '/avatar.svg';
                        }

                        const name = row.querySelector<HTMLElement>('.voice-lobby-name');
                        if (name) {
                            name.textContent = full_user.name;
                        }

                        bind_user_context_menu(this, row, full_user);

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
                    this.send.join_room(room.id);
                };
            }

            this.el.voice_view.appendChild(lobby);
        },

        get_earliest_text_segment(roomid: RoomUUID): number | undefined {
            const room_messages = this.messages.get(roomid);
            if (room_messages == undefined) {
                return undefined;
            }
            const keys = room_messages.keys();
            const seg_id = Math.min(...keys);
            return seg_id;
        },
        populate_user_list() {
            const valid_ids = new Set(
                this.user_list.map((u) => `${this.connection_id}-user-${u.id}-selector`),
            );
            for (const child of [...this.el.user_list.querySelectorAll('.user-selector')]) {
                if (!valid_ids.has(child.id)) {
                    child.remove();
                }
            }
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

                bind_user_context_menu(this, user_label, user);

                if (user_label.parentElement != this.el.user_list) {
                    this.el.user_list.appendChild(user_label);
                }
            }
        },
        get_live_stream(peer_id: PeerUUID): MediaStream | null {
            if (this.peer_is_me(peer_id)) {
                return this.get_app().get_local_live_stream();
            }
            const stream = this.live_streams.get(peer_id);
            return stream ? stream : null;
        },
        get_webcam_stream(peer_id: PeerUUID): MediaStream | null {
            if (this.peer_is_me(peer_id)) {
                return this.get_app().get_local_webcam_stream();
            }
            const stream = this.webcam_streams.get(peer_id);
            return stream ? stream : null;
        },
        populate_room_video(peer_id: PeerUUID) {
            const user = this.get_user_by_peer_id(peer_id);
            const display_name = user ? user.name : peer_id.slice(0, 8);
            const avatar_url = user?.avatar
                ? user.avatar
                : 'img/' + this.get_app().get_settings().get_theme() + '/avatar.svg';

            const user_video = this.get_or_reconstitute(
                this.connection_id + "-video-pair-" + peer_id,
                client_template_video,
                { peerid: peer_id, userid: peer_id, avatar: avatar_url, uservolume: "1.0" }
            );
            user_video.dataset.peerid = peer_id;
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

            const is_me = this.peer_is_me(peer_id);
            const dev_state = this.remote_device_state.get(peer_id);
            const local_live_track = this.get_app().get_local_live_stream()?.getVideoTracks()[0];
            const live_label_text = is_me
                ? (this.get_app().has_live_stream() ? (local_live_track?.label || "Screen Share") : null)
                : (dev_state?.livestream ?? null);
            const is_live = live_label_text !== null;

            webcam_avatar.src = avatar_url;
            webcam_name.textContent = display_name;
            webcam_label.textContent = display_name;

            if (is_live) {
                const stream_title = live_label_text
                    ? `${display_name} - ${live_label_text}`
                    : `${display_name} - Screen Share`;

                live_avatar.src = avatar_url;
                live_title.textContent = stream_title;
                live_label.textContent = stream_title;
                livestream_container.style.display = '';

                if (is_me || this.am_i_watching(peer_id)) {
                    const live_stream_media = this.get_live_stream(peer_id);
                    if (is_me) {
                        livestream_video.muted = true;
                    }
                    if (livestream_video.srcObject !== live_stream_media) {
                        livestream_video.srcObject = live_stream_media;
                    }
                    if (live_stream_media) {
                        void livestream_video.play().catch(() => { });
                    }
                    if (user) {
                        bind_livestream_context_menu(this, livestream_container, user, true, livestream_video);
                    }
                    livestream_container.onclick = null;
                    livestream_message.style.display = 'none';
                    livestream_video.style.display = '';
                    live_label.style.display = '';
                } else {
                    if (user) {
                        bind_livestream_context_menu(this, livestream_container, user, false);
                    }

                    livestream_container.onclick = () => {
                        this.set_watching(peer_id, true);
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
                ? this.get_app().has_webcam()
                : (dev_state?.webcam ?? false);

            const stream = this.get_webcam_stream(peer_id);

            if (is_me) {
                const canvas = <HTMLCanvasElement>document.getElementById(this.connection_id + "-blur-" + peer_id);
                if (canvas == null) {
                    throw new Error("No canvas for peer");
                }

                webcam_video.muted = true;
                webcam_video.classList.add('selfie');
                webcam_no_conn.style.display = 'none';

                if (this.get_app().get_settings().get_webcam_flip()) {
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

                    if (this.get_app().get_settings().get_blur_user()) {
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
                                .then(net => this.perform_body_pix(net, canvas, webcam_video))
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
                if (!this.get_peer_connection(peer_id)) {
                    this.start_call(peer_id);
                }
                this.update_connection_overlay(peer_id, this.get_peer_connection(peer_id));

                webcam_video.muted = Boolean(user?.suppress);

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
        update_connection_overlay(peer_id: PeerUUID, pc?: RTCPeerConnection) {
            const vc = document.getElementById(this.connection_id + "-noconn-" + peer_id);
            if (!vc) return;
            const connected = pc != null && (
                pc.connectionState === "connected"
                || pc.iceConnectionState === "connected"
                || pc.iceConnectionState === "completed"
            );
            vc.style.display = connected ? "none" : "block";
        },
        start_call(peer_id: PeerUUID) {
            if (this.peer_id == null || this.peer_connection.has(peer_id)) {
                return;
            }
            if (this.peer_id > peer_id) {
                this.create_peer_connection(peer_id);
            }
        },
        get_peer_connection(peer_id: PeerUUID): RTCPeerConnection | undefined {
            return this.peer_connection.get(peer_id);
        },
        get_peer_id: function (): PeerUUID | null {
            return this.peer_id;
        },
        set_peer_id(peer_id: PeerUUID | null): void {
            this.peer_id = peer_id;
        },
        get_user_by_uuid: function (uuid: string | null): v1_shared_user | null {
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
        get_user_by_peer_id: function (peer_id: PeerUUID): v1_shared_user | null {
            for (const user of this.user_list) {
                if (user.peers && user.peers.includes(peer_id)) {
                    return user;
                }
            }
            return null;
        },
        peer_is_me(peer_id: PeerUUID | null): boolean {
            if (peer_id == null) {
                return false;
            }
            return peer_id === this.peer_id;
        },

        create_peer_connection(peer_id: PeerUUID): void {
            if (!this.peer_id) {
                throw new Error("Cannot create peers without knowing our Peer ID");
            }
            const peer = this.peer_connection.get(peer_id);
            if (this.peer_is_me(peer_id)) {
                throw new Error("That's us.");
            }
            if (peer != undefined) {
                return;
            }
            const pc = new RTCPeerConnection({
                bundlePolicy: 'max-bundle',
                iceServers: [
                    {
                        urls: [
                            "stun:stun1.l.google.com:19302",
                            "stun:stun4.l.google.com:19302",
                        ],
                    }
                ]
            });
            this.local_video_transceivers.set(peer_id, {});

            pc.onicecandidate = (event) => {
                console.log("onicecandidate");
                if (event.candidate && event.candidate.candidate) {
                    this.send.peer_video(event.candidate.toJSON(), peer_id);
                }
            };
            pc.ontrack = (event) => {
                console.log("ontrack");
                const ele = <HTMLVideoElement>document.getElementById(connection_id + '-video-' + peer_id);
                const ele2 = <HTMLVideoElement>document.getElementById(connection_id + '-live-' + peer_id);

                if (event.track.kind === 'audio') {
                    let webcam_stream = this.webcam_streams.get(peer_id);
                    if (!webcam_stream) {
                        webcam_stream = new MediaStream();
                        this.webcam_streams.set(peer_id, webcam_stream);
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
                    const role = this.remote_video_roles.get(peer_id)?.get(mid) ?? "main";

                    if (role === "slides") {
                        const live_stream = new MediaStream([event.track]);
                        this.live_streams.set(peer_id, live_stream);
                        if (ele2) {
                            ele2.srcObject = live_stream;
                        }
                    } else {
                        let webcam_stream = this.webcam_streams.get(peer_id);
                        if (!webcam_stream) {
                            webcam_stream = new MediaStream();
                            this.webcam_streams.set(peer_id, webcam_stream);
                        }
                        for (const old of webcam_stream.getVideoTracks()) {
                            webcam_stream.removeTrack(old);
                        }
                        webcam_stream.addTrack(event.track);
                        if (ele) {
                            ele.srcObject = webcam_stream;
                        }
                    }
                    this.populate_room();
                }
            };

            pc.oniceconnectionstatechange = () => {
                console.log("oniceconnectionstatechange");
                const current = this.peer_connection.get(peer_id);
                if (!current) return;
                if (current.iceConnectionState === 'failed') {
                    this.restart_stream(peer_id);
                } else if (current.iceConnectionState === 'connected' || current.iceConnectionState === 'completed') {
                    void this.replace_peer_media(peer_id);
                }
                this.update_connection_overlay(peer_id, current);
            };

            pc.onconnectionstatechange = () => {
                console.log("onconnectionstatechange");
                if (pc.connectionState === 'failed') {
                    this.restart_stream(peer_id);
                }
                this.update_connection_overlay(peer_id, pc);
            };

            pc.onnegotiationneeded = () => {
                if (pc.signalingState !== "stable") {
                    return;
                }
                console.log("onnegotiationneeded ");
                if (this.peer_id && this.peer_id < peer_id) {
                    return;
                }
                pc.createOffer()
                    .then((offer) => pc.setLocalDescription(offer))
                    .then(() => {
                        if (!pc.localDescription?.sdp) return;
                        const tagged_sdp = stamp_video_content_by_mid(
                            pc.localDescription.sdp,
                            this.get_local_video_roles_by_mid(peer_id, pc)
                        );
                        this.send.peer_video({ type: "offer", sdp: tagged_sdp }, peer_id);
                    })
                    .catch((e) => console.log("Failed to offer call " + e));
            };

            this.peer_connection.set(peer_id, pc);

            if (this.peer_id > peer_id) {
                pc.addTransceiver("audio", { direction: "sendrecv" });
                const main_tr = pc.addTransceiver("video", { direction: "sendrecv" });
                this.local_video_transceivers.set(peer_id, { main: main_tr });
                void this.replace_peer_media(peer_id);
            }
        },
        get_local_video_roles_by_mid(peer_id: PeerUUID, pc: RTCPeerConnection): Map<string, MediaContentRole> {
            const roles = new Map<string, MediaContentRole>();
            const slots = this.local_video_transceivers.get(peer_id);
            const remote_roles = this.remote_video_roles.get(peer_id);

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
        async ensure_impolite_video_transceiver(peer_id: PeerUUID, role: MediaContentRole, remote_requested: boolean) {
            const pc = this.peer_connection.get(peer_id);
            if (!pc || !this.peer_id || this.peer_id < peer_id) return;

            const slots = this.local_video_transceivers.get(peer_id) ?? {};
            this.local_video_transceivers.set(peer_id, slots);

            let tr = slots[role];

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
                                this.get_local_video_roles_by_mid(peer_id, pc)
                            );
                            this.send.peer_video({ type: "offer", sdp: tagged_sdp }, peer_id);
                        })
                        .catch((e) => console.log("Renegotiation offer failed: " + e));
                }
                return;
            }

            const live_stream = this.get_app().get_local_live_stream();
            const initial_track = (role === "slides"
                && this.get_app().has_live_stream()
                && live_stream
                && this.is_watching_me(peer_id))
                ? (live_stream.getVideoTracks()[0] ?? null)
                : null;

            tr = initial_track
                ? pc.addTransceiver(initial_track, { direction: "sendrecv" })
                : pc.addTransceiver("video", { direction: "sendrecv" });
            slots[role] = tr;

            return this.replace_peer_media(peer_id);
        },
        restart_stream(peer_id: PeerUUID) {
            this.cleanup_stream(peer_id); // Have you tried turning it off and on again
            if (this.peer_id && this.peer_id > peer_id) {
                this.create_peer_connection(peer_id);
            }
        },
        update_device_state() {
            if (this.get_current_voice_room() != null) {
                const live_track = this.get_app().get_local_live_stream()?.getVideoTracks()[0];
                const livestream = this.get_app().has_live_stream()
                    ? (live_track?.label || "Screen Share")
                    : null;
                this.send.peer_device_state({
                    webcam: this.get_app().has_webcam(),
                    audio: this.get_app().has_mic(),
                    livestream,
                });
                void this.replace_all_peer_media();
            }
        },
        update_remote_device_state(peer_id: PeerUUID, state: { webcam: boolean; audio: boolean; livestream: string | null; talking: boolean }) {
            this.remote_device_state.set(peer_id, state);

            const video_pair = document.getElementById(this.connection_id + "-video-pair-" + peer_id);
            if (video_pair) {
                video_pair.classList.toggle("talking", state.talking);
            }
            const no_video_img = <HTMLImageElement>document.getElementById(this.connection_id + "-novideo-" + peer_id);
            if (no_video_img) {
                no_video_img.style.display = state.webcam ? "none" : "flex";
            }
            const no_audio_img = <HTMLImageElement>document.getElementById(this.connection_id + "-noaudio-" + peer_id);
            if (no_audio_img) {
                no_audio_img.style.display = state.audio ? "none" : "flex";
            }

            if (this.get_current_voice_room()) {
                this.populate_room_video(peer_id);
            }
        },

        async perform_body_pix(net, canvas, video) {
            while (canvas && video && document.body.contains(canvas) && document.contains(video) && this.get_app().get_local_webcam_stream != null) {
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
        is_in_voice_room(voice_room: RoomUUID) {
            return this.current_voice == voice_room;
        },
        user_is_me(user: UserUUID | null) {
            if (user == null) {
                return false;
            }
            return user == this.user_uuid;
        },
        close_connections() {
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
        set_current_voice_room(room: RoomUUID | null) {
            const was_in_voice = this.current_voice !== null;
            if (this.current_voice && (!room || room != this.current_voice)) {
                this.close_connections();
            }
            this.current_voice = room;
            if (was_in_voice && room === null) {
                this.get_app().stop_all_devices();
                return;
            }
            this.get_app().update_device_state();
        },

        popup_change_message(message) {
            this.window_mgr?.open_edit_message(message.text, (new_text) => {
                this.send.update_message({
                    ref: message.ref,
                    text: new_text,
                    url: undefined,
                    tags: undefined,
                    attachment: undefined,
                    reply: undefined,
                });
            });
        },
        async upload_file(file: File | Blob, file_name?: string): Promise<v1_shared_upload> {
            this.active_upload_count++;
            this.update_pending_indicator();
            try {
                const resolved_name = file_name || (file instanceof File ? file.name : "upload");
                const user_id = this.get_user_uuid() ?? "";
                const encoded_pass = btoa(
                    Array.from(new TextEncoder().encode(this.password ?? ""), (b) => String.fromCharCode(b)).join(""),
                );

                let upload_url = "/upload";
                if (this.get_app().is_running_in_electron() && this.hostname) {
                    const base = new URL(this.hostname.href);
                    base.protocol = "https:";
                    base.pathname = "/upload";
                    base.search = "";
                    upload_url = base.toString();
                }

                const form = new FormData();
                form.append("file", file, resolved_name);

                const res = await fetch(upload_url, {
                    method: "POST",
                    headers: {
                        "X-User-Id": user_id,
                        "X-Conn-Id": this.session_conn_uuid,
                        "X-Password": encoded_pass,
                    },
                    body: form,
                });
                if (!res.ok) {
                    const detail = await res.text().catch(() => '');
                    throw new Error(`Upload failed (${res.status}): ${detail}`);
                }
                return (await res.json()) as v1_shared_upload;
            } finally {
                this.active_upload_count = Math.max(0, this.active_upload_count - 1);
                this.update_pending_indicator();
            }
        },
        update_pending_indicator() {
            const el = this.el.pending_spinner;
            if (!el) return;
            const uploads = this.active_upload_count;
            const messages = this.pending_messages.size;
            const total = uploads + messages;
            if (total === 0) {
                el.style.display = 'none';
                return;
            }
            const parts: string[] = [];
            if (uploads > 0) parts.push(`${uploads} upload${uploads === 1 ? '' : 's'} pending`);
            if (messages > 0) parts.push(`${messages} message${messages === 1 ? '' : 's'} pending`);
            el.title = parts.join(', ');
            el.style.display = 'inline-block';
        },
        on_message_receipt(req_id: string, ref?: v1_shared_message_reference) {
            this.pending_messages.delete(req_id);
            this.update_pending_indicator();
            if (!ref) {
                console.warn("Message refused by server for req_id:", req_id);
            }
        },
        on_private_room_receipt(req_id: string, room_id?: RoomUUID) {
            const cb = this.pending_private_rooms.get(req_id);
            if (cb) {
                this.pending_private_rooms.delete(req_id);
                cb(room_id);
            } else if (room_id) {
                this.set_current_view(room_id);
            }
        },
        on_private_room_overview(rooms: v1_shared_room[]) {
            this.admin_private_rooms = rooms;
        },
        get_highest_visible_idx(): number | null {
            const room_id = this.current_view;
            if (!room_id) return null;
            const scroller = this.el.text_chat_scroller;
            if (!scroller || scroller.clientHeight === 0) return null;

            const scroller_rect = scroller.getBoundingClientRect();
            const rows = scroller.querySelectorAll<HTMLElement>('.message[data-msg-idx]');
            let max_visible_idx: number | null = null;

            for (const row of rows) {
                if (row.dataset.roomId !== room_id) continue;
                const idx = Number(row.dataset.msgIdx);
                if (!Number.isFinite(idx)) continue;

                const rect = row.getBoundingClientRect();
                if (rect.height === 0) continue;

                const bottom_in_view =
                    rect.bottom >= scroller_rect.top &&
                    rect.bottom <= scroller_rect.bottom + 1;

                /* Oh MY */
                if (bottom_in_view && (max_visible_idx === null || idx > max_visible_idx)) {
                    max_visible_idx = idx;
                }
            }
            return max_visible_idx;
        },
        flush_seen_for_current_view() {
            if (!this.current_view) return;
            if (this.get_app().get_active_tab() !== this.connection_id) return;
            if (document.visibilityState !== 'visible' || !document.hasFocus()) return;
            if (Date.now() - this.last_user_activity_at > 15_000) return;

            const highest_idx = this.get_highest_visible_idx();
            if (highest_idx === null) return;

            const prev_sent = this.last_sent_seen.get(this.current_view);
            if (prev_sent !== undefined && highest_idx <= prev_sent) return;

            this.last_sent_seen.set(this.current_view, highest_idx);
            this.send.seen({ room_id: this.current_view, idx: highest_idx });
        },
        get_room_display_name(room: v1_shared_room): string {
            if (room.name && room.name.trim().length > 0) {
                return room.name;
            }
            if (room.owner !== undefined) {
                const me = this.get_user_uuid();
                const others = room.members.filter((id) => id !== me);
                const targets = others.length > 0 ? others : room.members;
                const names = targets.map((id) => this.get_user_by_uuid(id)?.name ?? 'Unknown');
                if (names.length > 0) {
                    return names.join(', ');
                }
            }
            return 'Private Room';
        },
        open_or_create_dm(user_id: UserUUID, room_type: 'text' | 'voice') {
            const req_id = this.send.create_private_room(room_type, [user_id]);
            this.pending_private_rooms.set(req_id, (room_id) => {
                if (room_id) {
                    this.set_current_view(room_id);
                    if (room_type === 'voice') {
                        this.send.join_room(room_id);
                    }
                }
            });
        },
        on_message_react(ref: v1_shared_message_reference, reacts: v1_shared_reacts) {
            const room_segments = this.messages.get(ref.room_id);
            if (!room_segments) return;
            for (const seg of room_segments.values()) {
                const msg = seg.find((m) => m.ref.idx === ref.idx);
                if (msg) {
                    msg.reacts = reacts;
                    if (this.current_view === ref.room_id) {
                        this.populate_room();
                    }
                    break;
                }
            }
        },
        on_update_seen(user_id: UserUUID, ref: v1_shared_message_reference) {
            if (!this.seen_state.has(ref.room_id)) {
                this.seen_state.set(ref.room_id, new Map());
            }
            this.seen_state.get(ref.room_id)!.set(user_id, ref.idx);
            if (this.current_view === ref.room_id) {
                this.populate_room();
            }
        },

        hang_up() {
            this.send.leave_room();
        },
        show_custom_window(custom_window: v1_shared_custom_window) {
            if (this.window_mgr) {
                this.window_mgr.present(custom_window);
            }
        },
        get_window_manager(): WindowManager | null {
            return this.window_mgr;
        },
        close_custom_window(windowid: string) {
            if (this.window_mgr) {
                this.window_mgr.close(windowid);
            }
        },
        has_perm(perm: string): boolean {
            return this.user_permissions.indexOf(perm) > -1;
        },
        get_or_reconstitute(id, template, values) {
            values.client = this.connection_id;
            return this.get_app().get_or_reconstitute(id, template, values);
        },
        reconstitute(input: string, values): HTMLElement {
            values.client = this.connection_id;
            return this.get_app().reconstitute(input, values);
        },
        update_autocomplete(userlist: v1_shared_user[] | null) {
            let count = 0;
            if (this.el.text_auto_complete == null) {
                return;
            }
            if (userlist == null) {
                this.el.text_auto_complete.style.display = 'none';
                this.el.text_auto_complete.textContent = '';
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
                const user_list = this.get_users_by_partial_name(so_far);
                const user = userid != null ? this.get_user_by_uuid(userid) : user_list[this.autocompleteselection];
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
                this.update_autocomplete(null);
            }

        },
        get_connection_id() {
            return this.connection_id;
        },
        init() {
            rebuttal.window_mgr = create_window_manager(this);
            this.el.room_drawer_toggle.onclick = () => { this.toggle_room_drawer(); };
            this.el.user_drawer_toggle.onclick = () => { this.toggle_user_drawer(); };
            this.el.drawer_backdrop.onclick = () => { this.close_drawers(); };
            window.matchMedia("(max-aspect-ratio: 1/1)").addEventListener("change", () => {
                this.close_drawers();
            });
            rebuttal.el.login_go_signup.onclick = () => {
                this.show_sign_up();
            }
            rebuttal.el.signup_go_login.onclick = () => {
                this.show_login();
            }
            if (credentials.invite) {
                this.show_sign_up();
            } else {
                this.show_login();
            }
            // No specific invite, fallback to infinite sign_up.
            credentials.invite = "sign_up";
            // Add callback to cancel sending attachments
            this.el.dnd_cancel.onclick = () => {
                this.cached_file_uploads = [];
                this.render_upload_queue();
            };
            const attach_files = (files: FileList | null | undefined): boolean => {
                if (!files || files.length === 0) {
                    return false;
                }
                let added = false;
                for (const file of files) {
                    this.cached_file_uploads.push(file);
                    added = true;
                }
                if (added) {
                    this.render_upload_queue();
                }
                return added;
            };

            const handle_dragover = (event: DragEvent) => {
                event.preventDefault();
            };
            const handle_drop = (event: DragEvent) => {
                if (attach_files(event.dataTransfer?.files)) {
                    event.preventDefault();
                }
            };

            this.el.text_view.ondragover = handle_dragover;
            this.el.text_view.ondrop = handle_drop;
            this.el.text_input.ondragover = handle_dragover;
            this.el.text_input.ondrop = handle_drop;
            this.el.text_input.onpaste = (event: ClipboardEvent) => {
                if (attach_files(event.clipboardData?.files)) {
                    event.preventDefault();
                }
            };
            // Callback to scroller moved
            const scroller = this.el.text_chat_scroller;
            this.el.scroll_bottom_btn.onclick = () => {
                this.set_following_bottom(true, true);
            };
            new ResizeObserver(entries => {
                entries.forEach(() => {
                    if (scroller.clientHeight === 0 || !this.following_bottom) { return; }
                    scroller.scrollTo(0, scroller.scrollHeight);
                });
            }).observe(this.el.text_chat_scroller);

            const break_follow_on_user_scroll = () => {
                if (this.following_bottom) {
                    this.set_following_bottom(false);
                }
            };
            scroller.addEventListener('wheel', break_follow_on_user_scroll, { passive: true });
            scroller.addEventListener('touchmove', break_follow_on_user_scroll, { passive: true });

            scroller.onscroll = () => {
                this.last_chat_y_pos = scroller.scrollHeight - (scroller.scrollTop + scroller.clientHeight);
                this.flush_seen_for_current_view();
            };

            const mark_active = () => {
                this.last_user_activity_at = Date.now();
                this.flush_seen_for_current_view();
            };
            /* User activity callbacks, used to mark as seen */
            window.addEventListener('pointermove', mark_active, { passive: true });
            window.addEventListener('pointerdown', mark_active, { passive: true });
            window.addEventListener('keydown', mark_active);
            window.addEventListener('focus', mark_active);
            document.addEventListener('visibilitychange', () => {
                if (document.visibilityState === 'visible') {
                    mark_active();
                }
            });

            const server_icon = <HTMLImageElement>this.reconstitute(app_template_server_icon, {});
            server_icon.onclick = () => { this.app.set_active_tab(this.connection_id) };
            this.app.add_tab(server_icon);
            server_icon.onclick = () => {
                this.get_app().set_active_tab(this.connection_id);
            }

            // Callback for create-room
            this.el.add_room_button.onclick = () => {
                this.window_mgr?.open_create_room(this.room_list.length, (name, room_type, position) => {
                    this.send.create_room(name, room_type, position);
                });
            };

            this.el.add_private_room_button.onclick = () => {
                this.window_mgr?.open_create_private_room(
                    this.user_list,
                    this.get_user_uuid() ?? undefined,
                    (room_type, members, room_name) => {
                        const req_id = this.send.create_private_room(room_type, members, room_name);
                        this.pending_private_rooms.set(req_id, (room_id) => {
                            if (room_id) {
                                this.set_current_view(room_id);
                                if (room_type === 'voice') {
                                    this.send.join_room(room_id);
                                }
                            }
                        });
                    },
                );
            };

            // Callback for create-user-invite
            this.el.add_user_button.onclick = () => {
                this.window_mgr?.open_create_invite(Object.keys(this.server_groups), (group_name) => {
                    this.send.invite(group_name);
                });
            };
            this.el.popup_close.onclick = () => { this.hide_popups() };
            // Hide all Popups now
            this.hide_popups();
            // Callback to scroller reached top
            new IntersectionObserver((entries) => {
                entries.forEach(entry => {
                    if (entry.intersectionRatio > 0) {
                        this.load_more_text();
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
                        this.hide_popups();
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
                if (this.el.signup_pass1.value == this.el.signup_pass2.value && this.el.signup_pass1.value.length > 9) {
                    this.username = this.el.login_name.value = this.el.signup_name.value;
                    this.password = this.el.login_password.value = this.el.signup_pass1.value;
                    const friendly_name = this.el.signup_friendly_name.value;
                    if (friendly_name.length > 3 && friendly_name.match(/^[a-zA-Z0-9-_ ]+$/)) {
                        this.pending_auth_action = 'signup';
                        this.send.signup(
                            this.invite,
                            friendly_name,
                            this.username,
                            this.password,
                            this.session_conn_uuid,
                            this.device_descriptor,
                        );
                    } else {
                        this.el.signup_reply.textContent = "Friendly name must be at least 3 characters long and /a-zA-Z0-9-_ /";
                    }
                } else {
                    this.el.signup_reply.textContent = "Passwords must match and be at least 10 characters long.";
                }
            }
            /* Login */
            this.el.login_form.onsubmit = (event) => {
                event.preventDefault();
                const code = this.el.login_twofa.value.length > 0 ? this.el.login_twofa.value : undefined;
                if (code !== undefined) {
                    this.send.login_two_factor(code);
                    this.el.login_twofa.value = "";
                    return;
                }
                this.username = this.el.login_name.value;
                this.password = this.el.login_password.value;
                this.pending_auth_action = 'login';
                this.send.login(
                    this.username,
                    this.password,
                    'v1',
                    this.session_conn_uuid,
                    this.device_descriptor,
                );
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
                    const user_list = this.get_users_by_partial_name(so_far);
                    console.log(user_list);
                    this.update_autocomplete(user_list);
                }
            }
            this.el.text_input.onkeydown = (event) => {
                if (this.autocompleteing && this.autocompletestart && this.el.text_input.selectionStart != null) {
                    const so_far = this.el.text_input.value.substring(this.autocompletestart, this.el.text_input.selectionStart - 1);
                    const user_list = this.get_users_by_partial_name(so_far);
                    if (event.key === ' ' || event.key === 'Enter' || event.key === 'Tab') {
                        this.autocomplete(null);
                        return false;
                    }
                    if (event.key == 'ArrowUp') {
                        if (this.autocompleteselection > 0) {
                            this.autocompleteselection--;
                        }
                        this.update_autocomplete(user_list);
                        return false;
                    }
                    if (event.key == 'ArrowDown') {
                        if (this.autocompleteselection < (user_list.length - 1)) {
                            this.autocompleteselection++;
                        }
                        this.update_autocomplete(user_list);
                        return false;
                    }
                    if (event.key == 'Escape') {
                        this.autocompleteselection = 0;
                        this.autocompleteing = false;
                        this.autocompletestart = 0;
                        this.update_autocomplete(null);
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
            this.el.voice_record_btn.onclick = () => {
                void this.begin_voice_note();
            };
            this.el.voice_record_cancel.onclick = () => {
                this.cancel_voice_note();
            };
            this.el.text_input_form.onsubmit = (event) => {
                if (event) { event.preventDefault(); }
                if (this.active_voice_recording) {
                    void this.send_voice_note();
                } else {
                    this.send_message();
                }
                return false;
            };

            this.el.dnd_outer.style.display = 'none';
            this.connect();
        },
        find_cached_message(ref: v1_shared_message_reference): v1_shared_message_real | null {
            const room_segments = this.messages.get(ref.room_id);
            if (!room_segments) return null;
            for (const segment of room_segments.values()) {
                const found = segment.find((m) => m.ref.idx === ref.idx);
                if (found) return found;
            }
            return null;
        },
        jump_to_message(ref: v1_shared_message_reference): void {
            if (!this.get_room(ref.room_id)) return;

            const request_missing_segment = () => {
                this.pending_jump_ref = ref;
                this.set_following_bottom(false);
                const earliest = this.get_earliest_text_segment(ref.room_id);
                if (earliest === undefined) {
                    this.el.load_more_text.textContent = "Loading referenced message...";
                    this.send.get_messages(ref.room_id);
                } else if (earliest > 0) {
                    this.el.load_more_text.textContent = "Loading referenced message...";
                    this.send.get_messages(ref.room_id, earliest - 1);
                } else {
                    this.pending_jump_ref = null;
                }
            };

            const highlight_target = () => {
                const target = document.getElementById(
                    `${this.connection_id}-text-message-${ref.room_id}-${ref.idx}`,
                );
                if (!target) {
                    request_missing_segment();
                    return;
                }

                this.pending_jump_ref = null;
                this.set_following_bottom(false);
                target.scrollIntoView({ behavior: 'smooth', block: 'center' });

                const prev_timer = Number(target.dataset.highlightTimer);
                if (Number.isFinite(prev_timer)) {
                    window.clearTimeout(prev_timer);
                }
                target.classList.remove('message-jump-highlight');
                void target.offsetWidth;
                target.classList.add('message-jump-highlight');

                const timer_id = window.setTimeout(() => {
                    target.classList.remove('message-jump-highlight');
                    delete target.dataset.highlightTimer;
                }, 5000);
                target.dataset.highlightTimer = String(timer_id);
            };

            if (this.current_view !== ref.room_id) {
                this.pending_jump_ref = ref;
                this.set_current_view(ref.room_id, false);
                requestAnimationFrame(highlight_target);
            } else {
                highlight_target();
            }
        },
        add_reply_reference(ref: v1_shared_message_reference) {
            const exists = this.cached_replies.some(
                (r) => r.room_id === ref.room_id && r.idx === ref.idx,
            );
            if (!exists) {
                this.cached_replies.push(ref);
                this.render_reply_queue();
            }
            this.el.text_input.focus();
        },
        remove_reply_reference(ref: v1_shared_message_reference) {
            this.cached_replies = this.cached_replies.filter(
                (r) => !(r.room_id === ref.room_id && r.idx === ref.idx),
            );
            this.render_reply_queue();
        },
        render_upload_queue() {
            const outer = this.el.dnd_outer;
            const list = this.el.dnd;
            if (!outer || !list) return;
            list.replaceChildren();
            if (this.cached_file_uploads.length === 0) {
                outer.style.display = 'none';
                return;
            }
            outer.style.display = 'flex';
            this.cached_file_uploads.forEach((file, index) => {
                const item = document.createElement('div');
                item.className = 'dnd-preview-item';
                item.title = file.name;

                if (file.type.startsWith('image/')) {
                    const img = document.createElement('img');
                    img.className = 'dnd-preview-thumb';
                    img.alt = file.name;
                    const obj_url = URL.createObjectURL(file);
                    img.src = obj_url;
                    img.onload = () => URL.revokeObjectURL(obj_url);
                    item.appendChild(img);
                } else {
                    const badge = document.createElement('div');
                    badge.className = 'dnd-preview-badge';
                    badge.textContent = `${file.name}`;
                    item.appendChild(badge);
                }

                const remove_btn = document.createElement('button');
                remove_btn.type = 'button';
                remove_btn.className = 'dnd-preview-remove';
                remove_btn.textContent = '×';
                remove_btn.title = `Remove ${file.name}`;
                remove_btn.onclick = () => {
                    this.cached_file_uploads.splice(index, 1);
                    this.render_upload_queue();
                };

                item.appendChild(remove_btn);
                list.appendChild(item);
            });
        },
        render_reply_queue() {
            const bar = this.el.reply_queue;
            if (!bar) return;
            bar.replaceChildren();
            if (this.cached_replies.length === 0) {
                bar.style.display = 'none';
                return;
            }
            bar.style.display = 'flex';
            const theme = this.get_app().get_settings().get_theme();
            for (const ref of this.cached_replies) {
                const room = this.get_room(ref.room_id);
                const cached_msg = this.find_cached_message(ref);
                const pill = document.createElement('span');
                pill.className = 'reply-queue-pill';

                const label = document.createElement('span');
                if (cached_msg) {
                    const ref_user = cached_msg.user_id
                        ? this.get_user_by_uuid(cached_msg.user_id)
                        : null;
                    const author_name = cached_msg.type === 'webhook'
                        ? (cached_msg.user_name || 'Webhook')
                        : (ref_user ? ref_user.name : '[deleted user]');
                    const avatar_src = cached_msg.type === 'webhook'
                        ? (cached_msg.img || `img/${theme}/avatar.svg`)
                        : (ref_user?.avatar || `img/${theme}/avatar.svg`);

                    const avatar = document.createElement('img');
                    avatar.className = 'reply-ref-avatar';
                    avatar.src = avatar_src;
                    pill.appendChild(avatar);

                    const snippet = cached_msg.text.length > 36
                        ? cached_msg.text.slice(0, 36).trimEnd() + '…'
                        : (cached_msg.text || '[attachment]');
                    label.textContent = `#${room ? room.name : ref.room_id.slice(0, 6)} · ${author_name}: ${snippet}`;
                } else {
                    label.textContent = `↪ #${room ? room.name : ref.room_id.slice(0, 6)} #${ref.idx}`;
                }

                const remove_btn = document.createElement('button');
                remove_btn.type = 'button';
                remove_btn.className = 'reply-queue-remove';
                remove_btn.textContent = '×';
                remove_btn.onclick = () => this.remove_reply_reference(ref);

                pill.append(label, remove_btn);
                bar.appendChild(pill);
            }

        },
        async begin_voice_note() {
            if (this.active_voice_recording) return;
            this.el.text_input.style.display = 'none';
            this.el.voice_record_btn.style.display = 'none';
            this.el.voice_record_bar.style.display = 'flex';
            this.el.voice_record_timer.textContent = '0:00';
            this.el.text_send_btn.title = 'Send Voice Note';
            this.el.text_send_btn.alt = 'Send Voice Note';

            try {
                this.active_voice_recording = await start_voice_note_recording(
                    this.get_app().create_audio_constraints(),
                    (elapsed) => {
                        this.el.voice_record_timer.textContent = format_media_duration(elapsed) || '0:00';
                    },
                );

            } catch (err) {
                console.warn('Microphone access failed for voice note:', err);
                this.cancel_voice_note();
            }
        },
        cancel_voice_note() {
            if (this.active_voice_recording) {
                this.active_voice_recording.cancel();
                this.active_voice_recording = null;
            }
            this.el.voice_record_bar.style.display = 'none';
            this.el.text_input.style.display = '';
            this.el.voice_record_btn.style.display = '';
            this.el.text_send_btn.title = 'Send Message';
            this.el.text_send_btn.alt = 'Send Message';
            this.el.text_input.focus();
        },
        async send_voice_note() {
            const recording = this.active_voice_recording;
            if (!recording) return;
            this.active_voice_recording = null;

            const room = this.get_current_view();
            const replies = [...this.cached_replies];

            this.el.voice_record_bar.style.display = 'none';
            this.el.text_input.style.display = '';
            this.el.voice_record_btn.style.display = '';
            this.el.text_send_btn.title = 'Send Message';
            this.el.text_send_btn.alt = 'Send Message';

            const file = await recording.stop_and_get_file();
            if (!file || !room) return;

            this.cached_replies = [];
            this.render_reply_queue();

            try {
                console.log('[send_voice_note] Starting upload:', file.name);
                const uploaded = await this.upload_file(file);
                console.log('[send_voice_note] Upload finished, dispatching message:', uploaded.path);
                const msg = {
                    text: '',
                    tags: [],
                    url: [],
                    attachment: [uploaded.path],
                    reply: replies,
                };

                const req_id = this.send.message(room.id, msg);
                this.pending_messages.set(req_id, { room_id: room.id, message: msg });
                this.update_pending_indicator();
            } catch (err) {
                console.warn('Voice note upload failed:', err);
            }
        },
        send_message() {
            const text = this.el.text_input.value;
            const room_id = this.get_current_view()!.id;
            const tags = [...this.cached_tags];
            const replies = [...this.cached_replies];
            const upload_files = [...this.cached_file_uploads];

            if (upload_files.length > 0) {
                console.log(`[send_message] Starting upload of ${upload_files.length} file(s):`, upload_files.map((f) => f.name));
                void Promise.allSettled(
                    upload_files.map(async (file) => {
                        const uploaded = await this.upload_file(file);
                        return uploaded.path;
                    }),
                ).then((results) => {
                    console.log(`[send_message] Uploads finished (${results.length} settled)`);
                    const attachments: string[] = [];
                    const failed_files: File[] = [];

                    results.forEach((res, idx) => {
                        if (res.status === 'fulfilled') {
                            attachments.push(res.value);
                        } else {
                            failed_files.push(upload_files[idx]);
                            console.warn(`File upload failed (${upload_files[idx].name}):`, res.reason);
                        }
                    });

                    const has_payload =
                        attachments.length > 0 || text.trim().length > 0 || replies.length > 0;

                    if (has_payload) {
                        console.log('[send_message] Dispatching message with attachments:', attachments);
                        const msg = {
                            text,
                            tags,
                            url: [],
                            attachment: attachments,
                            reply: replies,
                        };
                        const req_id = this.send.message(room_id, msg);
                        this.pending_messages.set(req_id, { room_id, message: msg });
                        this.update_pending_indicator();
                    }

                    if (failed_files.length > 0) {
                        if (!has_payload) {
                            this.cached_file_uploads.push(...failed_files);
                            this.render_upload_queue();
                        }
                    }
                });
            } else {
                const msg = {
                    text,
                    tags,
                    url: [],
                    attachment: [],
                    reply: replies,
                };
                const req_id = this.send.message(room_id, msg);
                this.pending_messages.set(req_id, { room_id, message: msg });
                this.update_pending_indicator();
            }
            rebuttal.el.text_input.value = '';
            rebuttal.cached_tags = [];
            rebuttal.cached_replies = [];
            rebuttal.render_reply_queue();
            rebuttal.cached_file_uploads = [];
            rebuttal.render_upload_queue();
            rebuttal.populate_room();
            rebuttal.el.text_input.focus();


        },
    };

    rebuttal.init();
    return rebuttal;
}