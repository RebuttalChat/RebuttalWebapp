import { PeerUUID, v1_shared_room } from 'rebuttal-protocol/iface/v1/shared.iface';
import { RebuttalClientInternal } from '../types';
import { render_voice_lobby } from './render_voice_lobby';
import { render_room_video } from './render_room_video';

export function render_peer_video_grid(
    client: RebuttalClientInternal,
    peers: PeerUUID[],
): void {
    const lobby = client.el.voice_view.querySelector('.voice-lobby');
    if (lobby) {
        lobby.remove();
    }

    let peer_elements: HTMLElement[] = [];
    for (const child_element of client.el.voice_view.children) {
        if (child_element instanceof HTMLElement && typeof child_element.dataset.peerid === 'string') {
            peer_elements.push(child_element);
        }
    }

    const sorted_peers = [...peers].sort((a, b) => a.localeCompare(b));
    for (const peer_id of sorted_peers) {
        render_room_video(client, peer_id);
        peer_elements = peer_elements.filter((x) => x.dataset.peerid !== peer_id);
    }

    for (const delete_element of peer_elements) {
        client.el.voice_view.removeChild(delete_element);
    }
}

export function render_voice_room(
    client: RebuttalClientInternal,
    room: v1_shared_room,
): void {
    client.el.mid_view.classList.remove('stage-layout');
    client.el.voice_view.style.display = '';
    client.el.announcement_view.style.display = 'none';
    client.el.stage_text_pane.style.display = 'none';
    client.el.text_view.style.display = 'none';
    client.el.text_input_form.style.display = 'none';

    const voiceroom = client.get_current_voice_room();
    if (!voiceroom || voiceroom.id !== room.id) {
        render_voice_lobby(client, room);
        return;
    }

    render_peer_video_grid(client, voiceroom.peers);
}
