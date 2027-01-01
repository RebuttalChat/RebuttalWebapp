import type { PeerUUID, v1_shared_room, v1_shared_user } from 'rebuttal-protocol/iface/v1/shared.iface';
import client_template_video from '../../templates/client-video.html';
import client_template_lobby from '../../templates/voice-lobby.html';
import client_template_lobby_user from '../../templates/voice-lobby-user.html';
import type { AppEngine } from '../app/types';
import type { ClientEngine } from '../client/types';
import type { VoiceEngine } from '../voice/types';
import { hydrate_template } from './dom';

export interface VoiceViewDeps {
    app: AppEngine;
    client: ClientEngine;
    voice: VoiceEngine;
    voice_view_container: HTMLElement;
    on_user_context_menu?: (e: MouseEvent, user: v1_shared_user) => void;
    on_livestream_context_menu?: (
        e: MouseEvent,
        user: v1_shared_user,
        watching: boolean,
        peer_id: PeerUUID,
        video_el?: HTMLVideoElement,
    ) => void;

    on_apply_body_pix?: (canvas: HTMLCanvasElement, video: HTMLVideoElement) => void;
}

export interface VoiceView {
    dispose(): void;
}

type VideoTileRefKey =
    | 'video-pair'
    | 'video-container'
    | 'video'
    | 'blur'
    | 'video-info'
    | 'video-avatar'
    | 'video-name'
    | 'video-label'
    | 'novideo'
    | 'noaudio'
    | 'noconn'
    | 'livestream-container'
    | 'live'
    | 'live-message'
    | 'live-avatar'
    | 'live-title'
    | 'live-label';

interface MountedVideoTile {
    root: HTMLElement;
    refs: Record<VideoTileRefKey, HTMLElement>;
}


