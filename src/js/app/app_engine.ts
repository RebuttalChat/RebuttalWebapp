import { v4 as uuidv4 } from 'uuid';
import { TypedEmitter } from '../core/emitter';
import type { ClientCredentials, ClientEngine } from '../client/types';
import type {
    AppAction,
    AppEngine,
    AppEngineDeps,
    AppEventMap,
    AppSettingsSnapshot,
    ProfileUUID,
    SavedProfile,
    Theme,
    ThemeMode,
} from './types';

export function resolve_theme_variant(theme: string, theme_mode: ThemeMode): string {
    const prefers_dark =
        theme_mode === 'dark' ||
        (theme_mode === 'auto' &&
            typeof window !== 'undefined' &&
            Boolean(window.matchMedia?.('(prefers-color-scheme: dark)').matches));

    if (theme === 'accounting') {
        return prefers_dark ? 'accounting-dark' : 'accounting';
    }
    if (theme === 'aspiringwebdev') {
        return prefers_dark ? 'aspiringwebdev' : 'aspiringwebdev-light';
    }
    if (theme === 'bubblegum') {
        return prefers_dark ? 'bubblegum-dark' : 'bubblegum';
    }
    return theme;
}


export const default_themes: Theme[] = [
    {
        id: 'accounting',
        name: 'Accounting department',
        description: 'A straightforward theme for those with no joy left in their lives',
    },
    {
        id: 'aspiringwebdev',
        name: 'Aspiring WebDev',
        description:
            'A theme as dark as your prospects of releasing a hit new Web App and become an overnight billionaire',
    },
    {
        id: 'bubblegum',
        name: 'Bubblegum (default)',
        description: 'A light hearted theme for those with a weak disposition',
    },
];

export const default_app_settings: AppSettingsSnapshot = {
    detect_talking: true,
    detect_talking_level: 0.02,
    theme: 'bubblegum',
    theme_mode: 'auto',
    sound_theme: 'default',
    font: null,
    sfx_volume: 1.0,
    blur_user: false,
    hide_duplicate_name: false,
    webcam_flip: true,
    camera_device: 'none',
    audio_device: 'none',
    audio_echo_cancel: true,
    audio_noise_suppress: true,
    overlay_position: 'top-left',
    overlay_theme: 'client',
    overlay_font: 'client',
    overlay_font_size: 14,
    overlay_avatar_size: 28,
    overlay_max_videos: 4,
    overlay_show_own_video: true,
    sound_output: 'none',
    audio_bitrate: 24,
    stream_resolution: 1080,
    stream_fps: 60,
};

