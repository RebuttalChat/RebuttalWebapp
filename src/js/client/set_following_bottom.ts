import { RebuttalClientInternal } from "../types";

export function set_following_bottom(this: RebuttalClientInternal, following: boolean, smooth = false): void {
    const scroller = this.el.text_chat_scroller;
    this.following_bottom = following;
    if (this.el.scroll_bottom_btn) {
        this.el.scroll_bottom_btn.style.display = following ? 'none' : 'flex';
    }
    if (following) {
        this.last_chat_y_pos = 0;
        scroller.scrollTo({
            top: scroller.scrollHeight,
            behavior: smooth ? 'smooth' : 'auto',
        });
    }
};