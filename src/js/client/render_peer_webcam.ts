import { PeerUUID, v1_shared_user } from 'rebuttal-protocol/iface/v1/shared.iface';
import { load } from '@tensorflow-models/body-pix';
import { RebuttalClientInternal } from '../types';

export function render_peer_webcam(
    client: RebuttalClientInternal,
    user_video: HTMLElement,
    peer_id: PeerUUID,
    user: v1_shared_user | null,
    display_name: string,
    avatar_url: string,
): void {
    const webcam_video = <HTMLVideoElement>user_video.getElementsByClassName('videovideo')[0];
    const webcam_no_conn = <HTMLImageElement>user_video.getElementsByClassName('videonoconn')[0];
    const webcam_info = <HTMLDivElement>user_video.getElementsByClassName('videouserinfo')[0];
    const webcam_avatar = <HTMLImageElement>webcam_info.getElementsByClassName('videoavatar')[0];
    const webcam_name = <HTMLSpanElement>webcam_info.getElementsByClassName('videoname')[0];
    const webcam_label = <HTMLDivElement>user_video.getElementsByClassName('videonamelabel')[0];

    const is_me = client.peer_is_me(peer_id);
    const dev_state = client.peers.get(peer_id)?.device_state;
    const show_webcam = is_me
        ? client.get_app().has_webcam()
        : (dev_state?.webcam ?? false);
    const stream = client.get_webcam_stream(peer_id);

    webcam_avatar.src = avatar_url;
    webcam_name.textContent = display_name;
    webcam_label.textContent = display_name;

    if (is_me) {
        const canvas = <HTMLCanvasElement>document.getElementById(client.connection_id + '-blur-' + peer_id);
        if (canvas == null) {
            throw new Error('No canvas for peer');
        }

        webcam_video.muted = true;
        webcam_video.classList.add('selfie');
        webcam_no_conn.style.display = 'none';

        if (client.get_app().get_settings().get_webcam_flip()) {
            webcam_video.style.transform = 'rotateY(180deg)';
            canvas.style.transform = 'rotateY(180deg)';
        } else {
            webcam_video.style.transform = '';
            canvas.style.transform = '';
        }

        if (show_webcam) {
            if (webcam_video.srcObject !== stream) {
                webcam_video.srcObject = stream;
            }
            if (stream) {
                void webcam_video.play().catch(() => { });
            }
            webcam_info.style.display = 'none';
            webcam_label.style.display = '';

            if (client.get_app().get_settings().get_blur_user()) {
                webcam_video.hidden = true;
                canvas.hidden = false;
                webcam_video.onloadeddata = () => {
                    load({
                        architecture: 'MobileNetV1',
                        multiplier: 0.75,
                        outputStride: 16,
                        quantBytes: 4,
                    })
                        .then((net) => client.perform_body_pix(net, canvas, webcam_video))
                        .catch((err) => console.log(err));
                };
            } else {
                webcam_video.hidden = false;
                canvas.hidden = true;
            }
        } else {
            webcam_video.srcObject = null;
            webcam_video.hidden = true;
            canvas.hidden = true;
            webcam_info.style.display = '';
            webcam_label.style.display = 'none';
        }
        return;
    }

    if (client.voice_routing !== 'sfu' && !client.get_peer_connection(peer_id)) {
        client.start_call(peer_id);
    }
    client.update_connection_overlay(peer_id, client.get_peer_connection(peer_id));

    webcam_video.muted = Boolean(user?.suppress);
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


