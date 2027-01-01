import type { ConnUUID } from 'rebuttal-protocol/iface/v0/shared.iface';
import client_template from '../../templates/client.html';
import { create_app_engine } from '../app/app_engine';
import type { AppEngine, AppSettingsSnapshot, SavedProfile } from '../app/types';
import { create_client_engine } from '../client/client_engine';
import { ServerState, type ClientEngine, type SocketTransport } from '../client/types';
import { parser } from '../parser';
import { create_sound_reader } from '../sound_reader';
import { create_voice_engine } from '../voice/voice_engine';
import type { MediaHardwareAdapter, VoiceEngine } from '../voice/types';
import { mount_announcement_view } from './announcement_view';
import { mount_app_shell, type MountedClientSlot } from './app_shell';
import { hydrate_template } from './dom';
import { mount_room_list_view } from './room_list_view';
import {
    show_livestream_context_menu,
    show_message_context_menu,
    show_room_context_menu,
    show_server_icon_context_menu,
    show_user_context_menu,
} from './context_menu';
import {
    open_emoji_picker_modal,
    open_reactions_overview_modal,
} from './modals/emoji_picker_modal';
import {
    open_create_private_room_modal,
    open_create_room_modal,
} from './modals/room_modals';
import { mount_server_settings_view } from './server_settings_view';
import { mount_stage_view } from './stage_view';
import { mount_text_view } from './text_view';
import { mount_user_list_view } from './user_list_view';
import { mount_voice_view } from './voice_view';
import { create_window_manager, type WindowManager } from './window_manager';

import { BodyPix, toMask, load as load_body_pix } from "@tensorflow-models/body-pix/dist";
import '@tensorflow/tfjs-backend-webgl';
import { mount_composer_view } from './composer_view';
import { open_create_invite_modal } from './modals/user_modals';
import { mount_overlay_bridge } from './overlay_bridge';
import { v1_shared_message_real, v1_shared_message_reference } from 'rebuttal-protocol/iface/v1/shared.iface';

type ClientRefKey =
    | 'client-view'
    | 'popup-blur'
    | 'popup-close'
    | 'signup-view'
    | 'signup-go-login'
    | 'signup-form'
    | 'signup-img'
    | 'signup-desc'
    | 'signup-name'
    | 'signup-friendly-name'
    | 'signup-pass'
    | 'signup-pass2'
    | 'signup-reply'
    | 'signup-disconnected'
    | 'login-view'
    | 'login-go-signup'
    | 'login-form'
    | 'login-img'
    | 'login-desc'
    | 'login-name'
    | 'login-pass'
    | 'login-2fa-label'
    | 'login-2fa-code'
    | 'login-reply'
    | 'login-disconnected'
    | 'core-view'
    | 'drawer-backdrop'
    | 'room-drawer'
    | 'room-list'
    | 'room-add'
    | 'private-room-header'
    | 'private-room-add'
    | 'room-drawer-toggle'
    | 'mid-view'
    | 'voice-view'
    | 'stage-controls-bar'
    | 'stage-action-btn'
    | 'stage-raised-list'
    | 'announcement-view'
    | 'stage-audience-bar'
    | 'stage-text-pane'
    | 'text-view'
    | 'chat-scroller'
    | 'load-more-text'
    | 'scroll-bottom-btn'
    | 'stage-input-pane'
    | 'drag-and-drop-outer'
    | 'drag-and-drop'
    | 'drag-and-drop-cancel'
    | 'reply-queue'
    | 'text-input-form'
    | 'text-input'
    | 'voice-record-bar'
    | 'voice-record-cancel'
    | 'voice-record-timer'
    | 'pending-spinner'
    | 'voice-record-btn'
    | 'text-send-btn'
    | 'autocomplete'
    | 'user-drawer'
    | 'user-drawer-toggle'
    | 'user-list'
    | 'user-add';

function create_browser_socket(url: string): SocketTransport {
    const ws = new WebSocket(url);
    const transport = {
        readyState: ws.readyState,
        send: (data: string) => ws.send(data),
        close: (code?: number, reason?: string) => ws.close(code, reason),
        onopen: null,
        onmessage: null,
        onclose: null,
        onerror: null,
    } as SocketTransport;
    Object.defineProperty(transport, 'readyState', {
        get: () => ws.readyState,
    });
    ws.onopen = () => transport.onopen?.();
    ws.onmessage = (ev) => transport.onmessage?.(String(ev.data));
    ws.onclose = (ev) => transport.onclose?.(ev.code, ev.reason);
    ws.onerror = (ev) => transport.onerror?.(ev);
    return transport;
}

