import type { ConnUUID } from 'rebuttal-protocol/iface/v0/shared.iface';
import { resolve_theme_variant } from '../app/app_engine';
import type { AppEngine } from '../app/types';
import type { ClientEngine } from '../client/types';
import type { VoiceEngine } from '../voice/types';
import { mount_client_settings_view } from './client_settings_view';
import { collect_refs } from './dom';

export interface MountedClientSlot {
    root: HTMLElement;
    icon?: HTMLImageElement;
    dispose(): void;
}

export interface AppShellDeps {
    app: AppEngine;
    voice: VoiceEngine;
    root: HTMLElement;
    is_electron: boolean;
    on_theme_loaded?: () => void;
    mount_client: (client: ClientEngine, host: HTMLElement, server_pane: HTMLElement) => MountedClientSlot;
}

export interface AppShell {
    dispose(): void;
}

type AppShellRefKey =
    | 'contextmenuouter'
    | 'contextmenu'
    | 'fullscreen-video-popup-container'
    | 'toggleWebcam'
    | 'toggleMute'
    | 'toggleScreenShare'
    | 'hangup'
    | 'settingbutton'
    | 'serverbutton'
    | 'serverpane'
    | 'onemoreserver'
    | 'appWindow'
    | 'appaddserver'
    | 'add_server_form'
    | 'add_server_host'
    | 'add_server_host_remember_password'
    | 'add_server_host_connect_on_start'
    | 'popupcustomouter'
    | 'popupserver'
    | 'popupsettings';

const SOUND_NAMES = [
    'login',
    'disconnect',
    'voicejoin',
    'voiceleave',
    'streamjoin',
    'streamleave',
    'newmessage',
] as const;

