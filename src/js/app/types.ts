import type { EventSource } from '../core/emitter';
import type { ClientCredentials, ClientEngine } from '../client/types';
import type { OverlayPosition } from '../overlay-types';
import type { VoiceEngine } from '../voice/types';
import { ConnUUID } from 'rebuttal-protocol/iface/v0/shared.iface';

export type ProfileUUID = string;

export type ThemeMode = 'auto' | 'dark' | 'light';

export interface Theme {
    id: string;
    name: string;
    description: string;
}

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

export interface AppSettingsSnapshot {
    detect_talking: boolean;
    detect_talking_level: number;
    theme: string;
    theme_mode: ThemeMode;
    sound_theme: string;
    font: string | null;
    sfx_volume: number;
    blur_user: boolean;
    hide_duplicate_name: boolean;
    webcam_flip: boolean;
    camera_device: string;
    audio_device: string;
    audio_echo_cancel: boolean;
    audio_noise_suppress: boolean;
    overlay_position: OverlayPosition;
    overlay_theme: string;
    overlay_font: string;
    overlay_font_size: number;
    overlay_avatar_size: number;
    overlay_max_videos: number;
    overlay_show_own_video: boolean;
    sound_output: string;
    audio_bitrate: number;
    stream_resolution: number;
    stream_fps: number;
}

export interface ProfileStore {
    load(): Promise<Record<ProfileUUID, SavedProfile> | null>;
    upsert(profile: SavedProfile): Promise<void>;
    remove(profile_id: ProfileUUID): Promise<void>;
}

export interface ServerProbeResult {
    name?: string;
    motd?: string;
    icon?: string;
}

export interface AppEngineDeps {
    voice: VoiceEngine;
    create_client: (profile_id: ProfileUUID, url: URL, credentials: ClientCredentials) => ClientEngine;
    initial_settings?: Partial<AppSettingsSnapshot>;
    on_settings_persisted?: (settings: AppSettingsSnapshot) => void;
    profile_store?: ProfileStore;
    probe_server?: (url: URL) => Promise<ServerProbeResult | null>;
    generate_id?: () => string;
}

export type AppAction =
    | {
        type: 'APP_ADD_CLIENT';
        raw_hostname: string;
        remember_password?: boolean;
        autoconnect?: boolean;
        activate?: boolean;
    }
    | {
        type: 'APP_ATTACH_CLIENT';
        profile_id: ProfileUUID;
        url: URL;
        credentials: ClientCredentials;
        server_name?: string;
        server_image?: string;
        activate?: boolean;
    }
    | { type: 'APP_REMOVE_CLIENT'; profile_id: ProfileUUID }
    | { type: 'APP_SET_ACTIVE_CLIENT'; profile_id: ProfileUUID | null }
    | { type: 'APP_UPDATE_SETTINGS'; patch: Partial<AppSettingsSnapshot> }
    | { type: 'APP_REGISTER_THEMES'; themes: Theme[] }
    | { type: 'APP_SAVE_PROFILE'; profile: SavedProfile }
    | { type: 'APP_REMOVE_PROFILE'; profile_id: ProfileUUID }
    | { type: 'APP_RESTORE_PROFILES' }
    | { type: 'APP_PLAY_SOUND'; sound_name: string };

export type AppEventMap = {
    'app:clients_changed': {
        profile_ids: ProfileUUID[];
        active_conn_id: ProfileUUID | null;
    };
    'app:settings_changed': {
        settings: AppSettingsSnapshot;
        changed_keys: (keyof AppSettingsSnapshot)[];
    };
    'app:themes_changed': { themes: Theme[] };
    'app:profiles_changed': { profiles: SavedProfile[] };
    'app:sound_triggered': { sound_name: string; volume: number; sound_theme: string };
    'app:error': { message: string; cause?: unknown };
};

export interface AppEngine extends EventSource<AppEventMap> {
    readonly voice: VoiceEngine;

    dispatch(action: AppAction): Promise<void>;

    get_clients(): ClientEngine[];
    get_client(profile_id: ProfileUUID): ClientEngine | null;
    get_profile(profile_id: ProfileUUID): SavedProfile | null;
    get_active_client(): ClientEngine | null;
    get_active_conn_id(): ProfileUUID | null;

    get_settings(): AppSettingsSnapshot;
    get_themes(): Theme[];
    get_saved_profiles(): SavedProfile[];
    dispose(): void;
}
