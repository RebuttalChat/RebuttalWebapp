import { RebuttalClientInternal } from "../types";

export function update_device_state(this: RebuttalClientInternal) {
    if (this.get_current_voice_room() != null) {
        const live_track = this.get_app().get_local_live_stream()?.getVideoTracks()[0];
        const livestream = this.get_app().has_live_stream()
            ? (live_track?.label || "Screen Share")
            : null;
        this.send.peer_device_state({
            webcam: this.get_app().has_webcam(),
            audio: this.get_app().has_mic(),
            livestream,
        });
        void this.replace_all_peer_media();
    }
};