import { PeerUUID } from "rebuttal-protocol/iface/v1/shared.iface";
import { RebuttalClientInternal } from "../types";

export function is_watching_me(this: RebuttalClientInternal, peer_id: PeerUUID): boolean {
    return this.watching_me.includes(peer_id);
};