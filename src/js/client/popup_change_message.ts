import { v1_shared_message_real } from "rebuttal-protocol/iface/v1/shared.iface";
import { RebuttalClientInternal } from "../types";

export function popup_change_message(this: RebuttalClientInternal, message: v1_shared_message_real) {
    this.window_mgr?.open_edit_message(message.text, (new_text) => {
        this.send.update_message({
            ref: message.ref,
            text: new_text,
            url: undefined,
            tags: undefined,
            attachment: undefined,
            reply: undefined,
        });
    });
};