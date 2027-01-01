import type { PeerUUID } from 'rebuttal-protocol/iface/v1/shared.iface';
import type { AppEngine } from '../app/types';
import type { ClientEngine } from '../client/types';
import generated_theme_presets from '../generated_theme_presets.json';
import type {
    OverlayConfigPayload,
    OverlayPeerPayload,
    OverlayThemePayload,
    OverlayUpdatePayload,
} from '../overlay-types';
import { clear_all_overlay_videos, start_overlay_video_sampler } from '../overlay-video';
import type { VoiceEngine } from '../voice/types';

export interface OverlayBridgeDeps {
    app: AppEngine;
    voice: VoiceEngine;
    is_electron: boolean;
}

export interface OverlayBridge {
    sync(): void;
    bind_client(client: ClientEngine): () => void;
    dispose(): void;
}

export function mount_overlay_bridge(deps: OverlayBridgeDeps): OverlayBridge {
    const sync = (): void => {
        if (!deps.is_electron || !window.ipc?.send) {
            return;
        }

        const s = deps.app.get_settings();
        const root_style = getComputedStyle(document.documentElement);
        const body_style = getComputedStyle(document.body);
        const server_pane = document.getElementById('serverpane');

        const theme_presets = generated_theme_presets as Record<
            string,
            { bg: string; text: string; talking: string; rounded: boolean; font: string }
        >;
        const preset = s.overlay_theme !== 'client' ? theme_presets[s.overlay_theme] : undefined;

        const bg_color = preset
            ? preset.bg
            : server_pane
                ? getComputedStyle(server_pane).backgroundColor
                : body_style.backgroundColor;
        const text_color = preset ? preset.text : body_style.color;
        const talking_color = preset
            ? preset.talking
            : root_style.getPropertyValue('--theme-talking').trim() || text_color;
        const rounded = preset
            ? preset.rounded
            : root_style.getPropertyValue('--theme-rounded').trim() !== '0';

        const font_family =
            s.overlay_font && s.overlay_font !== 'client'
                ? s.overlay_font
                : preset
                    ? preset.font
                    : s.font && s.font.trim().length > 0
                        ? s.font.trim()
                        : body_style.fontFamily;

        const theme: OverlayThemePayload = {
            font_family,
            bg_color,
            text_color,
            talking_color,
            rounded,
        };

        const config: OverlayConfigPayload = {
            position: s.overlay_position,
            font_size: s.overlay_font_size,
            avatar_size: s.overlay_avatar_size,
            max_videos: s.overlay_max_videos,
            show_own_video: s.overlay_show_own_video,
        };

        const session = deps.voice.get_session();
        const voice_client = session ? (deps.app.get_client(session.profile_id) ?? null) : null;

        if (!session || !voice_client) {
            clear_all_overlay_videos();
            const payload: OverlayUpdatePayload = {
                in_voice: false,
                peers: [],
                theme,
                config,
            };
            window.ipc.send('overlay:update', payload);
            return;
        }

        const stage_focused = session.is_stage ? session.focused_peers : null;
        const peers: OverlayPeerPayload[] = [];
        const local = deps.voice.get_local_devices();
        const my_peer_id = session.self_peer_id;
        const my_user = voice_client.get_user_by_id(voice_client.get_self_user_id());

        if (!stage_focused || stage_focused.has(my_peer_id)) {
            peers.push({
                peer_id: my_peer_id,
                name: my_user?.name || voice_client.get_self_user_name() || 'Me',
                avatar_url: my_user?.avatar
                    ? voice_client.get_user_avatar(my_user.id).src
                    : undefined,
                talking: false,
                muted: !local.mic,
                deafened: false,
                webcam: local.webcam,
                livestream: local.livestream,
                watching_me: false,
            });
        }

        const sorted_remote_peers = deps.voice
            .get_all_peers()
            .filter((p) => p.peer_id !== my_peer_id && session.room_peers.has(p.peer_id))
            .sort((a, b) => a.peer_id.localeCompare(b.peer_id));

        for (const snap of sorted_remote_peers) {
            if (stage_focused && !stage_focused.has(snap.peer_id)) {
                continue;
            }
            const user = voice_client.get_user_by_peer_id(snap.peer_id);
            const dev = snap.device_state;
            peers.push({
                peer_id: snap.peer_id,
                name: user?.name || snap.peer_id,
                avatar_url: user?.avatar ? voice_client.get_user_avatar(user.id).src : undefined,
                talking: Boolean(dev.talking),
                muted: !dev.audio,
                deafened: Boolean(user?.suppress),
                webcam: Boolean(dev.webcam),
                livestream: Boolean(dev.livestream),
                watching_me: Boolean(snap.watching_me),
            });
        }

        const payload: OverlayUpdatePayload = {
            in_voice: true,
            peers,
            theme,
            config,
        };
        window.ipc.send('overlay:update', payload);
    };

    if (deps.is_electron) {
        start_overlay_video_sampler(() => {
            const s = deps.app.get_settings();
            const session = deps.voice.get_session();
            if (!session) {
                return {
                    in_electron: true,
                    in_voice: false,
                    profile_id: null,
                    my_peer_id: null,
                    max_videos: s.overlay_max_videos,
                    show_own_video: s.overlay_show_own_video,
                    ordered_peer_ids: [],
                };
            }
            const visible_peers: PeerUUID[] = session.is_stage
                ? [...session.focused_peers]
                : [...session.room_peers];
            const ordered_peer_ids: PeerUUID[] = [];
            if (visible_peers.includes(session.self_peer_id)) {
                ordered_peer_ids.push(session.self_peer_id);
            }
            for (const pid of visible_peers.filter((p) => p !== session.self_peer_id).sort()) {
                ordered_peer_ids.push(pid);
            }
            return {
                in_electron: true,
                in_voice: true,
                profile_id: session.profile_id,
                my_peer_id: session.self_peer_id,
                max_videos: s.overlay_max_videos,
                show_own_video: s.overlay_show_own_video,
                ordered_peer_ids,
            };
        });
    }

    const unsubs = [
        deps.app.on('app:settings_changed', () => sync()),
        deps.app.on('app:clients_changed', () => sync()),
        deps.voice.on('voice:session_changed', () => sync()),
        deps.voice.on('voice:local_devices_changed', () => sync()),
        deps.voice.on('voice:remote_device_changed', () => sync()),
        deps.voice.on('voice:watching_changed', () => sync()),
        deps.voice.on('voice:peer_stream_changed', () => sync()),
    ];

    const bind_client = (client: ClientEngine): (() => void) => {
        const client_unsubs = [
            client.on('client:users_updated', () => {
                if (deps.voice.get_session()?.profile_id === client.profile_id) {
                    sync();
                }
            }),
            client.on('client:voice_room_changed', () => {
                if (deps.voice.get_session()?.profile_id === client.profile_id) {
                    sync();
                }
            }),
            client.on('client:stage_updated', () => {
                if (deps.voice.get_session()?.profile_id === client.profile_id) {
                    sync();
                }
            }),
        ];
        return () => {
            for (const u of client_unsubs) {
                u();
            }
        };
    };

    sync();

    return {
        sync,
        bind_client,
        dispose: () => {
            clear_all_overlay_videos();
            for (const u of unsubs) {
                u();
            }
        },
    };
}
