import { PeerUUID } from "rebuttal-protocol/iface/v1/shared.iface";
import { MediaContentRole, RebuttalClientInternal } from "../types";

export async function sync_video_role(
    this: RebuttalClientInternal,
    peer_id: PeerUUID,
    role: MediaContentRole,
    track: MediaStreamTrack | null,
    in_answer = false,
): Promise<void> {
    const pc = this.peer_connection.get(peer_id);
    if (!pc || !this.peer_id) {
        return;
    }
    const is_polite = this.peer_id < peer_id;
    const was_ready = pc.remoteDescription != null;
    const slots = this.local_video_transceivers.get(peer_id) ?? {};
    this.local_video_transceivers.set(peer_id, slots);
    let tr = slots[role];

    const want_send = track != null;

    if (want_send) {
        if (tr && tr.direction !== "stopped") {
            await tr.sender.replaceTrack(track).catch(() => { });
            if (tr.direction !== "sendrecv") {
                tr.direction = "sendrecv";
                if (is_polite && was_ready && !in_answer) {
                    this.send.peer_video({ renegotiate: role }, peer_id);
                }
            }
        } else if (!is_polite) {
            tr = pc.addTransceiver(track, { direction: "sendrecv" });
            slots[role] = tr;
        } else if (was_ready && !in_answer) {
            this.send.peer_video({ renegotiate: role }, peer_id);
        }
    } else if (tr && tr.direction !== "stopped") {
        const had_track = tr.sender.track != null;
        if (had_track) {
            await tr.sender.replaceTrack(null).catch(() => { });
        }
        const remote_sending = tr.direction === "sendrecv" || tr.direction === "recvonly"
            || tr.currentDirection === "sendrecv" || tr.currentDirection === "recvonly";
        const next_dir: RTCRtpTransceiverDirection = remote_sending ? "sendrecv" : "inactive";
        if (tr.direction !== next_dir) {
            tr.direction = next_dir;
            if (is_polite && was_ready && !in_answer) {
                this.send.peer_video({ renegotiate: role }, peer_id);
            }
        }
    }
};
