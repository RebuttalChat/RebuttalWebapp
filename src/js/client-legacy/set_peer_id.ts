import { PeerUUID } from "rebuttal-protocol/iface/v1/shared.iface";
import { RebuttalClientInternal } from "../types";

export function set_peer_id(this: RebuttalClientInternal, peer_id: PeerUUID | null): void {
    this.peer_id = peer_id;
};