import { PeerUUID } from "rebuttal-protocol/iface/v1/shared.iface";
import { RebuttalClientInternal } from "../types";

export function peer_is_me(this: RebuttalClientInternal, peer_id: PeerUUID | null): boolean {
    if (peer_id == null) {
        return false;
    }
    return peer_id === this.peer_id;
};