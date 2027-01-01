import { v1_shared_room } from "rebuttal-protocol/iface/v1/shared.iface";
import { RebuttalClientInternal } from "../types";

export function on_private_room_overview(this: RebuttalClientInternal, rooms: v1_shared_room[]) {
    this.admin_private_rooms = rooms;
};