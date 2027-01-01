import { RebuttalClientInternal } from "../types";

export async function replace_all_peer_media(this: RebuttalClientInternal) {
    const vr = this.get_current_voice_room();
    if (vr != null) {
        if (this.voice_routing === 'sfu') {
            await this.sync_sfu_upstream_media();
        } else {
            const promises: Promise<void>[] = [];
            for (const peer_id of vr.peers) {
                if (!this.peer_is_me(peer_id)) {
                    promises.push(this.replace_peer_media(peer_id));
                }
            }
            await Promise.all(promises);
        }
    }
    this.populate_room();
}