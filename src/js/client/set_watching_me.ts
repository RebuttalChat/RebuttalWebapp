import { PeerUUID } from "rebuttal-protocol/iface/v1/shared.iface";
import { RebuttalClientInternal } from "../types";

export function set_watching_me(this: RebuttalClientInternal, peer_id: PeerUUID, watching: boolean) {
    if (watching) {
        if (!this.watching_me.includes(peer_id)) {
            this.watching_me.push(peer_id);
        }
    } else {
        this.watching_me = this.watching_me.filter((item) => item !== peer_id);
    }
    return this.replace_peer_media(peer_id);
};