import { PeerUUID } from "rebuttal-protocol/iface/v1/shared.iface";
import { RebuttalClientInternal } from "../types";

export function set_watching_me(this: RebuttalClientInternal, peer_id: PeerUUID, watching: boolean) {
    if (watching) {
        this.get_or_create_peer(peer_id).watching_me = true;
    } else {
        const peer = this.peers.get(peer_id);
        if (peer) {
            peer.watching_me = false;
        }
    }
    this.get_app().sync_overlay();
    return this.replace_peer_media(peer_id);
};