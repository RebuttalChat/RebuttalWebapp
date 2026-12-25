import { PeerUUID } from "rebuttal-protocol/iface/v1/shared.iface";
import { MediaContentRole, RebuttalClientInternal } from "../types";
import { stamp_video_content_by_mid } from '../sdp_content';

export async function ensure_impolite_video_transceiver(this: RebuttalClientInternal, peer_id: PeerUUID, role: MediaContentRole, remote_requested: boolean) {
    const pc = this.peer_connection.get(peer_id);
    if (!pc || !this.peer_id || this.peer_id < peer_id) return;

    const slots = this.local_video_transceivers.get(peer_id) ?? {};
    this.local_video_transceivers.set(peer_id, slots);

    let tr = slots[role];

    if (tr && tr.direction !== "stopped") {
        const remote_active = remote_requested
            || tr.currentDirection === "sendrecv"
            || tr.currentDirection === "recvonly";
        const local_active = tr.sender.track != null;
        const next_dir: RTCRtpTransceiverDirection = (local_active || remote_active) ? "sendrecv" : "inactive";
        if (tr.direction !== next_dir) {
            tr.direction = next_dir;
        } else if (remote_requested && pc.signalingState === "stable") {
            pc.createOffer()
                .then((offer) => pc.setLocalDescription(offer))
                .then(() => {
                    if (!pc.localDescription?.sdp) return;
                    const tagged_sdp = stamp_video_content_by_mid(
                        pc.localDescription.sdp,
                        this.get_local_video_roles_by_mid(peer_id, pc)
                    );
                    this.send.peer_video({ type: "offer", sdp: tagged_sdp }, peer_id);
                })
                .catch((e) => console.log("Renegotiation offer failed: " + e));
        }
        return;
    }

    const live_stream = this.get_app().get_local_live_stream();
    const initial_track = (role === "slides"
        && this.get_app().has_live_stream()
        && live_stream
        && this.is_watching_me(peer_id))
        ? (live_stream.getVideoTracks()[0] ?? null)
        : null;

    tr = initial_track
        ? pc.addTransceiver(initial_track, { direction: "sendrecv" })
        : pc.addTransceiver("video", { direction: "sendrecv" });
    slots[role] = tr;

    return this.replace_peer_media(peer_id);
}