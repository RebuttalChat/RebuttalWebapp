import { RebuttalClientInternal } from "../types";

export function close_drawers(this: RebuttalClientInternal): void {
    this.el.room_drawer.classList.remove("open");
    this.el.user_drawer.classList.remove("open");
    this.el.drawer_backdrop.classList.remove("visible");
};