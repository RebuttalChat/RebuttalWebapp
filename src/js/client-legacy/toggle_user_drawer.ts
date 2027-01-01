import { RebuttalClientInternal } from "../types";

export function toggle_user_drawer(this: RebuttalClientInternal): void {
    if (this.is_portrait_aspect()) {
        const will_open = !this.el.user_drawer.classList.contains("open");
        this.close_drawers();
        if (will_open) {
            this.el.user_drawer.classList.add("open");
            this.el.drawer_backdrop.classList.add("visible");
        }
    } else {
        this.el.user_drawer.classList.toggle("collapsed");
    }
    requestAnimationFrame(() => this.get_app().update_device_state());
};