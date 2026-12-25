import { PeerUUID } from "rebuttal-protocol/iface/v1/shared.iface";
import { RebuttalClientInternal } from "../types";

export function get_live_stream(this: RebuttalClientInternal, peer_id: PeerUUID): MediaStream | null {
    if (this.peer_is_me(peer_id)) {
        return this.get_app().get_local_live_stream();
    }
    const stream = this.live_streams.get(peer_id);
    return stream ? stream : null;
};