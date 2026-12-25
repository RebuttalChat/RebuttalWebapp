import { PeerUUID } from "rebuttal-protocol/iface/v1/shared.iface";
import { RebuttalClientInternal } from "../types";

export function start_call(this: RebuttalClientInternal, peer_id: PeerUUID) {
    if (this.peer_id == null || this.peers.get(peer_id)?.pc != null) {
        return;
    }
    if (this.peer_id > peer_id) {
        this.create_peer_connection(peer_id);
    }
};