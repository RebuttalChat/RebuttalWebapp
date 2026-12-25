import { PeerUUID } from "rebuttal-protocol/iface/v1/shared.iface";
import { RebuttalClientInternal } from "../types";

export async function replace_peer_media(this: RebuttalClientInternal, peer_id: PeerUUID, in_answer = false): Promise<void> {
    const pc = this.peer_connection.get(peer_id);
    if (!pc || !this.peer_id) {
        return;
    }
    const is_polite = this.peer_id < peer_id;
    const was_ready = pc.remoteDescription != null;
    const slots = this.local_video_transceivers.get(peer_id) ?? {};
    this.local_video_transceivers.set(peer_id, slots);
    const remote_roles = this.remote_video_roles.get(peer_id);

    for (const tr of pc.getTransceivers()) {
        if (!tr.mid) continue;
        const r = remote_roles?.get(tr.mid);
        if (r === "main" && !slots.main) slots.main = tr;
        if (r === "slides" && !slots.slides) slots.slides = tr;
    }

    const blur_canvas = <HTMLCanvasElement>document.getElementById('blurcanvas');
    const local_webcam = this.get_app().get_local_webcam_stream();
    const local_filtered_stream = this.get_app().get_local_filtered_stream();
    const local_live_stream = this.get_app().get_local_live_stream();

    let audio_track: MediaStreamTrack | null = null;
    if (this.get_app().has_mic() && this.get_app().get_settings().get_detect_talking() && local_filtered_stream && local_filtered_stream.getAudioTracks().length > 0) {
        audio_track = local_filtered_stream.getAudioTracks()[0];
    } else if (this.get_app().has_mic() && local_webcam && local_webcam.getAudioTracks().length > 0) {
        audio_track = local_webcam.getAudioTracks()[0];
    }
    const audio_tr = pc.getTransceivers().find((t) => t.receiver.track?.kind === "audio" || t.sender.track?.kind === "audio");
    if (audio_tr) {
        audio_tr.direction = "sendrecv";
        await audio_tr.sender.replaceTrack(audio_track).catch(() => { });
    }


    let webcam_track: MediaStreamTrack | null = null;
    if (this.get_app().has_webcam() && local_webcam && this.get_app().get_settings().get_blur_user() && blur_canvas) {
        webcam_track = blur_canvas.captureStream().getVideoTracks()[0] ?? null;
    } else if (this.get_app().has_webcam() && local_webcam && local_webcam.getVideoTracks().length > 0) {
        webcam_track = local_webcam.getVideoTracks()[0];
    }
    if (was_ready || !is_polite) {
        await this.sync_video_role(peer_id, "main", was_ready ? webcam_track : null, in_answer);
    }

    let live_track: MediaStreamTrack | null = null;
    if (this.get_app().has_live_stream() && local_live_stream && local_live_stream.getVideoTracks().length > 0 && this.is_watching_me(peer_id)) {
        live_track = local_live_stream.getVideoTracks()[0];
    }
    if (was_ready || !is_polite) {
        await this.sync_video_role(peer_id, "slides", was_ready ? live_track : null, in_answer);
    }
};