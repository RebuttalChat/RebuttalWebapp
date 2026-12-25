import { PeerUUID } from "rebuttal-protocol/iface/v1/shared.iface";
import { FullscreenType, RebuttalClientInternal } from "../types";

export function set_watching(this: RebuttalClientInternal, peer_id: PeerUUID, watching: boolean) {
    if (this.i_am_watching.includes(peer_id) === watching) {
        return;
    }
    if (watching) {
        this.i_am_watching.push(peer_id);
    } else {
        const owner = this.get_user_by_peer_id(peer_id);
        const metadata = this.get_app().get_fullscreen_metadata();
        if (metadata && (metadata.type == FullscreenType.WEBCAM || metadata.type == FullscreenType.LIVESTREAM) && owner && metadata.userid == owner.id) {
            this.get_app().close_fullscreen();
        }
        this.i_am_watching = this.i_am_watching.filter((item) => item !== peer_id);
    }
    this.populate_room();
    this.send.peer_video(watching ? "stream_on" : "stream_off", peer_id);
};