let cached_body_pix_net: Promise<BodyPix> | null = null;

function get_body_pix_net(): Promise<BodyPix> {
    if (!cached_body_pix_net) {
        cached_body_pix_net = load_body_pix({
            architecture: 'MobileNetV1',
            multiplier: 0.75,
            outputStride: 16,
            quantBytes: 4,
            modelUrl: 'models/bodypix/model-stride16.json',
        });
    }
    return cached_body_pix_net;
}

function create_blurred_video_stream(raw_stream: MediaStream): MediaStream {
    console.log('[Blur] create_blurred_video_stream called, raw tracks:', raw_stream.getVideoTracks().map((t) => ({ id: t.id, enabled: t.enabled, readyState: t.readyState })));
    const src_video = document.createElement('video');
    src_video.muted = true;
    src_video.playsInline = true;
    src_video.autoplay = true;
    src_video.style.display = 'none';
    document.body.appendChild(src_video);
    src_video.srcObject = new MediaStream(raw_stream.getVideoTracks());
    void src_video.play().catch((err) => {
        console.error('[Blur] src_video.play() rejected:', err);
    });
    const BLUR_DOWNSCALE = 0.25;

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');

    const frame_canvas = document.createElement('canvas');
    const frame_ctx = frame_canvas.getContext('2d');

    const mask_canvas = document.createElement('canvas');
    const mask_ctx = mask_canvas.getContext('2d');

    const person_canvas = document.createElement('canvas');
    const person_ctx = person_canvas.getContext('2d');

    const blur_canvas = document.createElement('canvas');
    const blur_ctx = blur_canvas.getContext('2d');

    const seg_canvas = document.createElement('canvas');
    const seg_ctx = seg_canvas.getContext('2d');
    const out_stream = canvas.captureStream(30);
    const out_track = out_stream.getVideoTracks()[0];

    let stopped = false;
    const cleanup = () => {
        stopped = true;
        src_video.srcObject = null;
        src_video.remove();
    };

    out_track?.addEventListener('ended', cleanup);
    raw_stream.getVideoTracks()[0]?.addEventListener('ended', () => {
        out_track?.stop();
        cleanup();
    });

    void get_body_pix_net()
        .then(async (net) => {
            try {
                while (!stopped && out_track && out_track.readyState === 'live') {
                    const t0 = performance.now();
                    if (src_video.paused && src_video.srcObject) {
                        void src_video.play().catch(() => { });
                    }
                    if (
                        src_video.readyState >= 2 &&
                        src_video.videoWidth > 0 &&
                        ctx &&
                        frame_ctx &&
                        mask_ctx &&
                        person_ctx &&
                        blur_ctx &&
                        seg_ctx
                    ) {
                        const w = src_video.videoWidth;
                        const h = src_video.videoHeight;
                        const bw = Math.max(1, Math.round(w * BLUR_DOWNSCALE));
                        const bh = Math.max(1, Math.round(h * BLUR_DOWNSCALE));

                        if (canvas.width !== w || canvas.height !== h) {
                            canvas.width = w;
                            canvas.height = h;
                            frame_canvas.width = w;
                            frame_canvas.height = h;
                            person_canvas.width = w;
                            person_canvas.height = h;
                            blur_canvas.width = bw;
                            blur_canvas.height = bh;
                            seg_canvas.width = bw;
                            seg_canvas.height = bh;
                        }

                        frame_ctx.drawImage(src_video, 0, 0, w, h);
                        seg_ctx.drawImage(frame_canvas, 0, 0, bw, bh);

                        const segm = await net.segmentPerson(seg_canvas, {
                            internalResolution: 'medium',
                            segmentationThreshold: 0.7,
                        });
                        const mask_img = toMask(
                            segm,
                            { r: 0, g: 0, b: 0, a: 255 },
                            { r: 0, g: 0, b: 0, a: 0 },
                        );
                        if (mask_canvas.width !== mask_img.width || mask_canvas.height !== mask_img.height) {
                            mask_canvas.width = mask_img.width;
                            mask_canvas.height = mask_img.height;
                        }
                        mask_ctx.putImageData(mask_img, 0, 0);
                        // downscaled & blurred background
                        blur_ctx.save();
                        blur_ctx.clearRect(0, 0, bw, bh);
                        blur_ctx.filter = 'blur(4px)';
                        blur_ctx.drawImage(seg_canvas, 0, 0, bw, bh);
                        blur_ctx.restore();
                        ctx.drawImage(blur_canvas, 0, 0, w, h);
                        // person, full scale
                        person_ctx.save();
                        person_ctx.globalCompositeOperation = 'source-over';
                        person_ctx.clearRect(0, 0, w, h);
                        person_ctx.drawImage(blur_canvas, 0, 0, w, h);
                        person_ctx.globalCompositeOperation = 'source-in';
                        person_ctx.drawImage(frame_canvas, 0, 0, w, h);
                        person_ctx.restore();

                        ctx.drawImage(person_canvas, 0, 0, w, h);

                    }

                    const elapsed = performance.now() - t0;
                    const delay = Math.max(0, 33 - elapsed);
                    await new Promise((r) => window.setTimeout(r, delay));
                }
            } catch (loopErr) {
                console.error('[Blur] Error inside render loop:', loopErr);
            } finally {
                cleanup();
            }
        })
        .catch((load_err) => {
            console.error('[Blur] BodyPix failed to load:', load_err);
            cleanup();
        });

    return out_stream;
}

