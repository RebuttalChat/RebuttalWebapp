import { PeerUUID } from "rebuttal-protocol/iface/v1/shared.iface";
import { RebuttalClientInternal } from "../types";

export function update_remote_device_state(this: RebuttalClientInternal, peer_id: PeerUUID, state: { webcam: boolean; audio: boolean; livestream: string | null; talking: boolean }) {
    this.get_or_create_peer(peer_id).device_state = state;

    const video_pair = document.getElementById(this.connection_id + "-video-pair-" + peer_id);
    if (video_pair) {
        video_pair.classList.toggle("talking", state.talking);
    }
    const no_video_img = <HTMLImageElement>document.getElementById(this.connection_id + "-novideo-" + peer_id);
    if (no_video_img) {
        no_video_img.style.display = state.webcam ? "none" : "flex";
    }
    const no_audio_img = <HTMLImageElement>document.getElementById(this.connection_id + "-noaudio-" + peer_id);
    if (no_audio_img) {
        no_audio_img.style.display = state.audio ? "none" : "flex";
    }

    if (this.get_current_voice_room()) {
        this.populate_room_video(peer_id);
        this.get_app().sync_overlay();
    }
};