export function mount_app_shell(deps: AppShellDeps): AppShell {
    const refs = collect_refs<AppShellRefKey>(deps.root);
    const mounted_clients = new Map<ConnUUID, MountedClientSlot>();
    let sound_cache: Record<string, HTMLAudioElement> = {};
    let loaded_sound_theme = '';

    const toggle_webcam = refs.toggleWebcam as HTMLImageElement;
    const toggle_mute = refs.toggleMute as HTMLImageElement;
    const toggle_screenshare = refs.toggleScreenShare as HTMLImageElement;
    const hangup_btn = refs.hangup as HTMLImageElement;
    const server_pane = refs.serverpane;
    const add_server_tab = refs.onemoreserver;
    const app_window = refs.appWindow;
    const add_server_pane = refs.appaddserver;
    const add_server_form = refs.add_server_form as HTMLFormElement;
    const add_server_host = refs.add_server_host as HTMLInputElement;
    const add_server_remember = refs.add_server_host_remember_password as HTMLInputElement;
    const add_server_autoconnect = refs.add_server_host_connect_on_start as HTMLInputElement;

    server_pane.style.display = deps.is_electron ? '' : 'none';

    const settings_ui = mount_client_settings_view({
        app: deps.app,
        popup_root: refs.popupsettings,
        open_btn: refs.settingbutton,
        is_electron: deps.is_electron,
    });

    const sync_composer_clearance = (): void => {
        const settings_bar = toggle_mute.parentElement;
        if (!settings_bar) return;
        const bar_left = settings_bar.getBoundingClientRect().left;
        for (const input_form of deps.root.querySelectorAll<HTMLElement>('.chatroominput')) {
            const host = input_form.parentElement;
            if (!host) continue;
            const overlap = Math.max(0, host.getBoundingClientRect().right - bar_left);
            input_form.style.setProperty('--settings-bar-width', `${overlap}px`);
        }
    };

    const apply_theme = (theme: string): void => {
        const head = document.head;
        for (const link of [...head.querySelectorAll('link[rel="stylesheet"]')]) {
            link.remove();
        }
        const next_link = document.createElement('link');
        next_link.rel = 'stylesheet';
        next_link.type = 'text/css';
        next_link.href = `css/${theme}.css`;
        next_link.onload = () => {
            deps.on_theme_loaded?.();
        };
        head.appendChild(next_link);

        for (const img of deps.root.querySelectorAll<HTMLImageElement>('img[data-src]')) {
            if (img.dataset.src) {
                img.src = `img/${theme}/${img.dataset.src}`;
            }
        }
        for (const input of deps.root.querySelectorAll<HTMLInputElement>('input[type="image"][data-src]')) {
            if (input.dataset.src) {
                input.src = `img/${theme}/${input.dataset.src}`;
            }
        }
    };

    const load_sound_theme = (theme: string): void => {
        if (loaded_sound_theme === theme) {
            return;
        }
        loaded_sound_theme = theme;
        sound_cache = {};
        for (const name of SOUND_NAMES) {
            const audio = new Audio(`snd/${theme}/${name}`);
            audio.loop = false;
            sound_cache[name] = audio;
        }
    };

    const sync_toolbar_state = (): void => {
        const settings = deps.app.get_settings();
        const theme = settings.theme;
        const local = deps.voice.get_local_devices();
        const session = deps.voice.get_session();
        const in_voice = session !== null;

        toggle_mute.classList.toggle('device-unavailable', !local.available_mic);
        toggle_mute.title = local.available_mic ? 'Toggle Microphone' : 'No microphone detected';
        const mic_icon = local.mic ? 'micon.svg' : 'micoff.svg';
        toggle_mute.dataset.src = mic_icon;
        toggle_mute.src = `img/${theme}/${mic_icon}`;

        toggle_webcam.classList.toggle('device-unavailable', !local.available_webcam);
        toggle_webcam.title = local.available_webcam ? 'Toggle Webcam' : 'No camera detected';
        const cam_icon = local.webcam ? 'webcamon.svg' : 'webcamoff.svg';
        toggle_webcam.dataset.src = cam_icon;
        toggle_webcam.src = `img/${theme}/${cam_icon}`;

        const screen_icon = local.livestream ? 'screenon.svg' : 'screenoff.svg';
        toggle_screenshare.dataset.src = screen_icon;
        toggle_screenshare.src = `img/${theme}/${screen_icon}`;
        toggle_screenshare.style.display = in_voice ? '' : 'none';
        hangup_btn.style.display = in_voice ? '' : 'none';
        sync_composer_clearance();
    };

    const sync_active_tab = (conn_ids: ConnUUID[], active_conn_id: ConnUUID | null): void => {
        const active_set = new Set(conn_ids);

        for (const [id, slot] of [...mounted_clients.entries()]) {
            if (!active_set.has(id)) {
                slot.dispose();
                slot.root.remove();
                slot.icon?.remove();
                mounted_clients.delete(id);
            }
        }

        for (const id of conn_ids) {
            if (!mounted_clients.has(id)) {
                const client = deps.app.get_client(id);
                if (client) {
                    const slot = deps.mount_client(client, app_window, server_pane);
                    mounted_clients.set(id, slot);
                }
            }
        }

        add_server_pane.style.display = active_conn_id === null ? '' : 'none';
        for (const [id, slot] of mounted_clients.entries()) {
            slot.root.style.display = id === active_conn_id ? '' : 'none';
        }
        sync_composer_clearance();
    };

    toggle_mute.onclick = () => {
        void deps.voice.dispatch({ type: 'VOICE_TOGGLE_MIC' });
    };
    toggle_webcam.onclick = () => {
        void deps.voice.dispatch({ type: 'VOICE_TOGGLE_WEBCAM' });
    };
    toggle_screenshare.onclick = () => {
        void deps.voice.dispatch({ type: 'VOICE_TOGGLE_LIVESTREAM' });
    };
    hangup_btn.onclick = () => {
        const session = deps.voice.get_session();
        if (!session) {
            return;
        }
        const voice_client = deps.app.get_client(session.profile_id);
        if (voice_client) {
            void voice_client.dispatch({ type: 'CLIENT_LEAVE_VOICE' });
        }
    };
    add_server_tab.onclick = () => {
        void deps.app.dispatch({ type: 'APP_SET_ACTIVE_CLIENT', profile_id: null });
    };
    add_server_form.onsubmit = (e: Event) => {
        e.preventDefault();
        void deps.app.dispatch({
            type: 'APP_ADD_CLIENT',
            raw_hostname: add_server_host.value,
            remember_password: add_server_remember.checked,
            autoconnect: add_server_autoconnect.checked,
            activate: true,
        });
    };

    window.addEventListener('resize', sync_composer_clearance);

    const unsubs = [
        deps.app.on('app:clients_changed', ({ profile_ids, active_conn_id }) => {
            sync_active_tab(profile_ids, active_conn_id);
            sync_toolbar_state();
        }),
        deps.app.on('app:settings_changed', ({ settings, changed_keys }) => {
            if (changed_keys.includes('theme') || changed_keys.includes('theme_mode')) {
                const resolved = resolve_theme_variant(settings.theme, settings.theme_mode);
                apply_theme(resolved); sync_toolbar_state();
            }
            if (changed_keys.includes('sound_theme')) {
                load_sound_theme(settings.sound_theme);
            }
        }),
        deps.app.on('app:sound_triggered', ({ sound_name, volume, sound_theme }) => {
            load_sound_theme(sound_theme);
            const clip = sound_cache[sound_name];
            if (clip) {
                clip.volume = volume;
                void clip.play().catch(() => { });
            }
        }),
        deps.voice.on('voice:local_devices_changed', () => {
            sync_toolbar_state();
        }),
        deps.voice.on('voice:session_changed', () => {
            sync_toolbar_state();
        }),
    ];

    const initial = deps.app.get_settings();
    apply_theme(resolve_theme_variant(initial.theme, initial.theme_mode));
    load_sound_theme(initial.sound_theme);

    const media_dark = window.matchMedia?.('(prefers-color-scheme: dark)');
    const on_system_theme_change = (): void => {
        const cur = deps.app.get_settings();
        if (cur.theme_mode === 'auto') {
            apply_theme(resolve_theme_variant(cur.theme, cur.theme_mode));
            deps.on_theme_loaded?.();
        }
    };
    media_dark?.addEventListener('change', on_system_theme_change);
    sync_active_tab(
        deps.app.get_clients().map((c) => c.profile_id),
        deps.app.get_active_conn_id(),
    );
    sync_toolbar_state();
    sync_active_tab(
        deps.app.get_clients().map((c) => c.profile_id),
        deps.app.get_active_conn_id(),
    );
    sync_toolbar_state();

    return {
        dispose: () => {
            window.removeEventListener('resize', sync_composer_clearance);
            settings_ui.dispose();
            for (const unsub of unsubs) {
                unsub();
            }
            for (const slot of mounted_clients.values()) {
                slot.dispose();
            }
            mounted_clients.clear();
            media_dark?.removeEventListener('change', on_system_theme_change);

        },
    };
}