function create_browser_hardware(): MediaHardwareAdapter {
    return {
        get_user_media: (constraints) => navigator.mediaDevices.getUserMedia(constraints),
        get_display_media: (constraints) => navigator.mediaDevices.getDisplayMedia(constraints),
        create_peer_connection: (config) => new RTCPeerConnection(config),
        create_filtered_stream: (raw_stream) => create_blurred_video_stream(raw_stream),
    };
}

function probe_server_ws(url: URL): Promise<{ name?: string; icon?: string } | null> {
    return new Promise((resolve) => {
        const ws = new WebSocket(url.href);
        let settled = false;
        const done = (val: { name?: string; icon?: string } | null) => {
            if (settled) return;
            settled = true;
            window.clearTimeout(timer);
            try {
                ws.close();
            } catch {
                // ignore
            }
            resolve(val);
        };
        const timer = window.setTimeout(() => done(null), 8000);
        ws.onmessage = (ev) => {
            try {
                const msg = JSON.parse(String(ev.data)) as {
                    type?: string;
                    name?: string;
                    icon?: string;
                };
                if (msg.type === 'connect') {
                    done({ name: msg.name, icon: msg.icon });
                }
            } catch {
                // ignore non-JSON frames
            }
        };
        ws.onerror = () => done(null);
        ws.onclose = () => done(null);
    });
}

