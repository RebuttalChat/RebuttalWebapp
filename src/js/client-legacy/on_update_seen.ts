import { UserUUID, v1_shared_message_reference } from "rebuttal-protocol/iface/v1/shared.iface";
import { RebuttalClientInternal } from "../types";

export function on_update_seen(this: RebuttalClientInternal, user_id: UserUUID, ref: v1_shared_message_reference) {
    this.get_or_create_room(ref.room_id).seen_by_user.set(user_id, ref.idx);
    if (this.current_view === ref.room_id) {
        this.populate_room();
    }
};