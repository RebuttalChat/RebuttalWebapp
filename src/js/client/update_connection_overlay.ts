import { PeerUUID } from "rebuttal-protocol/iface/v1/shared.iface";
import { RebuttalClientInternal } from "../types";

export function update_connection_overlay(this: RebuttalClientInternal, peer_id: PeerUUID, pc?: RTCPeerConnection) {
    const vc = document.getElementById(this.connection_id + "-noconn-" + peer_id);
    if (!vc) return;
    const connected = pc != null && (
        pc.connectionState === "connected"
        || pc.iceConnectionState === "connected"
        || pc.iceConnectionState === "completed"
    );
    vc.style.display = connected ? "none" : "block";
};