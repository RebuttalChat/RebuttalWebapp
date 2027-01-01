import { RoomUUID } from "rebuttal-protocol/iface/v1/shared.iface";
import { RebuttalClientInternal } from "../types";

export function get_earliest_text_segment(this: RebuttalClientInternal, roomid: RoomUUID): number | undefined {
    const room_messages = this.rooms.get(roomid)?.segments;
    if (!room_messages || room_messages.size === 0) {
        return undefined;
    }
    return Math.min(...room_messages.keys());
};