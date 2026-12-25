import { PeerUUID } from "rebuttal-protocol/iface/v1/shared.iface";
import { RebuttalClientInternal } from "../types";

export function cleanup_stream(this: RebuttalClientInternal, peer_id: PeerUUID) {
    const peer = this.peers.get(peer_id);
    if (peer?.pc) {
        peer.pc.close();
    }
    this.peers.delete(peer_id);
    const video_pair = document.getElementById(this.connection_id + "-video-pair-" + peer_id);
    if (video_pair) {
        video_pair.outerHTML = '';
    }
};