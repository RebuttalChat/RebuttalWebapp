import { v1_shared_message_reference } from "rebuttal-protocol/iface/v1/shared.iface";
import { RebuttalClientInternal } from "../types";

export function add_reply_reference(this: RebuttalClientInternal, ref: v1_shared_message_reference) {
    const exists = this.cached_replies.some(
        (r) => r.room_id === ref.room_id && r.idx === ref.idx,
    );
    if (!exists) {
        this.cached_replies.push(ref);
        this.render_reply_queue();
    }
    this.el.text_input.focus();
};