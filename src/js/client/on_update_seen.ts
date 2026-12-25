import { UserUUID, v1_shared_message_reference } from "rebuttal-protocol/iface/v1/shared.iface";
import { RebuttalClientInternal } from "../types";

export function on_update_seen(this: RebuttalClientInternal, user_id: UserUUID, ref: v1_shared_message_reference) {
    if (!this.seen_state.has(ref.room_id)) {
        this.seen_state.set(ref.room_id, new Map());
    }
    this.seen_state.get(ref.room_id)!.set(user_id, ref.idx);
    if (this.current_view === ref.room_id) {
        this.populate_room();
    }
};