export function parse_server_target(raw_hostname: string): { url: URL; invite?: string } {
    const stripped = raw_hostname.trim().replace(/^(ws|wss|http|https):\/\//i, '');
    if (!stripped) {
        throw new Error('Server hostname is empty');
    }
    const url = new URL(`wss://${stripped}`);
    const invite = url.searchParams.get('invite') ?? undefined;
    url.search = '';
    url.hash = '';
    url.pathname = '/ipc';
    return { url, invite };
}

interface ProfileSlot {
    profile: SavedProfile;
    client: ClientEngine;
    unsubs: (() => void)[];
}

export function create_app_engine(deps: AppEngineDeps): AppEngine {
    const emitter = new TypedEmitter<AppEventMap>();
    const generate_id = deps.generate_id ?? uuidv4;
    const entries = new Map<ProfileUUID, ProfileSlot>();

    let active_profile_id: ProfileUUID | null = null;
    let themes: Theme[] = [...default_themes];
    let settings: AppSettingsSnapshot = {
        ...default_app_settings,
        ...deps.initial_settings,
    };

    const emit_clients_changed = (): void => {
        emitter.emit('app:clients_changed', {
            profile_ids: [...entries.keys()],
            active_conn_id: active_profile_id,
        });
    };

    const emit_profiles_changed = (): void => {
        emitter.emit('app:profiles_changed', {
            profiles: [...entries.values()].map((e) => ({ ...e.profile })),
        });
    };

    const unsub_voice = deps.voice.on('voice:session_changed', ({ session }) => {
        if (!session) {
            return;
        }
        for (const [profile_id, slot] of entries.entries()) {
            if (profile_id !== session.profile_id && slot.client.get_current_voice_room() !== null) {
                void slot.client.dispatch({ type: 'CLIENT_LEAVE_VOICE' });
            }
        }
    });

    const attach_client = async (
        profile_id: ProfileUUID,
        url: URL,
        credentials: ClientCredentials,
        meta?: {
            server_name?: string;
            server_image?: string;
            activate?: boolean;
            persist?: boolean;
        },
    ): Promise<ClientEngine> => {
        const existing = entries.get(profile_id);
        if (existing) {
            for (const u of existing.unsubs) u();
            await existing.client.dispatch({ type: 'CLIENT_DISCONNECT' });
            entries.delete(profile_id);
        }

        const profile: SavedProfile = {
            profile_id,
            hostname: url.href,
            conn_uuid: credentials.conn_uuid ?? generate_id(),
            username: credentials.username ?? '',
            password: credentials.password,
            remember_password: Boolean(credentials.remember_password),
            autoconnect: Boolean(credentials.autoconnect),
            server_name: meta?.server_name ?? existing?.profile.server_name,
            server_image: meta?.server_image ?? existing?.profile.server_image,
        };

        const client = deps.create_client(profile_id, url, {
            ...credentials,
            conn_uuid: profile.conn_uuid,
        });

        const slot: ProfileSlot = {
            profile,
            client,
            unsubs: [
                client.on('client:state_changed', () => {
                    const next_conn_uuid = client.get_session_conn_uuid();
                    if (next_conn_uuid && slot.profile.conn_uuid !== next_conn_uuid) {
                        slot.profile.conn_uuid = next_conn_uuid;
                        emit_profiles_changed();
                        void deps.profile_store?.upsert({ ...slot.profile });
                    }
                }),
                client.on('client:server_meta_changed', ({ name, image }) => {
                    if (
                        slot.profile.server_name !== name ||
                        slot.profile.server_image !== image
                    ) {
                        slot.profile.server_name = name;
                        slot.profile.server_image = image || undefined;
                        emit_profiles_changed();
                        void deps.profile_store?.upsert({ ...slot.profile });
                    }
                }),
            ],
        };

        entries.set(profile_id, slot);

        if (meta?.activate) {
            active_profile_id = profile_id;
        }
        emit_clients_changed();
        emit_profiles_changed();
        if (meta?.persist) {
            await deps.profile_store?.upsert({ ...slot.profile });
        }

        await client.dispatch({
            type: 'CLIENT_CONNECT',
            credentials: {
                ...credentials,
                conn_uuid: profile.conn_uuid,
            },
        });
        return client;
    };

    const dispatch = async (action: AppAction): Promise<void> => {
        switch (action.type) {
            case 'APP_ADD_CLIENT': {
                let parsed: { url: URL; invite?: string };
                try {
                    parsed = parse_server_target(action.raw_hostname);
                } catch (err) {
                    emitter.emit('app:error', {
                        message: `Invalid server address: ${action.raw_hostname}`,
                        cause: err,
                    });
                    return;
                }

                let probe_meta: { name?: string; icon?: string } | null = null;
                if (deps.probe_server) {
                    probe_meta = await deps.probe_server(parsed.url);
                    if (!probe_meta) {
                        emitter.emit('app:error', {
                            message: `Unable to reach Rebuttal server at ${parsed.url.href}`,
                        });
                        return;
                    }
                }

                const profile_id = generate_id();
                const profile_conn_uuid = generate_id();
                const remember_password = Boolean(action.remember_password);
                const autoconnect = Boolean(action.autoconnect);

                const credentials: ClientCredentials = {
                    invite: parsed.invite,
                    conn_uuid: profile_conn_uuid,
                    remember_password,
                    autoconnect,
                };
                await attach_client(profile_id, parsed.url, credentials, {
                    server_name: probe_meta?.name,
                    server_image: probe_meta?.icon,
                    activate: action.activate ?? true,
                    persist: true,
                });
                return;
            }

            case 'APP_ATTACH_CLIENT': {
                await attach_client(action.profile_id, action.url, action.credentials, {
                    server_name: action.server_name,
                    server_image: action.server_image,
                    activate: action.activate,
                });
                return;
            }

            case 'APP_REMOVE_CLIENT': {
                const slot = entries.get(action.profile_id);
                if (!slot) {
                    return;
                }
                const voice_session = deps.voice.get_session();
                if (voice_session?.profile_id === action.profile_id) {
                    await deps.voice.dispatch({ type: 'VOICE_HANG_UP' });
                }
                for (const u of slot.unsubs) u();
                await slot.client.dispatch({ type: 'CLIENT_DISCONNECT' });
                entries.delete(action.profile_id);

                if (active_profile_id === action.profile_id) {
                    active_profile_id = null;
                }
                emit_clients_changed();
                emit_profiles_changed();
                await deps.profile_store?.remove(action.profile_id);
                return;
            }

            case 'APP_SET_ACTIVE_CLIENT': {
                if (action.profile_id !== null && !entries.has(action.profile_id)) {
                    return;
                }
                if (active_profile_id === action.profile_id) {
                    return;
                }
                active_profile_id = action.profile_id;
                emit_clients_changed();
                return;
            }

            case 'APP_UPDATE_SETTINGS': {
                const changed_keys: (keyof AppSettingsSnapshot)[] = [];
                const next: AppSettingsSnapshot = { ...settings };
                const apply_key = <K extends keyof AppSettingsSnapshot>(key: K): void => {
                    const val = action.patch[key];
                    if (val !== undefined && next[key] !== val) {
                        next[key] = val;
                        changed_keys.push(key);
                    }
                };
                for (const key of Object.keys(action.patch) as (keyof AppSettingsSnapshot)[]) {
                    apply_key(key);
                }
                settings = next;
                deps.on_settings_persisted?.({ ...settings });
                emitter.emit('app:settings_changed', {
                    settings: { ...settings },
                    changed_keys,
                });
                return;
            }

            case 'APP_REGISTER_THEMES': {
                themes = [...action.themes];
                emitter.emit('app:themes_changed', { themes: [...themes] });
                return;
            }

            case 'APP_SAVE_PROFILE': {
                const existing = entries.get(action.profile.profile_id);
                if (existing) {
                    existing.profile = { ...action.profile };
                    emit_profiles_changed();
                }
                await deps.profile_store?.upsert({ ...action.profile });
                return;
            }

            case 'APP_REMOVE_PROFILE': {
                await dispatch({ type: 'APP_REMOVE_CLIENT', profile_id: action.profile_id });
                return;
            }

            case 'APP_RESTORE_PROFILES': {
                const loaded = await deps.profile_store?.load();
                if (!loaded) {
                    return;
                }
                for (const slot of entries.values()) {
                    for (const u of slot.unsubs) u();
                    await slot.client.dispatch({ type: 'CLIENT_DISCONNECT' });
                }
                entries.clear();

                let first_id: ProfileUUID | null = null;
                for (const profile of Object.values(loaded)) {
                    try {
                        const saved_url = new URL(profile.hostname);
                        await attach_client(
                            profile.profile_id,
                            saved_url,
                            {
                                conn_uuid: profile.conn_uuid,
                                username: profile.username,
                                password: profile.password,
                                remember_password: profile.remember_password,
                                autoconnect: profile.autoconnect,
                            },
                            {
                                server_name: profile.server_name,
                                server_image: profile.server_image,
                                activate: false,
                            },
                        );
                        if (!first_id) {
                            first_id = profile.profile_id;
                        }
                    } catch (err) {
                        emitter.emit('app:error', {
                            message: `Failed to restore saved profile ${profile.profile_id}`,
                            cause: err,
                        });
                    }
                }
                emit_profiles_changed();
                if (first_id) {
                    active_profile_id = first_id;
                    emit_clients_changed();
                }
                return;
            }

            case 'APP_PLAY_SOUND': {
                emitter.emit('app:sound_triggered', {
                    sound_name: action.sound_name,
                    volume: settings.sfx_volume,
                    sound_theme: settings.sound_theme,
                });
                return;
            }
        }
    };
    return {
        voice: deps.voice,
        on: emitter.on.bind(emitter),
        off: emitter.off.bind(emitter),
        dispatch,
        get_clients: () => [...entries.values()].map((e) => e.client),
        get_client: (profile_id: ProfileUUID) => entries.get(profile_id)?.client ?? null,
        get_profile: (profile_id: ProfileUUID) =>
            entries.get(profile_id) ? { ...entries.get(profile_id)!.profile } : null,
        get_active_client: () =>
            active_profile_id ? (entries.get(active_profile_id)?.client ?? null) : null,
        get_active_conn_id: () => active_profile_id,
        get_settings: () => ({ ...settings }),
        get_themes: () => [...themes],
        get_saved_profiles: () => [...entries.values()].map((e) => ({ ...e.profile })),
        dispose: () => {
            unsub_voice();
            for (const slot of entries.values()) {
                for (const u of slot.unsubs) u();
            }
            entries.clear();
            emitter.clear();
        },
    };
}
