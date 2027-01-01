import { v1_shared_room } from "rebuttal-protocol/iface/v1/shared.iface";
import { RebuttalClientInternal } from "../types";

export function get_room_display_name(this: RebuttalClientInternal, room: v1_shared_room): string {
    if (room.name && room.name.trim().length > 0) {
        return room.name;
    }
    if (room.owner !== undefined) {
        const me = this.get_user_uuid();
        const others = room.members.filter((id) => id !== me);
        const targets = others.length > 0 ? others : room.members;
        const names = targets.map((id) => this.get_user_by_uuid(id)?.name ?? 'Unknown');
        if (names.length > 0) {
            return names.join(', ');
        }
    }
    return 'Private Room';
};