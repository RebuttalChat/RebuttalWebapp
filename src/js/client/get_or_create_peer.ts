import type { PeerUUID } from 'rebuttal-protocol/iface/v1/shared.iface';
import type { PeerSession, RebuttalClientInternal } from '../types';

export function get_or_create_peer(
    this: RebuttalClientInternal,
    peer_id: PeerUUID,
): PeerSession {
    let peer = this.peers.get(peer_id);
    if (!peer) {
        peer = {
            pending_call: false,
            pending_candidates: [],
            remote_video_roles: new Map(),
            local_video_transceivers: {},
            i_am_watching: false,
            watching_me: false,
        };
        this.peers.set(peer_id, peer);
    }
    return peer;
};