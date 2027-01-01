import type { RoomUUID } from 'rebuttal-protocol/iface/v1/shared.iface';
import type { RebuttalClientInternal, RoomState } from '../types';

export function get_or_create_room(
    this: RebuttalClientInternal,
    room_id: RoomUUID,
): RoomState {
    let room = this.rooms.get(room_id);
    if (!room) {
        room = {
            segments: new Map(),
            seen_by_user: new Map(),
        };
        this.rooms.set(room_id, room);
    }
    return room;
}
