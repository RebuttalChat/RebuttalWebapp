import { v1_shared_message_reference } from "rebuttal-protocol/iface/v1/shared.iface";
import { RebuttalClientInternal } from "../types";

export function request_missing_segment(this: RebuttalClientInternal, ref: v1_shared_message_reference) {
    this.pending_jump_ref = ref;
    this.set_following_bottom(false);
    const earliest = this.get_earliest_text_segment(ref.room_id);
    if (earliest === undefined) {
        this.el.load_more_text.textContent = "Loading referenced message...";
        this.send.get_messages(ref.room_id);
    } else if (earliest > 0) {
        this.el.load_more_text.textContent = "Loading referenced message...";
        this.send.get_messages(ref.room_id, earliest - 1);
    } else {
        this.pending_jump_ref = null;
    }
}