function mount_full_client(
    app: AppEngine,
    client: ClientEngine,
    host: HTMLElement,
    server_pane: HTMLElement,
    is_electron: boolean,
    window_managers: Map<ConnUUID, WindowManager>,
    server_settings_ui: ReturnType<typeof mount_server_settings_view>,
    overlay_bridge: ReturnType<typeof mount_overlay_bridge>,
): MountedClientSlot {

    const theme = app.get_settings().theme;
    const { root, refs, collections } = hydrate_template<ClientRefKey, string, 'users'>(
        client_template,
        {
            client: client.profile_id,
            theme,
        },
    );
    host.appendChild(root);

    const icon = document.createElement('img');
    icon.className = 'servericon';
    icon.src = client.get_server_image() || 'img/logo.svg';
    icon.title = client.get_server_name() || client.hostname.host;
    icon.onclick = () => {
        void app.dispatch({ type: 'APP_SET_ACTIVE_CLIENT', profile_id: client.profile_id });
    };
    icon.oncontextmenu = (e: MouseEvent) => {
        show_server_icon_context_menu(app, client, e);
    };
    server_pane.appendChild(icon);


    const popup_blur = refs['popup-blur'];
    const login_view = refs['login-view'];
    const signup_view = refs['signup-view'];
    const core_view = refs['core-view'];
    const mid_view = refs['mid-view'];
    const voice_view = refs['voice-view'];
    const stage_controls_bar = refs['stage-controls-bar'];
    const announcement_view = refs['announcement-view'];
    const stage_audience_bar = refs['stage-audience-bar'];
    const stage_text_pane = refs['stage-text-pane'];
    const text_view = refs['text-view'];
    const stage_input_pane = refs['stage-input-pane'];

    const login_form = refs['login-form'] as HTMLFormElement;
    const login_img = refs['login-img'] as HTMLImageElement;
    const login_desc = refs['login-desc'];
    const login_name = refs['login-name'] as HTMLInputElement;
    const login_pass = refs['login-pass'] as HTMLInputElement;
    const login_2fa_label = refs['login-2fa-label'];
    const login_2fa_code = refs['login-2fa-code'] as HTMLInputElement;
    const login_reply = refs['login-reply'];
    const login_disconnected = refs['login-disconnected'];

    const signup_form = refs['signup-form'] as HTMLFormElement;
    const signup_img = refs['signup-img'] as HTMLImageElement;
    const signup_desc = refs['signup-desc'];
    const signup_name = refs['signup-name'] as HTMLInputElement;
    const signup_friendly = refs['signup-friendly-name'] as HTMLInputElement;
    const signup_pass = refs['signup-pass'] as HTMLInputElement;
    const signup_pass2 = refs['signup-pass2'] as HTMLInputElement;
    const signup_reply = refs['signup-reply'];
    const signup_disconnected = refs['signup-disconnected'];

    const room_drawer = refs['room-drawer'];
    const user_drawer = refs['user-drawer'];
    const drawer_backdrop = refs['drawer-backdrop'];

    let auth_mode: 'login' | 'signup' = 'login';

    const parse_html = (raw: string): string => parser.parse(raw).innerHTML;

    const sync_auth = (): void => {
        const st = client.get_state();
        const connected = st === ServerState.CONNECTED;
        const disconnected = st === ServerState.DISCONNECTED || st === ServerState.ERROR;
        core_view.style.display = connected ? '' : 'none';
        login_view.style.display = !connected && auth_mode === 'login' ? '' : 'none';
        signup_view.style.display = !connected && auth_mode === 'signup' ? '' : 'none';
        login_disconnected.style.display = disconnected ? '' : 'none';
        signup_disconnected.style.display = disconnected ? '' : 'none';
    };

    const sync_meta = (): void => {
        const name = client.get_server_name() || client.hostname.host;
        const img = client.get_server_image() || 'img/logo.svg';
        const motd_html = parse_html(client.get_server_motd());
        icon.src = img;
        icon.title = name;
        login_img.src = img;
        signup_img.src = img;
        login_desc.innerHTML = motd_html;
        signup_desc.innerHTML = motd_html;
    };

    const sync_layout = (): void => {
        const room = client.get_current_view();
        const type = room?.type ?? 'text';
        const is_stage = type === 'stage';
        const is_voice = type === 'voice';
        const is_announcement = type === 'announcement';
        const is_text = type === 'text';

        mid_view.classList.toggle('stage-layout', is_stage);
        voice_view.style.display = is_voice || is_stage ? '' : 'none';
        announcement_view.style.display = is_announcement ? '' : 'none';
        stage_text_pane.style.display = is_text || is_stage ? '' : 'none';
        text_view.style.display = is_text || is_stage ? '' : 'none';
        stage_input_pane.style.display = is_text || is_stage ? '' : 'none';

        if (!is_stage) {
            stage_controls_bar.style.display = 'none';
            stage_audience_bar.style.display = 'none';
        }
    };

    const close_drawers = (): void => {
        room_drawer.classList.remove('open');
        user_drawer.classList.remove('open');
        drawer_backdrop.classList.remove('visible');
    };

    popup_blur.style.display = 'none';
    login_2fa_label.style.display = 'none';
    login_2fa_code.style.display = 'none';
    sync_meta();
    sync_auth();
    sync_layout();

    refs['login-go-signup'].onclick = () => {
        auth_mode = 'signup';
        sync_auth();
    };
    refs['signup-go-login'].onclick = () => {
        auth_mode = 'login';
        sync_auth();
    };
    refs['popup-close'].onclick = () => {
        popup_blur.style.display = 'none';
    };

    login_form.onsubmit = (e: Event) => {
        e.preventDefault();
        login_reply.textContent = '';
        if (login_2fa_code.style.display !== 'none' && login_2fa_code.value.trim()) {
            void client.dispatch({ type: 'CLIENT_LOGIN_2FA', code: login_2fa_code.value.trim() });
            return;
        }
        void client.dispatch({
            type: 'CLIENT_LOGIN',
            username: login_name.value.trim(),
            password: login_pass.value,
        });
    };
    const url_invite = new URL(window.location.href).searchParams.get('invite')?.trim() ?? '';
    if (url_invite) {
        auth_mode = 'signup';
        sync_auth();
    }

    signup_form.onsubmit = (e: Event) => {
        e.preventDefault();
        signup_reply.textContent = '';
        if (signup_pass.value !== signup_pass2.value) {
            signup_reply.textContent = 'Passwords do not match';
            return;
        }
        void client.dispatch({
            type: 'CLIENT_SIGNUP',
            invite: url_invite || 'sign_up',
            friendly_name: signup_friendly.value.trim(),
            username: signup_name.value.trim(),
            password: signup_pass.value,
        });
    };

    refs['room-drawer-toggle'].onclick = () => {
        const opening = !room_drawer.classList.contains('open');
        close_drawers();
        if (opening) {
            room_drawer.classList.add('open');
            drawer_backdrop.classList.add('visible');
        }
    };
    refs['user-drawer-toggle'].onclick = () => {
        const opening = !user_drawer.classList.contains('open');
        close_drawers();
        if (opening) {
            user_drawer.classList.add('open');
            drawer_backdrop.classList.add('visible');
        }
    };
    drawer_backdrop.onclick = close_drawers;
    const room_list_ui = mount_room_list_view({
        app,
        client,
        room_list_container: refs['room-list'],
        private_header: refs['private-room-header'],
        add_room_btn: refs['room-add'] as HTMLButtonElement,
        add_private_room_btn: refs['private-room-add'] as HTMLButtonElement,
        on_open_create_room: (is_private) => {
            if (is_private) {
                open_create_private_room_modal(
                    wm,
                    client.profile_id,
                    client.get_users(),
                    client.get_self_user_id() ?? undefined,
                    (room_type, members, room_name) => {
                        client.send.create_private_room(room_type, members, room_name);
                    },
                );
            } else {
                const public_count = client.get_rooms().filter((r) => r.owner === undefined).length;
                open_create_room_modal(
                    wm,
                    client.profile_id,
                    public_count,
                    (name, room_type, position) => {
                        client.send.create_room(name, room_type, position);
                    },
                );
            }
        },
        on_room_context_menu: (e, room) => {
            show_room_context_menu(client, wm, e, room);
        },
    });
    const user_list_ui = mount_user_list_view({
        app,
        client,
        voice: app.voice,
        users_collection: collections.users as import('./dom').CollectionSlot<
            import('rebuttal-protocol/iface/v1/shared.iface').v1_shared_user,
            import('./dom').HydratedTemplate<'avatar' | 'name'>
        >,
        add_user_btn: refs['user-add'] as HTMLButtonElement,
        on_open_invite_user: () => {
            open_create_invite_modal(wm, client);
        },
        on_user_context_menu: (e, user) => {
            show_user_context_menu(client, wm, e, user);
        },
    });


    const wm = create_window_manager({
        app,
        client,
        core_view,
        room_list: refs['room-list'],
    });
    window_managers.set(client.profile_id, wm);
    const unsub_server_settings = server_settings_ui.bind_client(client);
    const unsub_overlay = overlay_bridge.bind_client(client);

    const handle_react_clicked = (message: Parameters<typeof client.send.message_react>[0] extends never ? never : v1_shared_message_real) => {
        const self_id = client.get_self_user_id();
        const current_react = self_id ? message.reacts?.[self_id] : undefined;
        open_emoji_picker_modal(wm, current_react, (emoji) => {
            client.send.message_react(message.ref, emoji);
        });
    };

    const handle_reactions_overview = (reacts: import('rebuttal-protocol/iface/v1/shared.iface').v1_shared_reacts) => {
        open_reactions_overview_modal(
            wm,
            client,
            app.get_settings().theme,
            is_electron,
            reacts,
        );
    };
    // eslint-disable-next-line prefer-const
    let text_ui!: ReturnType<typeof mount_text_view>;
    // eslint-disable-next-line prefer-const
    let announcement_ui!: ReturnType<typeof mount_announcement_view>;

    const composer_ui = mount_composer_view({
        app,
        client,
        is_electron,
        drop_target: core_view,
        dnd_outer: refs['drag-and-drop-outer'],
        dnd_list: refs['drag-and-drop'],
        dnd_cancel: refs['drag-and-drop-cancel'] as HTMLButtonElement,
        reply_queue: refs['reply-queue'],
        input_form: refs['text-input-form'] as HTMLFormElement,
        text_input: refs['text-input'] as HTMLTextAreaElement,
        voice_record_bar: refs['voice-record-bar'],
        voice_record_cancel: refs['voice-record-cancel'] as HTMLButtonElement,
        voice_record_timer: refs['voice-record-timer'],
        voice_record_btn: refs['voice-record-btn'] as HTMLButtonElement,
        pending_spinner: refs['pending-spinner'],
        text_send_btn: refs['text-send-btn'] as HTMLInputElement,
        autocomplete_box: refs.autocomplete,
        on_message_submitted: () => {
            text_ui?.follow_bottom();
        },
        on_reply_queue_changed: () => {
            announcement_ui?.sync_composer_visibility();
        },
    });
    const handle_jump_to_message = (ref: v1_shared_message_reference): void => {
        const target_room = client.get_room(ref.room_id);
        if (target_room?.type === 'announcement') {
            announcement_ui.jump_to_message(ref);
        } else {
            text_ui.jump_to_message(ref);
        }
    };
    text_ui = mount_text_view({
        app,
        client,
        is_electron,
        scroller: refs['chat-scroller'],
        load_more_banner: refs['load-more-text'],
        scroll_bottom_btn: refs['scroll-bottom-btn'] as HTMLButtonElement,
        parse_message_html: parse_html,
        on_reply_clicked: (ref) => {
            composer_ui.add_reply(ref);
        },
        on_react_clicked: handle_react_clicked,
        on_reactions_overview: handle_reactions_overview,
        on_jump_to_message: handle_jump_to_message,
        on_message_context_menu: (e, message) => {
            show_message_context_menu(client, wm, e, message);
        },
    });
    announcement_ui = mount_announcement_view({
        app,
        client,
        is_electron,
        announcement_container: announcement_view,
        stage_input_pane,
        input_form: refs['text-input-form'] as HTMLFormElement,
        text_input: refs['text-input'] as HTMLTextAreaElement,
        parse_message_html: parse_html,
        has_active_reply: () => composer_ui.has_active_reply(),
        on_reply_clicked: (ref) => {
            composer_ui.add_reply(ref);
        },
        on_react_clicked: handle_react_clicked,
        on_reactions_overview: handle_reactions_overview,
        on_jump_to_message: handle_jump_to_message,
        on_message_context_menu: (e, message) => {
            show_message_context_menu(client, wm, e, message);
        },
    });
    const voice_ui = mount_voice_view({
        app,
        client,
        voice: app.voice,
        voice_view_container: voice_view,
        on_user_context_menu: (e, user) => {
            show_user_context_menu(client, wm, e, user);
        },
        on_livestream_context_menu: (e, user, watching, peer_id, video_el) => {
            show_livestream_context_menu(client, e, user, watching, peer_id, video_el);
        },
    });
    const stage_ui = mount_stage_view({
        app,
        client,
        controls_bar: stage_controls_bar,
        action_btn: refs['stage-action-btn'] as HTMLButtonElement,
        raised_list: refs['stage-raised-list'],
        audience_bar: stage_audience_bar,
    });
    const unsubs = [
        client.on('client:state_changed', ({ error }) => {
            sync_auth();
            if (error) {
                login_reply.textContent = error;
                signup_reply.textContent = error;
            }
        }),
        client.on('client:auth_challenge', ({ kind }) => {
            if (kind === 'two_factor') {
                login_2fa_label.style.display = '';
                login_2fa_code.style.display = '';
                login_2fa_code.focus();
            }
        }),
        client.on('client:server_meta_changed', () => sync_meta()),
        client.on('client:view_changed', () => {
            close_drawers();
            sync_layout();
            announcement_ui.sync_composer_visibility();
        }),
        client.on('client:private_room_receipt', ({ room_id }) => {
            if (!room_id) return;
            const room = client.get_room(room_id);
            if (room?.type === 'voice') {
                void client.dispatch({ type: 'CLIENT_JOIN_VOICE', room_id });
            } else {
                void client.dispatch({ type: 'CLIENT_SELECT_ROOM', room_id });
            }
        }),
        client.on('client:warning', ({ reason }) => {
            if (client.get_state() !== ServerState.CONNECTED) {
                login_reply.textContent = reason;
                signup_reply.textContent = reason;
            }
        }),
        client.on('client:error', ({ message }) => {
            login_reply.textContent = message;
            signup_reply.textContent = message;
        }),
    ];
    return {
        root,
        icon,
        dispose: () => {
            for (const u of unsubs) u();
            unsub_server_settings();
            unsub_overlay();
            window_managers.delete(client.profile_id);
            wm.dispose();
            composer_ui.dispose();
            room_list_ui.dispose();
            user_list_ui.dispose();
            text_ui.dispose();
            announcement_ui.dispose();
            voice_ui.dispose();
            stage_ui.dispose();
        },
    };
}

