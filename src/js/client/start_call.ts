import { PeerUUID } from "rebuttal-protocol/iface/v1/shared.iface";
import { RebuttalClientInternal } from "../types";

export function start_call(this: RebuttalClientInternal, peer_id: PeerUUID) {
    if (this.peer_id == null || this.peer_connection.has(peer_id)) {
        return;
    }
    if (this.peer_id > peer_id) {
        this.create_peer_connection(peer_id);
    }
};