import { PeerUUID } from "rebuttal-protocol/iface/v1/shared.iface";
import { RebuttalClientInternal } from "../types";

export function get_peer_connection(this: RebuttalClientInternal, peer_id: PeerUUID): RTCPeerConnection | undefined {
    return this.peer_connection.get(peer_id);
};