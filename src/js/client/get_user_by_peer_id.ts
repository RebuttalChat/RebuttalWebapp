import { PeerUUID, v1_shared_user } from "rebuttal-protocol/iface/v1/shared.iface";
import { RebuttalClientInternal } from "../types";

export function get_user_by_peer_id(this: RebuttalClientInternal, peer_id: PeerUUID): v1_shared_user | null {
    for (const user of this.user_list) {
        if (user.peers && user.peers.includes(peer_id)) {
            return user;
        }
    }
    return null;
};