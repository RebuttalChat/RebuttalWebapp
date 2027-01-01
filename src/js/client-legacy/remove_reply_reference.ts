import { v1_shared_message_reference } from "rebuttal-protocol/iface/v1/shared.iface";
import { RebuttalClientInternal } from "../types";

export function remove_reply_reference(this: RebuttalClientInternal, ref: v1_shared_message_reference) {
    this.cached_replies = this.cached_replies.filter(
        (r) => !(r.room_id === ref.room_id && r.idx === ref.idx),
    );
    this.render_reply_queue();
};