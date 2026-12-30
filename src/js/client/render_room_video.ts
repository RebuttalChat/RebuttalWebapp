import { PeerUUID } from 'rebuttal-protocol/iface/v1/shared.iface';
import client_template_video from '../../templates/client-video.html';
import { RebuttalClientInternal } from '../types';
import { render_peer_livestream } from './render_peer_livestream';
import { render_peer_webcam } from './render_peer_webcam';

export function render_room_video(
    client: RebuttalClientInternal,
    peer_id: PeerUUID,
): void {
    const user = client.get_user_by_peer_id(peer_id);
    const display_name = user ? user.name : peer_id.slice(0, 8);
    const avatar_url = user?.avatar
        ? user.avatar
        : 'img/' + client.get_app().get_settings().get_theme() + '/avatar.svg';

    const user_video = client.get_or_reconstitute(
        client.connection_id + '-video-pair-' + peer_id,
        client_template_video,
        { peerid: peer_id, userid: peer_id, avatar: avatar_url, uservolume: '1.0' },
    );
    user_video.dataset.peerid = peer_id;
    client.el.voice_view.appendChild(user_video);

    render_peer_livestream(client, user_video, peer_id, user, display_name, avatar_url);
    render_peer_webcam(client, user_video, peer_id, user, display_name, avatar_url);
}


