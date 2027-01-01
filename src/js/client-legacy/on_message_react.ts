import { v1_shared_message_reference, v1_shared_reacts } from "rebuttal-protocol/iface/v1/shared.iface";
import { RebuttalClientInternal } from "../types";

export function on_message_react(this: RebuttalClientInternal, ref: v1_shared_message_reference, reacts: v1_shared_reacts) {
    const room_segments = this.rooms.get(ref.room_id)?.segments;
    if (!room_segments) return;
    for (const seg of room_segments.values()) {
        const msg = seg.find((m) => m.ref.idx === ref.idx);
        if (msg) {
            msg.reacts = reacts;
            if (this.current_view === ref.room_id) {
                this.populate_room();
            }
            break;
        }
    }
};