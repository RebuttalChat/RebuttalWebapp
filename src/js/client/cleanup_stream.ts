import { PeerUUID } from "rebuttal-protocol/iface/v1/shared.iface";
import { RebuttalClientInternal } from "../types";

export function cleanup_stream(this: RebuttalClientInternal, peer_id: PeerUUID) {
    this.pending_calls.delete(peer_id);
    const pc = this.peer_connection.get(peer_id);
    if (pc) {
        pc.close();
        this.peer_connection.delete(peer_id);
    }
    this.local_video_transceivers.delete(peer_id);
    this.remote_video_roles.delete(peer_id);
    this.remote_device_state.delete(peer_id);
    this.pending_candidates.delete(peer_id);
    this.webcam_streams.delete(peer_id);
    this.live_streams.delete(peer_id);
    this.i_am_watching = this.i_am_watching.filter((item) => item !== peer_id);
    this.watching_me = this.watching_me.filter((item) => item !== peer_id);
    const video_pair = document.getElementById(this.connection_id + "-video-pair-" + peer_id);
    if (video_pair) {
        video_pair.outerHTML = '';
    }
};