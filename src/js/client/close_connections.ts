import { RebuttalClientInternal } from "../types";


export function close_connections(this: RebuttalClientInternal) {
    for (const pc of this.peer_connection.values()) {
        pc.close();
    }
    this.peer_connection.clear();
    this.webcam_streams.clear();
    this.live_streams.clear();
    this.i_am_watching = [];
    this.watching_me = [];
    this.el.voice_view.innerHTML = "";
};