import { PeerUUID } from "rebuttal-protocol/iface/v1/shared.iface";
import { RebuttalClientInternal } from "../types";

export function restart_stream(this: RebuttalClientInternal, peer_id: PeerUUID) {
    if (this.voice_routing === 'sfu') {
        return;
    }
    this.cleanup_stream(peer_id); // Have you tried turning it off and on again
    if (this.peer_id && this.peer_id > peer_id) {
        this.create_peer_connection(peer_id);
    }
};