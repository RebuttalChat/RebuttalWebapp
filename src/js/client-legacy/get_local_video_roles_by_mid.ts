import { PeerUUID } from "rebuttal-protocol/iface/v1/shared.iface";
import { MediaContentRole, RebuttalClientInternal } from "../types";

export function get_local_video_roles_by_mid(this: RebuttalClientInternal, peer_id: PeerUUID, pc: RTCPeerConnection): Map<string, MediaContentRole> {
    const roles = new Map<string, MediaContentRole>();
    const peer = this.peers.get(peer_id);
    const slots = peer?.local_video_transceivers;
    const remote_roles = peer?.remote_video_roles;

    for (const tr of pc.getTransceivers()) {
        const mid = tr.mid;
        if (!mid) continue;
        if (slots?.slides === tr) {
            roles.set(mid, "slides");
        } else if (slots?.main === tr) {
            roles.set(mid, "main");
        } else if (remote_roles?.has(mid)) {
            roles.set(mid, remote_roles.get(mid)!);
        }
    }
    return roles;
};