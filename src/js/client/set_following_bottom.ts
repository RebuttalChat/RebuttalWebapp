import { RebuttalClientInternal } from "../types";

export function set_following_bottom(this: RebuttalClientInternal, following: boolean, smooth = false): void {
    this.following_bottom = following;
    if (this.el.scroll_bottom_btn) {
        this.el.scroll_bottom_btn.style.display = following ? 'none' : 'flex';
    }
    if (following) {
        this.last_chat_y_pos = 0;
        this.el.text_chat_scroller.scrollTo({
            top: this.el.text_chat_scroller.scrollHeight,
            behavior: smooth ? 'smooth' : 'auto',
        });
    }
};