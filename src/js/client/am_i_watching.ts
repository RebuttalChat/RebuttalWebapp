import { PeerUUID } from "rebuttal-protocol/iface/v1/shared.iface";
import { RebuttalClientInternal } from "../types";

export function am_i_watching(this: RebuttalClientInternal, peer_id: PeerUUID): boolean {
    return this.peers.get(peer_id)?.watching_me ?? false;
};