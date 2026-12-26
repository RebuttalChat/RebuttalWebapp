import { v1_shared_message_real, v1_shared_message_reference } from "rebuttal-protocol/iface/v1/shared.iface";
import { RebuttalClientInternal } from "../types";

export function find_cached_message(this: RebuttalClientInternal, ref: v1_shared_message_reference): v1_shared_message_real | null {
    const room_segments = this.rooms.get(ref.room_id)?.segments;
    if (!room_segments) return null;
    for (const segment of room_segments.values()) {
        const found = segment.find((m) => m.ref.idx === ref.idx);
        if (found) return found;
    }
    return null;
};