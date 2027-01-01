import { v1_shared_room } from "rebuttal-protocol/iface/v1/shared.iface";
import { RebuttalClientInternal } from "../types";

export function set_room_list(this: RebuttalClientInternal, roomlist: v1_shared_room[]) {
    this.room_list = roomlist;
    this.populate_room_list();
    this.populate_room();
};