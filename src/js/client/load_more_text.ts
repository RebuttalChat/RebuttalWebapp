import { RebuttalClientInternal } from "../types";

export function load_more_text(this: RebuttalClientInternal) {
    if (this.current_view == null) {
        return;
    }
    if (!this.messages.has(this.current_view)) {
        console.log("We currently have no room.");
        return;
    }
    const segment = this.get_earliest_text_segment(this.current_view);
    if (segment != undefined && segment <= 0) {
        return;
    }
    this.el.load_more_text.textContent = "Loading more...";
    if (segment == undefined) {
        this.send.get_messages(this.current_view);
    } else {
        this.send.get_messages(this.current_view, segment - 1);
    }
    // If this was caused by putting scroll to top then reposition so we don't loop on it
    if (this.el.text_chat_scroller.scrollTop < 1) {
        this.el.text_chat_scroller.scrollTop = 1;
    }
};