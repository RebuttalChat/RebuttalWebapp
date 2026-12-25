import { v1_shared_message_reference } from "rebuttal-protocol/iface/v1/shared.iface";
import { RebuttalClientInternal } from "../types";

export function on_message_receipt(this: RebuttalClientInternal, req_id: string, ref?: v1_shared_message_reference) {
    this.pending_messages.delete(req_id);
    this.update_pending_indicator();
    if (!ref) {
        console.warn("Message refused by server for req_id:", req_id);
    }
};