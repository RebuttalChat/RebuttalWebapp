import { PeerUUID } from "rebuttal-protocol/iface/v1/shared.iface";
import { RebuttalClientInternal } from "../types";

export function get_peer_id(this: RebuttalClientInternal): PeerUUID | null {
    return this.peer_id;
};