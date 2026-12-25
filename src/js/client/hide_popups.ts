import { RebuttalClientInternal } from "../types";

export function hide_popups(this: RebuttalClientInternal): void {
    this.el.invite_popup.style.display = 'none';
    this.el.popup_container.style.display = 'none';
    this.el.add_user_popup.style.display = 'none';
    this.el.add_room_popup.style.display = 'none';
};