export function boot_app(): { app: AppEngine; voice: VoiceEngine } {
    const app_root = document.getElementById('app');
    if (!app_root) {
        throw new Error('Missing #app root element');
    }
    const is_electron = /electron/i.test(navigator.userAgent);
    // eslint-disable-next-line prefer-const
    let app_ref!: AppEngine;
    const voice = create_voice_engine({
        hardware: create_browser_hardware(),
        get_device_settings: () => app_ref.get_settings(),
        create_filtered_audio: (stream) =>
            create_sound_reader(stream, {
                get_settings: () => app_ref.get_settings(),
                on_talking_change: (talking) => {
                    const session = voice.get_session();
                    if (session) {
                        app_ref.get_client(session.profile_id)?.send.peer_device_state({ talking });
                    }
                },
            }),
        signal_sink: {
            send_peer_video: (conn_id: ConnUUID, to, payload) => {
                app_ref.get_client(conn_id)?.send.peer_video(payload, to);
            },
            send_device_state: (conn_id: ConnUUID, state) => {
                app_ref.get_client(conn_id)?.send.peer_device_state(state);
            },
        },
    });
    const SETTINGS_STORAGE_KEY = 'rebuttal_client_settings';
    let initial_settings: Partial<AppSettingsSnapshot> | undefined;
    try {
        const raw_settings = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
        if (raw_settings) {
            initial_settings = JSON.parse(raw_settings) as Partial<AppSettingsSnapshot>;
        }
    } catch (e) {
        console.log("No client preferences in localstorage: ", e);
    }

    const app = create_app_engine({
        voice,
        initial_settings,
        on_settings_persisted: (settings) => {
            try {
                window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
            } catch (e) {
                console.log("Unable to store in localstorage: ", e);
            }
        },
        probe_server: probe_server_ws,
        profile_store: is_electron
            ? {
                load: () => window.ipc?.invoke<Record<string, SavedProfile>>('profiles:load') ?? Promise.resolve(null),
                upsert: async (profile) => {
                    await window.ipc?.invoke('profiles:upsert', profile);
                },
                remove: async (profile_id) => {
                    await window.ipc?.invoke('profiles:delete', profile_id);
                },
            }
            : undefined,
        create_client: (profile_id, url, credentials) =>
            create_client_engine({
                profile_id,
                hostname: url,
                credentials,
                voice,
                is_electron,
                create_socket: create_browser_socket,
            }),
    });
    app_ref = app;
    app.on('app:settings_changed', ({ changed_keys }) => {
        if (changed_keys.includes('blur_user')) {
            void voice.dispatch({ type: 'VOICE_REFRESH_MEDIA' });
        }
    });

    const window_managers = new Map<ConnUUID, WindowManager>();
    const server_settings_ui = mount_server_settings_view({
        app,
        is_electron,
        get_window_manager: (conn_id) => window_managers.get(conn_id),
    });
    const overlay_bridge = mount_overlay_bridge({
        app,
        voice,
        is_electron,
    });

    mount_app_shell({
        app,
        voice,
        root: app_root,
        is_electron,
        on_theme_loaded: () => overlay_bridge.sync(),
        mount_client: (client, host, server_pane) =>
            mount_full_client(
                app,
                client,
                host,
                server_pane,
                is_electron,
                window_managers,
                server_settings_ui,
                overlay_bridge,
            ),
    });
    if (is_electron) {
        void app.dispatch({ type: 'APP_RESTORE_PROFILES' });
    } else {
        const page_url = new URL(window.location.href);
        const invite = page_url.searchParams.get('invite') ?? undefined;
        const ws_proto = page_url.protocol === 'https:' ? 'wss:' : 'ws:';
        const server_url = new URL(`${ws_proto}//${page_url.host}/ipc`);
        void app.dispatch({
            type: 'APP_ATTACH_CLIENT',
            profile_id: '3d1462c5-9346-4aed-8813-36a63ed5c3f4',
            url: server_url,
            credentials: { autoconnect: false, invite },
            activate: true,
        });
    }
    return { app, voice };
}
