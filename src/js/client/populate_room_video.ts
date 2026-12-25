import { PeerUUID } from "rebuttal-protocol/iface/v1/shared.iface";
import { RebuttalClientInternal } from "../types";
import client_template_video from '../../templates/client-video.html';
import { bind_livestream_context_menu } from "../context_menus";
import { load } from '@tensorflow-models/body-pix';

export function populate_room_video(this: RebuttalClientInternal, peer_id: PeerUUID) {
    const user = this.get_user_by_peer_id(peer_id);
    const display_name = user ? user.name : peer_id.slice(0, 8);
    const avatar_url = user?.avatar
        ? user.avatar
        : 'img/' + this.get_app().get_settings().get_theme() + '/avatar.svg';

    const user_video = this.get_or_reconstitute(
        this.connection_id + "-video-pair-" + peer_id,
        client_template_video,
        { peerid: peer_id, userid: peer_id, avatar: avatar_url, uservolume: "1.0" }
    );
    user_video.dataset.peerid = peer_id;
    this.el.voice_view.appendChild(user_video);

    const webcam_video = <HTMLVideoElement>user_video.getElementsByClassName('videovideo')[0];
    const webcam_no_conn = <HTMLImageElement>user_video.getElementsByClassName("videonoconn")[0];
    const webcam_info = <HTMLDivElement>user_video.getElementsByClassName("videouserinfo")[0];
    const webcam_avatar = <HTMLImageElement>webcam_info.getElementsByClassName("videoavatar")[0];
    const webcam_name = <HTMLSpanElement>webcam_info.getElementsByClassName("videoname")[0];
    const webcam_label = <HTMLDivElement>user_video.getElementsByClassName("videonamelabel")[0];

    const livestream_container = <HTMLDivElement>user_video.getElementsByClassName("livediv")[0];
    const livestream_video = <HTMLVideoElement>user_video.getElementsByClassName("livestreamvideo")[0];
    const livestream_message = <HTMLDivElement>user_video.getElementsByClassName("livestreamavailable")[0];
    const live_avatar = <HTMLImageElement>livestream_message.getElementsByClassName("videoavatar")[0];
    const live_title = <HTMLSpanElement>livestream_message.getElementsByClassName("videoname")[0];
    const live_label = <HTMLDivElement>user_video.getElementsByClassName("videonamelabel")[1];

    const is_me = this.peer_is_me(peer_id);
    const dev_state = this.remote_device_state.get(peer_id);
    const local_live_track = this.get_app().get_local_live_stream()?.getVideoTracks()[0];
    const live_label_text = is_me
        ? (this.get_app().has_live_stream() ? (local_live_track?.label || "Screen Share") : null)
        : (dev_state?.livestream ?? null);
    const is_live = live_label_text !== null;

    webcam_avatar.src = avatar_url;
    webcam_name.textContent = display_name;
    webcam_label.textContent = display_name;

    if (is_live) {
        const stream_title = live_label_text
            ? `${display_name} - ${live_label_text}`
            : `${display_name} - Screen Share`;

        live_avatar.src = avatar_url;
        live_title.textContent = stream_title;
        live_label.textContent = stream_title;
        livestream_container.style.display = '';

        if (is_me || this.am_i_watching(peer_id)) {
            const live_stream_media = this.get_live_stream(peer_id);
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
                bind_livestream_context_menu(this, livestream_container, user, true, livestream_video);
            }
            livestream_container.onclick = null;
            livestream_message.style.display = 'none';
            livestream_video.style.display = '';
            live_label.style.display = '';
        } else {
            if (user) {
                bind_livestream_context_menu(this, livestream_container, user, false);
            }

            livestream_container.onclick = () => {
                this.set_watching(peer_id, true);
            };

            livestream_message.style.display = '';
            livestream_video.style.display = 'none';
            live_label.style.display = 'none';
        }
    } else {
        livestream_container.style.display = 'none';
        livestream_container.onclick = null;
        livestream_container.oncontextmenu = null;
        livestream_video.srcObject = null;
        livestream_video.style.display = 'none';
        livestream_message.style.display = 'none';
        live_label.style.display = 'none';
    }

    const show_webcam = is_me
        ? this.get_app().has_webcam()
        : (dev_state?.webcam ?? false);

    const stream = this.get_webcam_stream(peer_id);

    if (is_me) {
        const canvas = <HTMLCanvasElement>document.getElementById(this.connection_id + "-blur-" + peer_id);
        if (canvas == null) {
            throw new Error("No canvas for peer");
        }

        webcam_video.muted = true;
        webcam_video.classList.add('selfie');
        webcam_no_conn.style.display = 'none';

        if (this.get_app().get_settings().get_webcam_flip()) {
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

            if (this.get_app().get_settings().get_blur_user()) {
                webcam_video.hidden = true;
                canvas.hidden = false;
                webcam_video.onloadeddata = () => {
                    console.log("Attach onload for bodypix");
                    load({
                        architecture: 'MobileNetV1',
                        multiplier: 0.75,
                        outputStride: 16,
                        quantBytes: 4,
                    })
                        .then(net => this.perform_body_pix(net, canvas, webcam_video))
                        .catch(err => console.log(err));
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
    } else {
        if (!this.get_peer_connection(peer_id)) {
            this.start_call(peer_id);
        }
        this.update_connection_overlay(peer_id, this.get_peer_connection(peer_id));

        webcam_video.muted = Boolean(user?.suppress);

        if (webcam_video.srcObject !== stream) {
            webcam_video.srcObject = stream;
        }

        if (show_webcam) {
            if (stream) {
                void webcam_video.play().catch(() => { });
            }
            webcam_video.hidden = false;
            webcam_info.style.display = 'none';
            webcam_label.style.display = '';
        } else {
            webcam_video.hidden = true;
            webcam_info.style.display = '';
            webcam_label.style.display = 'none';
        }
    }
};