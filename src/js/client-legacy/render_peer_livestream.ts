import { PeerUUID, v1_shared_user } from 'rebuttal-protocol/iface/v1/shared.iface';
import { RebuttalClientInternal } from '../types';
import { bind_livestream_context_menu } from '../context_menus';

export function render_peer_livestream(
    client: RebuttalClientInternal,
    user_video: HTMLElement,
    peer_id: PeerUUID,
    user: v1_shared_user | null,
    display_name: string,
    avatar_url: string,
): void {
    const livestream_container = <HTMLDivElement>user_video.getElementsByClassName('livediv')[0];
    const livestream_video = <HTMLVideoElement>user_video.getElementsByClassName('livestreamvideo')[0];
    const livestream_message = <HTMLDivElement>user_video.getElementsByClassName('livestreamavailable')[0];
    const live_avatar = <HTMLImageElement>livestream_message.getElementsByClassName('videoavatar')[0];
    const live_title = <HTMLSpanElement>livestream_message.getElementsByClassName('videoname')[0];
    const live_label = <HTMLDivElement>user_video.getElementsByClassName('videonamelabel')[1];

    const is_me = client.peer_is_me(peer_id);
    const dev_state = client.peers.get(peer_id)?.device_state;
    const local_live_track = client.get_app().get_local_live_stream()?.getVideoTracks()[0];
    const live_label_text = is_me
        ? (client.get_app().has_live_stream() ? (local_live_track?.label || 'Screen Share') : null)
        : (dev_state?.livestream ?? null);

    if (live_label_text === null) {
        livestream_container.style.display = 'none';
        livestream_container.onclick = null;
        livestream_container.oncontextmenu = null;
        livestream_video.srcObject = null;
        livestream_video.style.display = 'none';
        livestream_message.style.display = 'none';
        live_label.style.display = 'none';
        return;
    }

    const stream_title = live_label_text
        ? `${display_name} - ${live_label_text}`
        : `${display_name} - Screen Share`;

    live_avatar.src = avatar_url;
    live_title.textContent = stream_title;
    live_label.textContent = stream_title;
    livestream_container.style.display = '';

    if (is_me || client.am_i_watching(peer_id)) {
        const live_stream_media = client.get_live_stream(peer_id);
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
            bind_livestream_context_menu(client, livestream_container, user, true, livestream_video);
        }
        livestream_container.onclick = null;
        livestream_message.style.display = 'none';
        livestream_video.style.display = '';
        live_label.style.display = '';
    } else {
        if (user) {
            bind_livestream_context_menu(client, livestream_container, user, false);
        }
        livestream_container.onclick = () => {
            client.set_watching(peer_id, true);
        };
        livestream_message.style.display = '';
        livestream_video.style.display = 'none';
        live_label.style.display = 'none';
    }
}