export function mount_voice_view(deps: VoiceViewDeps): VoiceView {
    const tiles = new Map<PeerUUID, MountedVideoTile>();
    let lobby_el: HTMLElement | null = null;

    const get_avatar_url = (user: v1_shared_user | null, theme: string): string =>
        user?.avatar ? user.avatar : `img/${theme}/avatar.svg`;

    const clear_lobby = (): void => {
        if (lobby_el) {
            lobby_el.remove();
            lobby_el = null;
        }
    };

    const release_tile = (tile: MountedVideoTile): void => {
        (tile.refs.video as HTMLVideoElement).srcObject = null;
        (tile.refs.live as HTMLVideoElement).srcObject = null;
        tile.root.remove();
    };

    const clear_tiles = (): void => {
        for (const tile of tiles.values()) {
            release_tile(tile);
        }
        tiles.clear();
    };


    const create_tile = (peer_id: PeerUUID): MountedVideoTile => {
        const theme = deps.app.get_settings().theme;
        const user = deps.client.get_user_by_peer_id(peer_id);
        const avatar_url = get_avatar_url(user, theme);

        const { root, refs } = hydrate_template<VideoTileRefKey>(client_template_video, {
            profile: deps.client.profile_id,
            userid: peer_id,
            avatar: avatar_url,
            uservolume: '1.0',
            theme,
        });
        root.dataset.peerid = peer_id;
        return { root, refs };
    };
    const sync_tile = (peer_id: PeerUUID, tile: MountedVideoTile): void => {
        const { refs } = tile;
        const video_div = refs['video-container'];
        const webcam_video = refs.video as HTMLVideoElement;
        const blur_canvas = refs.blur as HTMLCanvasElement;
        const webcam_info = refs['video-info'];
        const webcam_avatar = refs['video-avatar'] as HTMLImageElement;
        const webcam_name = refs['video-name'];
        const webcam_label = refs['video-label'];
        const no_video_icon = refs.novideo as HTMLImageElement;
        const no_audio_icon = refs.noaudio as HTMLImageElement;
        const no_conn_icon = refs.noconn as HTMLImageElement;

        const live_div = refs['livestream-container'];
        const live_video = refs.live as HTMLVideoElement;
        const live_message = refs['live-message'];
        const live_avatar = refs['live-avatar'] as HTMLImageElement;
        const live_title = refs['live-title'];
        const live_label = refs['live-label'];

        const settings = deps.app.get_settings();
        const theme = settings.theme;
        const user = deps.client.get_user_by_peer_id(peer_id);
        const display_name = user ? user.name : peer_id.slice(0, 8);
        const avatar_url = get_avatar_url(user, theme);
        const is_me = deps.client.peer_is_me(peer_id);

        webcam_avatar.src = avatar_url;
        if (user?.avatar) {
            delete webcam_avatar.dataset.src;
        } else {
            webcam_avatar.dataset.src = 'avatar.svg';
        }
        webcam_name.textContent = display_name;
        webcam_label.textContent = display_name;

        const local = deps.voice.get_local_devices();
        const peer_snap = deps.voice.get_peer(peer_id);

        const show_webcam = is_me ? local.webcam : Boolean(peer_snap?.device_state.webcam);
        const has_audio = is_me ? local.mic : Boolean(peer_snap?.device_state.audio);
        const is_talking = is_me ? false : Boolean(peer_snap?.device_state.talking);

        video_div.classList.toggle('videodivtalking', is_talking);
        video_div.classList.toggle('videodivmuted', Boolean(user?.suppress));
        no_video_icon.style.display = show_webcam ? 'none' : 'flex';
        no_audio_icon.style.display = has_audio ? 'none' : 'flex';

        if (is_me) {
            webcam_video.muted = true;
            webcam_video.classList.add('selfie');
            no_conn_icon.style.display = 'none';

            const flip = settings.webcam_flip ? 'rotateY(180deg)' : '';
            webcam_video.style.transform = flip;
            blur_canvas.style.transform = flip;

            const stream =
                settings.blur_user && local.blurred_webcam_stream
                    ? local.blurred_webcam_stream
                    : local.webcam_stream;
            if (show_webcam) {
                if (webcam_video.srcObject !== stream) {
                    webcam_video.srcObject = stream;
                }
                if (stream) {
                    void webcam_video.play().catch(() => { });
                }
                webcam_video.hidden = false;
                blur_canvas.hidden = true;
                webcam_info.style.display = 'none';
                webcam_label.style.display = '';
            } else {

                webcam_video.srcObject = null;
                webcam_video.hidden = true;
                blur_canvas.hidden = true;
                webcam_info.style.display = '';
                webcam_label.style.display = 'none';
            }
        } else {
            const conn_state = peer_snap?.conn_state ?? 'closed';
            const ice_state = peer_snap?.ice_state ?? 'closed';
            const connected =
                conn_state === 'connected' ||
                ice_state === 'connected' ||
                ice_state === 'completed';
            no_conn_icon.style.display = connected ? 'none' : 'block';

            webcam_video.muted = Boolean(user?.suppress);
            const stream = peer_snap?.webcam_stream ?? null;
            if (webcam_video.srcObject !== stream) {
                webcam_video.srcObject = stream;
            }
            if (stream) {
                void webcam_video.play().catch(() => { });
            }

            if (show_webcam) {
                webcam_video.hidden = false;
                webcam_info.style.display = 'none';
                webcam_label.style.display = '';
            } else {
                webcam_video.hidden = true;
                webcam_info.style.display = '';
                webcam_label.style.display = 'none';
            }
        }

        const local_live_track = local.live_stream?.getVideoTracks()[0];
        const live_label_text = is_me
            ? local.livestream
                ? local_live_track?.label || 'Screen Share'
                : null
            : (peer_snap?.device_state.livestream ?? null);

        if (live_label_text === null) {
            live_div.style.display = 'none';
            live_div.onclick = null;
            live_div.oncontextmenu = null;
            live_video.srcObject = null;
            live_video.style.display = 'none';
            live_message.style.display = 'none';
            live_label.style.display = 'none';
            return;
        }

        const stream_title = live_label_text
            ? `${display_name} - ${live_label_text}`
            : `${display_name} - Screen Share`;
        live_avatar.src = avatar_url;
        if (user?.avatar) {
            delete live_avatar.dataset.src;
        } else {
            live_avatar.dataset.src = 'avatar.svg';
        }

        live_title.textContent = stream_title;
        live_label.textContent = stream_title;
        live_div.style.display = '';

        const watching = is_me || deps.voice.is_watching(peer_id);
        if (watching) {
            const live_media = is_me ? local.live_stream : (peer_snap?.live_stream ?? null);
            if (is_me) {
                live_video.muted = true;
            }
            if (live_video.srcObject !== live_media) {
                live_video.srcObject = live_media;
            }
            if (live_media) {
                void live_video.play().catch(() => { });
            }
            live_div.onclick = null;
            live_div.oncontextmenu = (e: MouseEvent) => {
                if (user) {
                    deps.on_livestream_context_menu?.(e, user, true, peer_id, live_video);
                }
            };
            live_message.style.display = 'none';
            live_video.style.display = '';
            live_label.style.display = '';
        } else {
            live_video.srcObject = null;
            live_div.onclick = () => {
                void deps.voice.dispatch({
                    type: 'VOICE_SET_WATCHING',
                    peer_id,
                    watching: true,
                });
            };
            live_div.oncontextmenu = (e: MouseEvent) => {
                if (user) {
                    deps.on_livestream_context_menu?.(e, user, false, peer_id);
                }
            };
            live_message.style.display = '';
            live_video.style.display = 'none';
            live_label.style.display = 'none';
        }

    };
    const render_lobby = (room: v1_shared_room): void => {
        clear_tiles();
        clear_lobby();
        const theme = deps.app.get_settings().theme;
        const { root } = hydrate_template(client_template_lobby, {
            profile: deps.client.profile_id,
            roomid: room.id,
            theme,
        });
        const title = root.getElementsByClassName('voice-lobby-title')[0] as HTMLElement | undefined;
        if (title) {
            title.textContent = room.name;
        }
        const list = root.getElementsByClassName('voice-lobby-users')[0] as HTMLElement | undefined;
        const empty = root.getElementsByClassName('voice-lobby-empty')[0] as HTMLElement | undefined;
        const more = root.getElementsByClassName('voice-lobby-more')[0] as HTMLElement | undefined;
        const max_preview = 8;
        const lobby_users = room.peers
            .map((pid) => deps.client.get_user_by_peer_id(pid))
            .filter((u): u is v1_shared_user => u !== null)
            .sort((a, b) => a.id.localeCompare(b.id));
        const visible = lobby_users.slice(0, max_preview);
        const overflow = lobby_users.length - visible.length;
        if (list && empty && more) {
            if (visible.length === 0) {
                empty.style.display = '';
                more.style.display = 'none';
            } else {
                empty.style.display = 'none';
                for (const u of visible) {
                    const row_hydrated = hydrate_template(client_template_lobby_user, {
                        profile: deps.client.profile_id,
                        userid: u.id,
                        theme,
                    });
                    const img = row_hydrated.root.getElementsByClassName('voice-lobby-avatar')[0] as
                        | HTMLImageElement
                        | undefined;
                    if (img) {
                        img.src = get_avatar_url(u, theme);
                        if (u.avatar) {
                            delete img.dataset.src;
                        } else {
                            img.dataset.src = 'avatar.svg';
                        }
                    }
                    const name_el = row_hydrated.root.getElementsByClassName('voice-lobby-name')[0] as
                        | HTMLElement
                        | undefined;
                    if (name_el) {
                        name_el.textContent = u.name;
                    }
                    row_hydrated.root.oncontextmenu = (e: MouseEvent) => {
                        deps.on_user_context_menu?.(e, u);
                    };
                    list.insertBefore(row_hydrated.root, more);
                }
                if (overflow > 0) {
                    more.textContent = `+ ${overflow} more`;
                    more.style.display = '';
                } else {
                    more.style.display = 'none';
                }
            }
        }
        const join_btn = root.getElementsByClassName('voice-lobby-join')[0] as
            | HTMLButtonElement
            | undefined;
        if (join_btn) {
            join_btn.onclick = () => {
                void deps.client.dispatch({
                    type: 'CLIENT_JOIN_VOICE',
                    room_id: room.id,
                });
            };
        }
        lobby_el = root;
        deps.voice_view_container.appendChild(root);
    };
    const render_grid = (peer_ids: PeerUUID[]): void => {
        clear_lobby();
        const sorted = [...peer_ids].sort((a, b) => a.localeCompare(b));
        const active_set = new Set(sorted);
        for (const [id, tile] of [...tiles.entries()]) {
            if (!active_set.has(id)) {
                release_tile(tile);
                tiles.delete(id);
            }
        }

        for (const peer_id of sorted) {
            let tile = tiles.get(peer_id);
            if (!tile) {
                tile = create_tile(peer_id);
                tiles.set(peer_id, tile);
            }
            sync_tile(peer_id, tile);
            deps.voice_view_container.appendChild(tile.root);
        }
    };
    const render = (): void => {
        const room = deps.client.get_current_view();
        if (!room || (room.type !== 'voice' && room.type !== 'stage')) {
            clear_lobby();
            clear_tiles();
            return;
        }
        const active_voice = deps.client.get_current_voice_room();
        if (!active_voice || active_voice.id !== room.id) {
            render_lobby(room);
            return;
        }
        // In stage rooms, ONLY focused speakers get video tiles (never audience peers)
        const visible_peers = room.type === 'stage' ? room.focused : room.peers;
        render_grid(visible_peers);
    };
    const sync_single_peer = (peer_id: PeerUUID): void => {
        const tile = tiles.get(peer_id);
        if (tile) {
            sync_tile(peer_id, tile);
        }
    };
    const unsubs = [
        deps.client.on('client:view_changed', () => render()),
        deps.client.on('client:voice_room_changed', () => render()),
        deps.client.on('client:rooms_updated', () => render()),
        deps.client.on('client:users_updated', () => render()),
        deps.voice.on('voice:session_changed', () => render()),
        deps.voice.on('voice:local_devices_changed', () => {
            const self_id = deps.client.get_self_peer_id();
            if (self_id) {
                sync_single_peer(self_id);
            }
        }),
        deps.voice.on('voice:peer_stream_changed', ({ profile_id, peer_id }) => {
            if (profile_id === deps.client.profile_id) {
                sync_single_peer(peer_id);
            }
        }),
        deps.voice.on('voice:remote_device_changed', ({ profile_id, peer_id }) => {
            if (profile_id === deps.client.profile_id) {
                sync_single_peer(peer_id);
            }
        }),
        deps.voice.on('voice:peer_connection_changed', ({ profile_id, peer_id }) => {
            if (profile_id === deps.client.profile_id) {
                sync_single_peer(peer_id);
            }
        }),
        deps.voice.on('voice:watching_changed', ({ profile_id, peer_id }) => {
            if (profile_id === deps.client.profile_id) {
                sync_single_peer(peer_id);
            }
        }),
        deps.app.on('app:settings_changed', ({ changed_keys }) => {
            if (
                changed_keys.includes('theme') ||
                changed_keys.includes('webcam_flip') ||
                changed_keys.includes('blur_user')
            ) {
                render();
            }
        }),
    ];
    render();
    return {
        dispose: () => {
            for (const unsub of unsubs) {
                unsub();
            }
            clear_lobby();
            clear_tiles();
        },
    };
}