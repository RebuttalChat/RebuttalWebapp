import { RebuttalClientInternal } from "../types";

export function toggle_room_drawer(this: RebuttalClientInternal): void {
    if (this.is_portrait_aspect()) {
        const will_open = !this.el.room_drawer.classList.contains("open");
        this.close_drawers();
        if (will_open) {
            this.el.room_drawer.classList.add("open");
            this.el.drawer_backdrop.classList.add("visible");
        }
    } else {
        this.el.room_drawer.classList.toggle("collapsed");
    }
};