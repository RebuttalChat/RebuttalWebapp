import { RebuttalClientInternal } from "../types";

export function close_connections(this: RebuttalClientInternal) {
    for (const peer of this.peers.values()) {
        peer.pc?.close();
    }
    this.peers.clear();
    this.el.voice_view.innerHTML = "";
};