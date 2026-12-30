// Instance of types.ts RebuttalApp
import {
    type AppSettings,
    type RebuttalClient,
    type RebuttalApp,
    type Theme,
    type FullscreenMetadata,
    type ContextMenuItem,
    type ReconstituteValues,
    type AudioList,
    type AppHTML,
    type ClientCredentials,
    type exact_device,
    type RebuttalClientInternal,
    type SavedProfile,
} from "./types.ts";
import { create_app_settings } from "./app_settings";
import app_context_menu_item from "../templates/app_context_menu_item.html";
import { v4 as uuidv4 } from 'uuid';
import { create_client } from "./client";
import { parser } from "./parser";
import { create_sound_reader } from "./sound_reader";
import { init_settings_ui } from "./settings_ui";
import { init_server_settings_ui } from "./server_settings_ui";
import { ConnUUID } from "../../protocol/iface/v0/shared.iface.ts";
import { OverlayConfigPayload, OverlayPeerPayload, OverlayThemePayload, OverlayUpdatePayload } from "./overlay-types.ts";
import { clear_all_overlay_videos, start_overlay_video_sampler } from "./overlay-video.ts";
import generated_theme_presets from "./generated_theme_presets.json";

export function create_app(no_init = false) {
    // Functions in Internal app should not be called from outside and are intended ONLY to assist readability and deduplication

    // Is there a better test? This functions but might be a bad idea.
    const electron_check = /electron/i.test(navigator.userAgent);

    const app_settings = create_app_settings();

    const themes = [
        {
            "id": "accounting",
            "name": "Accounting department",
            "description": "A straightforward theme for those with no joy left in their lives"
        },
        {
            "id": "aspiringwebdev",
            "name": "Aspiring WebDev",
            "description": "A theme as dark as your prospects of releasing a hit new Web App and become an overnight billionaire"
        },
        {
            "id": "bubblegum",
            "name": "Bubblegum (default)",
            "description": "A light hearted theme for those with a weak disposition"
        }
    ];
    const server_list = <HTMLDivElement>document.getElementById("serverpane");
    const server_img = <HTMLImageElement>document.getElementById("serverbutton");
    const server_add_input = <HTMLInputElement>document.getElementById("add_server_host");
    const server_add_form = <HTMLFormElement>document.getElementById("add_server_form");
    const server_add_remember_password = <HTMLInputElement>document.getElementById("add_server_host_remember_password");
    const server_add_auto_connect = <HTMLInputElement>document.getElementById("add_server_host_connect_on_start");
    const popup_custom_outer = <HTMLDivElement>document.getElementById("popupcustomouter");
    const fullscreen_div = <HTMLDivElement>document.getElementById("fullscreen-video-popup-container");
    const context_menu = <HTMLDivElement>document.getElementById("contextmenu");
    const context_menu_outer = <HTMLDivElement>document.getElementById('contextmenuouter');
    const toggle_webcam_img = <HTMLImageElement>document.getElementById('toggleWebcam');
    const toggle_mic_img = <HTMLImageElement>document.getElementById('toggleMute');
    const toggle_livestream_img = <HTMLImageElement>document.getElementById('toggleScreenShare');
    const disconnect_img = <HTMLImageElement>document.getElementById('hangup');
    const settings_img = <HTMLImageElement>document.getElementById('settingbutton')
    const server_settings_img = <HTMLImageElement>document.getElementById('serverbutton');
    const hang_up_img = <HTMLImageElement>document.getElementById("hangup");
    const add_server_tab = <HTMLImageElement>document.getElementById("onemoreserver");
    const all_client_content = <HTMLDivElement>document.getElementById("appWindow");
    type RebuttalAppInternal = RebuttalApp & {
        client_list: Map<ConnUUID, RebuttalClient>,
        el: AppHTML,
        parser: typeof parser,
        active_tab: ConnUUID | null,
        allow_mic: boolean,
        allow_webcam: boolean,
        available_mic: boolean,
        available_webcam: boolean,
        allow_livestream_video: boolean,
        allow_livestream_audio: boolean,
        refresh_device_availability: () => Promise<void>,
        speaker_suppressed: boolean,
        local_webcam_stream: MediaStream | null,
        local_live_stream: MediaStream | null,
        local_filtered_stream: MediaStream | null,
        themes: Theme[],
        settings: AppSettings,
        fullscreen_metadata: FullscreenMetadata | null,
        soundlist: AudioList,
        add_client: (e: Event) => boolean,
        hide_all_tabs: () => void,
        show_tab: (hostname: ConnUUID | null) => void
        init: () => void,
    };

    const app: RebuttalAppInternal = {
        el: {
            hang_up_img,
            server_img,
            fullscreen_div,
            popup_custom_outer,
            context_menu,
            context_menu_outer,
            toggle_webcam_img,
            toggle_mic_img,
            toggle_livestream_img,
            disconnect_img,
            settings_img,
            server_settings_img,
            server_list,
            server_add_input,
            server_add_form,
            server_add_remember_password,
            server_add_auto_connect,
            add_server_tab,
            all_client_content,
        },
        themes: themes,
        client_list: new Map(),
        active_tab: null,
        allow_webcam: false,
        allow_mic: false,
        available_mic: true,
        available_webcam: true,
        allow_livestream_video: false,
        allow_livestream_audio: false,
        speaker_suppressed: false,
        local_filtered_stream: null,
        local_webcam_stream: null,
        local_live_stream: null,
        settings: app_settings,
        fullscreen_metadata: null,
        soundlist: {},
        parser: parser,

        get_parser: function (): typeof parser {
            return this.parser;
        },
        hide_all_tabs: function (): void {
            for (const tab of this.el.all_client_content.childNodes) {
                if (tab instanceof HTMLElement) {
                    tab.style.display = 'none';
                }
            }
        },
        show_tab: function (id: ConnUUID | null): void {

            this.hide_all_tabs();
            let tab = document.getElementById(id + "-client-view");
            if (id == null) {
                tab = document.getElementById("appaddserver");
            }
            if (tab && tab instanceof HTMLElement) {
                tab.style.display = '';
            }
            if (id != null) {
                const client = this.get_client(id);
                if (client != null) {
                    //client.populate_room();
                    //client.populate_room_list();
                    //client.populate_user_list();
                }
            }

        },
        add_tab: function (element: HTMLImageElement) {
            this.el.server_list.appendChild(element);
        },
        remove_tab: function (id: ConnUUID) {
            if (this.active_tab == id) {
                this.show_tab(null);
            }
            const server_logo = document.getElementById(id + "-server-icon");
            if (server_logo) {
                this.el.server_list.removeChild(server_logo);
            }
            const client_view = document.getElementById(id + "-client-view");
            if (client_view) {
                client_view.remove();
            }
            this.client_list.delete(id);
            if (this.is_running_in_electron()) {
                void window.ipc?.invoke("profiles:delete", id);
            }
        },
        get_all_clients: function (): MapIterator<RebuttalClient> {
            return this.client_list.values();
        },
        get_client: function (id: ConnUUID): RebuttalClient | null {
            for (const client of this.client_list.values()) {
                if (client.get_connection_id() == id) {
                    return client;
                }
            }
            return null;
        },
        set_active_tab: function (id: ConnUUID | null): void {
            this.active_tab = id;
            this.hide_all_tabs();
            if (id == null) {
                this.show_tab(null);
                this.update_device_state();
                return;
            }
            this.show_tab(id);
            this.update_device_state();
        },
        set_theme(theme: string) {
            if (this.get_settings().get_theme() !== theme) {
                this.get_settings().set_theme(theme);
            }
            // Change CSS
            const oldlinks = document.getElementsByTagName('link');
            const head = document.getElementsByTagName('head')[0];
            for (const link of oldlinks) {
                head.removeChild(link);
            }

            const newlink = document.createElement('link');
            newlink.setAttribute('rel', 'stylesheet');
            newlink.setAttribute('type', 'text/css');
            newlink.setAttribute('href', 'css/' + theme + '.css');
            newlink.onload = () => {
                this.sync_overlay();
            };
            head.appendChild(newlink);

            // Change IMGs!
            const oldimg = document.getElementsByTagName('img');
            for (const img of oldimg) {
                if ('src' in img.dataset) {
                    img.src = 'img/' + theme + '/' + img.dataset.src;
                }
            }
            // And... Image inputs?
            const oldimg2 = document.getElementsByTagName('input');
            for (const img of oldimg2) {
                if (img.getAttribute('type') === 'image') {
                    if ('src' in img.dataset) {
                        img.src = 'img/' + theme + '/' + img.dataset.src;
                    }
                }
            }
            this.update_device_state();
        },
        get_active_tab: function (): ConnUUID | null {
            return this.active_tab;
        },
        is_showing_server_settings: function (): boolean {
            const el = document.getElementById('popupserver');
            return el !== null && el.style.display !== 'none';
        },
        is_showing_client_settings: function (): boolean {
            const el = document.getElementById('popupsettings');
            return el !== null && el.style.display !== 'none';
        },

        has_mic(): boolean {
            if (this.local_webcam_stream == null || this.local_webcam_stream.getAudioTracks().length == 0) {
                return false;
            }
            return this.allow_mic;
        },
        has_webcam(): boolean {
            if (this.local_webcam_stream == null || this.local_webcam_stream.getVideoTracks().length == 0) {
                return false;
            }
            return this.allow_webcam;
        },
        has_live_stream(): boolean {
            if (this.local_live_stream == null) {
                return false;
            }
            return this.allow_livestream_video;
        },
        has_live_stream_audio(): boolean {
            // TODO Also check if livestream has no audio channel
            if (this.local_live_stream == null) {
                return false;
            }
            return this.allow_livestream_audio;
        },
        create_audio_constraints() {
            let device_id: string | undefined | null | exact_device = this.get_settings().get_audio_device();
            device_id = (device_id === 'undefined') ? 'none' : device_id;
            device_id = (device_id !== 'none') ? { exact: device_id } : undefined;
            const a = {
                sampleSize: 16,
                channelCount: 1,
                echoCancellation: this.get_settings().get_audio_echo_cancel(),
                noiseSuppression: this.get_settings().get_audio_noise_suppress(),
                deviceId: device_id
            };
            return a;
        },
        create_video_constraints() {
            let device_id: string | undefined | null | exact_device = this.get_settings().get_camera_device();
            device_id = (device_id === 'undefined') ? 'none' : device_id;
            device_id = (device_id !== 'none') ? { exact: device_id } : undefined;
            const a = {
                width: { min: 640, ideal: 1280 },
                height: { min: 400, ideal: 720 },
                framerate: 30,
                deviceId: device_id
            };
            return a;
        },
        create_constraints() {
            const constraints = {
                video: this.create_video_constraints(),
                audio: this.create_audio_constraints()
            };
            return constraints;
        },
        close_livestream() {
            if (this.local_live_stream == null) { return; }
            this.local_live_stream.getTracks().forEach(track => track.stop());
            this.local_live_stream = null;
            for (const client of this.get_all_clients()) {
                if (client.get_current_voice_room() != null) {
                    client.send.peer_device_state({ livestream: null });
                    void client.replace_all_peer_media();
                }
            }
        },
        ensure_livestream_permission() {
            if (!this.allow_livestream_video) {
                this.close_livestream();
                return;
            }
            if (this.local_live_stream == null) {
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                const constraints: any = {
                    video: {
                        displaySurface: "window"
                    },
                    audio: {
                        suppressLocalAudioPlayback: false,
                    },
                    surfaceSwitching: 'include',
                    systemAudio: 'exclude',
                    selfBrowserSurface: 'exclude',
                    monitorTypeSurfaces: 'exclude',
                };
                // Fighting the type checker here. It thinks some newer options aren't valid
                navigator.mediaDevices
                    // eslint-disable-next-line @typescript-eslint/no-unsafe-argument
                    .getDisplayMedia(constraints)
                    .then(stream => {
                        this.local_live_stream = stream;
                        const video_track = stream.getVideoTracks()[0];
                        const livelabel = video_track?.label || "Screen Share";
                        stream.getVideoTracks()[0]?.addEventListener('ended', () => {
                            this.allow_livestream_video = false;
                            this.close_livestream();
                            this.update_device_state();
                        });
                        for (const client of this.get_all_clients()) {
                            if (client.get_current_voice_room() != null) {
                                client.send.peer_device_state({ livestream: livelabel });
                                void client.replace_all_peer_media();
                            }
                        }
                        this.update_device_state();
                    }).catch(() => {
                        this.allow_livestream_video = false;
                        this.update_device_state();
                    });
            }
        },
        close_webcam_device() {
            if (this.local_webcam_stream == null) { return; }
            this.local_webcam_stream.getTracks().forEach(track => track.stop());
            this.local_webcam_stream = null;
            this.local_filtered_stream = null;
            for (const client of this.get_all_clients()) {
                void client.replace_all_peer_media();
            }
        },
        stop_all_devices() {
            this.allow_mic = false;
            this.allow_webcam = false;
            this.allow_livestream_video = false;
            this.allow_livestream_audio = false;
            this.close_webcam_device();
            this.close_livestream();
            this.update_device_state();
        },
        async refresh_device_availability() {
            if (!navigator.mediaDevices?.enumerateDevices) {
                return;
            }
            try {
                const devices = await navigator.mediaDevices.enumerateDevices();
                this.available_mic = devices.some((d) => d.kind === 'audioinput');
                this.available_webcam = devices.some((d) => d.kind === 'videoinput');
                if (!this.available_mic) {
                    this.allow_mic = false;
                }
                if (!this.available_webcam) {
                    this.allow_webcam = false;
                }
                this.update_device_state();
            } catch (err) {
                console.warn('Unable to enumerate media devices:', err);
            }
        },
        ensure_device_permission() {
            if (!this.allow_webcam && !this.allow_mic) {
                return;
            }

            const has_video_track = this.local_webcam_stream != null && this.local_webcam_stream.getVideoTracks().length > 0;
            const has_audio_track = this.local_webcam_stream != null && this.local_webcam_stream.getAudioTracks().length > 0;

            const needs_video = this.allow_webcam && !has_video_track;
            const needs_audio = this.allow_mic && !has_audio_track;

            if (!needs_video && !needs_audio) {
                return;
            }

            const constraints: MediaStreamConstraints = {
                video: needs_video ? this.create_video_constraints() : false,
                audio: needs_audio ? this.create_audio_constraints() : false,
            };

            navigator.mediaDevices
                .getUserMedia(constraints)
                .then(new_stream => {
                    if (this.local_webcam_stream == null) {
                        this.local_webcam_stream = new_stream;
                    } else {
                        for (const track of new_stream.getTracks()) {
                            this.local_webcam_stream.addTrack(track);
                        }
                    }

                    if (needs_audio && this.local_webcam_stream.getAudioTracks().length > 0) {
                        this.local_filtered_stream = create_sound_reader(this.local_webcam_stream);
                    }

                    this.update_device_state();
                    for (const client of this.get_all_clients()) {
                        void client.replace_all_peer_media();
                    }
                    return navigator.mediaDevices.enumerateDevices();
                })
                .then((devices) => {
                    if (devices) console.log(devices);
                })
                .catch((err: unknown) => {
                    console.error("Failed to acquire media devices:", err);
                    const is_not_found = err instanceof DOMException && err.name === 'NotFoundError';
                    if (needs_video) {
                        this.allow_webcam = false;
                        if (is_not_found) {
                            this.available_webcam = false;
                        }
                        this.update_device_state();
                        if (needs_audio) {
                            this.ensure_device_permission();
                        }
                    } else if (needs_audio) {
                        this.allow_mic = false;
                        if (is_not_found) {
                            this.available_mic = false;
                        }
                        this.update_device_state();
                    }
                    void this.refresh_device_availability();
                });
        },
        toggle_allow_mic() {
            if (!this.available_mic && !this.allow_mic) {
                void this.refresh_device_availability().then(() => {
                    if (this.available_mic) {
                        this.allow_mic = true;
                        this.ensure_device_permission();
                        this.update_device_state();
                        for (const client of this.get_all_clients()) {
                            void client.replace_all_peer_media();
                        }
                    }
                });
                return;
            }
            this.allow_mic = !this.allow_mic;
            this.ensure_device_permission();
            this.update_device_state();
            for (const client of this.get_all_clients()) {
                void client.replace_all_peer_media();
            }
        },
        toggle_allow_webcam() {
            if (!this.available_webcam && !this.allow_webcam) {
                void this.refresh_device_availability().then(() => {
                    if (this.available_webcam) {
                        this.allow_webcam = true;
                        this.ensure_device_permission();
                        this.update_device_state();
                    }
                });
                return;
            }
            this.allow_webcam = !this.allow_webcam;
            this.ensure_device_permission();
            this.update_device_state();
        },
        toggle_allow_livestream() {
            this.allow_livestream_video = !this.allow_livestream_video;
            this.ensure_livestream_permission();
            this.update_device_state();
        },
        toggle_allow_livestream_audio() {
            this.allow_livestream_audio = !this.allow_livestream_audio;
            this.update_device_state();
        },
        is_running_in_electron: function (): boolean {
            return electron_check;
        },
        get_settings: function (): AppSettings {
            return this.settings;
        },
        play_sound: function (sound_name: string) {
            const sfx_volume = this.settings.get_sfx_volume();
            const s = this.soundlist[sound_name];
            if (s != null) {
                console.log("Playing sound for '" + sound_name + "' at volume : " + sfx_volume);
                s.volume = sfx_volume;
                s.play().catch((err) => { console.log("Error playing sound : " + err) });

            } else {
                console.log("No sound for '" + sound_name + "'");
            }
        },
        set_sound_theme(theme: string) {
            const sounds = ['login', 'disconnect', 'voicejoin', 'voiceleave', 'streamjoin', 'streamleave', 'newmessage'];
            this.soundlist = {};
            for (const sound of sounds) {
                const s = new Audio('snd/' + theme + '/' + sound);
                s.loop = false;
                this.soundlist[sound] = s;
            }
        },
        get_local_filtered_stream: function (): MediaStream | null {
            return this.local_filtered_stream;
        },
        get_local_live_stream: function (): MediaStream | null {
            return this.local_live_stream;
        },
        get_local_webcam_stream: function (): MediaStream | null {
            return this.local_webcam_stream;
        },
        update_themes: function (new_themes: Theme[]) {
            this.themes = new_themes;
        },
        set_fullscreen_element(element: HTMLElement, metadata: FullscreenMetadata) {
            if (this.fullscreen_metadata == null) {
                this.fullscreen_metadata = metadata;
                this.el.fullscreen_div.replaceChildren(element);
                this.el.fullscreen_div.style.display = "flex";
            }
        },
        close_fullscreen() {
            if (this.fullscreen_metadata) {
                this.el.fullscreen_div.style.display = "none";
                if (this.fullscreen_metadata.closed_callback) {
                    this.fullscreen_metadata.closed_callback();
                }
                this.el.fullscreen_div.replaceChildren();
                this.fullscreen_metadata = null;
            }
        },
        get_fullscreen_metadata() {
            return this.fullscreen_metadata;
        },
        update_device_state() {
            // Alert all clients just incase
            for (const client of this.client_list.values()) {
                client.update_device_state();
            }
            const settings_bar = this.el.settings_img.parentElement;
            if (settings_bar) {
                const bar_left = settings_bar.getBoundingClientRect().left;
                for (const input_form of document.querySelectorAll<HTMLElement>('.chatroominput')) {
                    const host = input_form.parentElement;
                    if (!host) continue;
                    const overlap = Math.max(0, host.getBoundingClientRect().right - bar_left);
                    input_form.style.setProperty('--settings-bar-width', `${overlap}px`);
                }
            }
            if (this.local_live_stream) {
                for (const audio of this.local_live_stream.getAudioTracks()) {
                    audio.enabled = this.allow_livestream_audio;
                };
                for (const video of this.local_live_stream.getVideoTracks()) {
                    video.enabled = this.allow_livestream_video;
                };
            }

            const active_client = this.active_tab !== null ? this.get_client(this.active_tab) : null;
            const in_voice = active_client !== null
                ? active_client.get_current_voice_room() !== null
                : Array.from(this.client_list.values()).some((c) => c.get_current_voice_room() !== null);
            const voice_display = in_voice ? '' : 'none';

            this.el.toggle_mic_img.classList.toggle('device-unavailable', !this.available_mic);
            this.el.toggle_mic_img.title = this.available_mic
                ? 'Toggle Microphone'
                : 'No microphone detected';

            this.el.toggle_webcam_img.classList.toggle('device-unavailable', !this.available_webcam);
            this.el.toggle_webcam_img.title = this.available_webcam
                ? 'Toggle Webcam'
                : 'No camera detected';
            this.el.toggle_livestream_img.style.display = voice_display;
            this.el.hang_up_img.style.display = voice_display;

            this.el.toggle_mic_img.src = "img/" + this.get_settings().get_theme() + (this.has_mic() ? "/micon.svg" : "/micoff.svg");
            this.el.toggle_webcam_img.src = "img/" + this.get_settings().get_theme() + (this.has_webcam() ? "/webcamon.svg" : "/webcamoff.svg");
            this.el.toggle_livestream_img.src = "img/" + this.get_settings().get_theme() + (this.has_live_stream() ? "/screenon.svg" : "/screenoff.svg");

            this.el.toggle_mic_img.dataset.src = this.has_mic() ? "micon.svg" : "micoff.svg";
            this.el.toggle_webcam_img.dataset.src = this.has_webcam() ? "webcamon.svg" : "webcamoff.svg";
            this.el.toggle_livestream_img.dataset.src = this.has_live_stream() ? "screenon.svg" : "screenoff.svg";

            // Filter our streams to match
            if (this.local_webcam_stream) {
                for (const audio of this.local_webcam_stream.getAudioTracks()) {
                    audio.enabled = this.allow_mic;
                };
                for (const video of this.local_webcam_stream.getVideoTracks()) {
                    video.enabled = this.allow_webcam;
                };
            }
            this.sync_overlay();
        },
        sync_overlay() {
            if (!this.is_running_in_electron() || !window.ipc?.send) {
                return;
            }

            const s = this.get_settings();
            const root_style = getComputedStyle(document.documentElement);
            const body_style = getComputedStyle(document.body);
            const server_pane = this.el.server_list;

            const override_theme = s.get_overlay_theme();
            const theme_presets = generated_theme_presets as Record<
                string,
                { bg: string; text: string; talking: string; rounded: boolean; font: string }
            >;
            const preset = override_theme !== "client" ? theme_presets[override_theme] : undefined;

            const bg_color = preset
                ? preset.bg
                : (server_pane ? getComputedStyle(server_pane).backgroundColor : body_style.backgroundColor);
            const text_color = preset ? preset.text : body_style.color;
            const talking_color = preset
                ? preset.talking
                : (root_style.getPropertyValue('--theme-talking').trim() || text_color);
            const rounded = preset
                ? preset.rounded
                : (root_style.getPropertyValue('--theme-rounded').trim() !== '0');

            const overlay_font = s.get_overlay_font();
            const client_font_pref = s.get_font();
            const font_family = (overlay_font && overlay_font !== "client")
                ? overlay_font
                : (preset
                    ? preset.font
                    : ((client_font_pref && client_font_pref.trim().length > 0) ? client_font_pref.trim() : body_style.fontFamily));

            const theme: OverlayThemePayload = {
                font_family,
                bg_color,
                text_color,
                talking_color,
                rounded,
            };

            const config: OverlayConfigPayload = {
                position: s.get_overlay_position(),
                font_size: s.get_overlay_font_size(),
                avatar_size: s.get_overlay_avatar_size(),
                max_videos: s.get_overlay_max_videos(),
                show_own_video: s.get_overlay_show_own_video(),
            };


            let voice_client: RebuttalClient | null = null;
            for (const client of this.client_list.values()) {
                if (client.get_current_voice_room() !== null) {
                    voice_client = client;
                    break;
                }
            }

            if (!voice_client) {
                clear_all_overlay_videos();
                const payload: OverlayUpdatePayload = {
                    in_voice: false,
                    peers: [],
                    theme,
                    config,
                };
                window.ipc.send("overlay:update", payload);
                return;
            }

            const voice_room = voice_client.get_current_voice_room();
            const stage_focused = voice_room?.type === 'stage' ? new Set(voice_room.focused) : null;
            const peers: OverlayPeerPayload[] = [];

            const my_peer_id = voice_client.get_peer_id();
            const my_user_uuid = voice_client.get_user_uuid();
            const my_user = voice_client.get_user_by_uuid(my_user_uuid);

            if (my_peer_id && (!stage_focused || stage_focused.has(my_peer_id))) {
                peers.push({
                    peer_id: my_peer_id,
                    name: my_user?.name || voice_client.get_user_name() || "Me",
                    avatar_url: my_user?.avatar || undefined,
                    talking: false,
                    muted: !this.has_mic(),
                    deafened: this.speaker_suppressed,
                    webcam: this.has_webcam(),
                    livestream: this.has_live_stream(),
                    watching_me: false,
                });
            }

            const internal_client = voice_client as RebuttalClientInternal;
            for (const [peer_id, session] of internal_client.peers.entries()) {
                if (peer_id === my_peer_id) continue;
                if (stage_focused && !stage_focused.has(peer_id)) continue;
                const user = voice_client.get_user_by_peer_id(peer_id);
                const dev = session.device_state;
                peers.push({
                    peer_id,
                    name: user?.name || peer_id,
                    avatar_url: user?.avatar || undefined,
                    talking: Boolean(dev?.talking),
                    muted: dev ? !dev.audio : false,
                    deafened: false,
                    webcam: Boolean(dev?.webcam),
                    livestream: Boolean(dev?.livestream),
                    watching_me: Boolean(session.watching_me),
                });
            }

            const payload: OverlayUpdatePayload = {
                in_voice: true,
                peers,
                theme,
                config,
            };
            window.ipc.send("overlay:update", payload);
        },
        show_context_menu(list: ContextMenuItem[], e: MouseEvent) {
            this.el.context_menu.replaceChildren();
            let x = 0;
            let y = 0;
            if (e.pageX && e.pageY) {
                x = e.pageX; y = e.pageY;
            } else if (e.clientX && e.clientY) {
                x = e.clientX + (document.documentElement.scrollLeft ?
                    document.documentElement.scrollLeft :
                    document.body.scrollLeft);
                y = e.clientY + (document.documentElement.scrollTop ?
                    document.documentElement.scrollTop :
                    document.body.scrollTop);
            } else {
                return;
            }

            this.el.context_menu.style.display = 'none';
            if (x < (window.innerWidth / 2)) {
                x = x + 2;
                this.el.context_menu.style.left = x + "px"
                this.el.context_menu.style.right = '';
            } else {
                x = x - 2;
                this.el.context_menu.style.right = (window.innerWidth - x) + "px"
                this.el.context_menu.style.left = '';
            }
            if (y < (window.innerHeight / 2)) {
                y = y + 2;
                this.el.context_menu.style.top = y + "px"
                this.el.context_menu.style.bottom = '';
            } else {
                y = y - 2;
                this.el.context_menu.style.bottom = (window.innerHeight - y) + "px"
                this.el.context_menu.style.top = '';
            }
            for (const item of list) {
                const uuid = uuidv4();
                const itemdiv = this.reconstitute(app_context_menu_item, { text: item.text, uuid: uuid, slidervalue: "" + item.slider });
                const slider = <HTMLInputElement>(itemdiv.getElementsByClassName("slider")[0]);
                const slider_label = <HTMLLabelElement>(itemdiv.getElementsByClassName("slider-label")[0]);
                const text = <HTMLDivElement>(itemdiv.getElementsByClassName("con-text")[0]);
                if ('slider' in item) {
                    slider.id = 'volumeslider';
                    slider.type = 'range';
                    slider.min = '0.0';
                    slider.max = '1.0';
                    slider.step = '0.01';
                    slider.value = "" + item.slider;
                    slider.oninput = item.callback;
                    slider.style.display = '';
                    slider_label.style.display = '';
                    text.style.display = 'none';
                } else {
                    text.innerText = item.text;
                    if ('callback' in item) {
                        itemdiv.onclick = () => { this.close_context_menu(); item.callback(); };
                    }
                    if (item.class && item.class.trim().length > 0) {
                        itemdiv.classList.add(item.class);
                    }
                    slider.style.display = 'none';
                    slider_label.style.display = 'none';
                    text.style.display = '';
                }
                this.el.context_menu.appendChild(itemdiv);
            }
            this.el.context_menu.style.display = "block";
            this.el.context_menu_outer.style.display = "block";
            this.el.context_menu_outer.onclick = (ev: MouseEvent) => {
                if (ev.target === this.el.context_menu_outer) {
                    this.close_context_menu();
                }
            };

            this.el.context_menu.onmouseleave = () => {
                this.el.context_menu.onmouseleave = null;
                this.el.context_menu.style.display = 'none';
                this.el.context_menu_outer.style.display = 'none';
            }
        },
        close_context_menu() {
            this.el.context_menu.style.display = 'none';
            this.el.context_menu_outer.style.display = 'none';
        },
        show_custom(element: HTMLElement) {
            this.el.popup_custom_outer.innerHTML = "";
            this.el.popup_custom_outer.append(element);
            this.el.popup_custom_outer.style.display = '';
        },
        hide_custom() {
            this.el.popup_custom_outer.innerHTML = "";
            this.el.popup_custom_outer.style.display = 'none';
        },
        get_or_reconstitute(id, template, values: ReconstituteValues) {
            const try_get = document.getElementById(id);
            if (try_get == null) {
                const recon = this.reconstitute(template, values);
                if (recon.id != id) {
                    throw new Error("Reconstituted HTML Does not have correct ID. Got '" + recon.id + "' expected '" + id + "'");
                }
                return recon;
            }
            return try_get;
        },
        reconstitute(input: string, values: ReconstituteValues): HTMLElement {
            const a = document.createElement("div");
            values.theme = this.get_settings().get_theme();
            for (const key of Object.keys(values)) {
                input = input.replaceAll("{{" + key + "}}", values[key]);
            }
            a.innerHTML = input;
            const value = a.firstChild;
            if (value == null) {
                throw new Error("Invalid reconstitution of HTML");
            }
            if (!(value instanceof HTMLElement)) {
                throw new Error("Invalid reconstitution of HTML");
            }
            return value;
        },
        hang_up() {
            for (const client of this.client_list.values()) {
                client.hang_up();
            }
        },
        add_client: function (e: Event) {
            e.preventDefault();
            // This form needs -at minimum- the hostname and port if not 443.
            // It MUST accept any http(s) ws(s) protocol and silently ignore
            // it must throw away the path and use /ipc
            const hostname = this.el.server_add_input.value.replace(/^(ws|wss|http|https):\/\//i, "");

            try {
                const url = new URL("wss://" + hostname);
                console.log("URL Before mangling : " + url.toString());
                // Check to see if it has an invite. This means an invite URL can be pasted right in to server hostname
                const creds: ClientCredentials = { autoconnect: false };
                const invite = url.searchParams.get("invite");
                if (invite != null) {
                    console.log("We have a UUID invite!");
                    creds.invite = invite;
                }
                url.pathname = "/ipc";
                const remember_password = Boolean(this.el.server_add_remember_password?.checked);
                const autoconnect = Boolean(this.el.server_add_auto_connect?.checked);
                const submit_btn = this.el.server_add_form.querySelector<HTMLButtonElement | HTMLInputElement>('button[type="submit"], input[type="submit"]');
                if (submit_btn) submit_btn.disabled = true;

                const probe = new WebSocket(url.href);
                const probe_timeout = window.setTimeout(() => {
                    probe.close();
                }, 8000);

                let verified = false;
                probe.onmessage = (ev) => {
                    try {
                        const msg = JSON.parse(String(ev.data)) as { type?: string; name?: string; icon?: string };
                        if (msg.type === "connect") {
                            verified = true;
                            window.clearTimeout(probe_timeout);
                            probe.close();
                            if (submit_btn) submit_btn.disabled = false;

                            const new_uuid = uuidv4();
                            const profile_conn_uuid = uuidv4();
                            creds.conn_uuid = profile_conn_uuid;
                            creds.remember_password = remember_password;
                            creds.autoconnect = autoconnect;

                            const client = create_client(new_uuid, this, url, creds);
                            if (msg.name) client.set_server_name(msg.name);
                            if (msg.icon) client.set_server_image(msg.icon);
                            this.client_list.set(new_uuid, client);

                            if (this.is_running_in_electron()) {
                                void window.ipc?.invoke("profiles:upsert", {
                                    profile_id: new_uuid,
                                    hostname: url.href,
                                    conn_uuid: profile_conn_uuid,
                                    username: "",
                                    remember_password,
                                    autoconnect,
                                    server_name: msg.name,
                                    server_image: msg.icon ? client.get_server_image() : undefined,
                                });
                            }
                            this.set_active_tab(new_uuid);
                        }
                    } catch {
                        // Ignore non-JSON frames during probe
                    }
                };

                const handle_probe_fail = () => {
                    if (verified) return;
                    window.clearTimeout(probe_timeout);
                    if (submit_btn) submit_btn.disabled = false;
                    console.warn("Unable to reach Rebuttal server at:", url.href);
                };

                probe.onerror = handle_probe_fail;
                probe.onclose = handle_probe_fail;
            } catch (e) {
                console.log("Skipping probable error server hostname : '" + hostname + "'");
                console.log(e);
            }
            return false;
        },
        init: function () {
            init_settings_ui(this, this.el.settings_img, themes);
            init_server_settings_ui(this, this.el.server_settings_img);
            this.set_theme(this.get_settings().get_theme());
            this.set_sound_theme(this.get_settings().get_sound_theme());
            this.el.fullscreen_div.onclick = () => { this.close_fullscreen() };
            this.el.toggle_mic_img.onclick = () => { this.toggle_allow_mic(); };
            this.el.toggle_webcam_img.onclick = () => { this.toggle_allow_webcam(); };
            this.el.toggle_livestream_img.onclick = () => { this.toggle_allow_livestream(); };
            this.el.hang_up_img.onclick = () => { this.hang_up() };
            const sync_input_overlap = () => {
                const settings_bar = this.el.settings_img.parentElement;
                if (!settings_bar) return;
                const bar_left = settings_bar.getBoundingClientRect().left;
                for (const input_form of document.querySelectorAll<HTMLElement>('.chatroominput')) {
                    const host = input_form.parentElement;
                    if (!host) continue;
                    const overlap = Math.max(0, host.getBoundingClientRect().right - bar_left);
                    input_form.style.setProperty('--settings-bar-width', `${overlap}px`);
                }
            };
            const settings_bar = this.el.settings_img.parentElement;
            if (settings_bar) {
                const ro = new ResizeObserver(sync_input_overlap);
                ro.observe(settings_bar);
                ro.observe(this.el.all_client_content);
                window.addEventListener('resize', sync_input_overlap, { passive: true });
            }

            const url = new URL(window.location.href);
            let id: string | undefined = undefined;
            const invite = url.searchParams.get('invite');
            if (invite) {
                id = invite;
            }
            // Callback to return to server-add page
            this.el.add_server_tab.onclick = () => {
                this.set_active_tab(null);
            }

            // Add Server Form
            this.el.server_add_form.onsubmit = (e) => { return this.add_client(e) };
            void this.refresh_device_availability();
            navigator.mediaDevices?.addEventListener('devicechange', () => {
                void this.refresh_device_availability();
            });
            if (this.is_running_in_electron()) {
                start_overlay_video_sampler(() => {
                    let active_voice_client: RebuttalClient | null = null;
                    for (const c of this.client_list.values()) {
                        if (c.get_current_voice_room() !== null) {
                            active_voice_client = c;
                            break;
                        }
                    }
                    const st = this.get_settings();
                    if (!active_voice_client) {
                        return {
                            in_electron: true,
                            in_voice: false,
                            connection_id: null,
                            my_peer_id: null,
                            max_videos: st.get_overlay_max_videos(),
                            show_own_video: st.get_overlay_show_own_video(),
                            ordered_peer_ids: [],
                        };
                    }
                    const internal = active_voice_client as RebuttalClientInternal;
                    const voice_room = active_voice_client.get_current_voice_room();
                    const stage_focused = voice_room?.type === 'stage' ? new Set(voice_room.focused) : null;
                    const remote_ids = Array.from(internal.peers.entries())
                        .filter(([id]) => !stage_focused || stage_focused.has(id))
                        .sort((a, b) => Number(Boolean(b[1].device_state?.talking)) - Number(Boolean(a[1].device_state?.talking)))
                        .map(([id]) => id);
                    const my_id = active_voice_client.get_peer_id();
                    const include_self = Boolean(my_id && (!stage_focused || stage_focused.has(my_id)));
                    const ordered_peer_ids = include_self && my_id ? [...remote_ids, my_id] : remote_ids;

                    return {
                        in_electron: true,
                        in_voice: true,
                        connection_id: active_voice_client.get_connection_id(),
                        my_peer_id: my_id,
                        max_videos: st.get_overlay_max_videos(),
                        show_own_video: st.get_overlay_show_own_video(),
                        ordered_peer_ids,
                    };
                });
                this.el.server_list.style.display = '';
                this.set_active_tab(null);

                void window.ipc?.invoke<Record<string, SavedProfile>>("profiles:load").then((profiles) => {
                    if (!profiles) return;
                    let first_profile_id: string | null = null;
                    for (const profile of Object.values(profiles)) {
                        try {
                            const saved_url = new URL(profile.hostname);
                            const client = create_client(profile.profile_id, this, saved_url, {
                                conn_uuid: profile.conn_uuid,
                                username: profile.username,
                                password: profile.password,
                                remember_password: profile.remember_password,
                                autoconnect: profile.autoconnect,
                            });
                            if (profile.username) {
                                client.el.login_name.value = profile.username;
                            }
                            if (profile.password) {
                                client.el.login_password.value = profile.password;
                            }
                            if (profile.server_name) {
                                client.set_server_name(profile.server_name);
                            }
                            if (profile.server_image) {
                                client.set_server_image(profile.server_image);
                            }
                            this.client_list.set(profile.profile_id, client);

                            if (!first_profile_id) {
                                first_profile_id = profile.profile_id;
                            }
                        } catch (err) {
                            console.error("Failed to restore saved profile:", profile.profile_id, err);
                        }
                    }
                    if (first_profile_id) {
                        this.set_active_tab(first_profile_id);
                    }
                });

            } else {
                // We are most likely in a webbrowser as part of the server hosting

                // Don't attempt any username/password store as the browser will be set up to do this already... or not, as the user has decided.

                // Also don't offer any other servers as connection will be impossible to anywhere else
                this.el.server_list.style.display = 'none';

                const not_random_uuid = "3d1462c5-9346-4aed-8813-36a63ed5c3f4";
                this.client_list.set(not_random_uuid, create_client(not_random_uuid, this, url, { autoconnect: false, invite: id }));
                return;
            }
        }
    };
    if (!no_init) {
        app.init();
    }

    return app;
}