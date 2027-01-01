import { RebuttalClientInternal } from "../types";

export function close_connections(this: RebuttalClientInternal) {
    if (this.sfu_upstream_pc) {
        this.sfu_upstream_pc.close();
        this.sfu_upstream_pc = null;
    }
    this.sfu_upstream_transceivers = {};
    this.sfu_pending_candidates = [];
    this.voice_routing = 'p2p';
    for (const peer of this.peers.values()) {
        peer.pc?.close();
    }
    this.peers.clear();
    this.el.voice_view.innerHTML = "";
};