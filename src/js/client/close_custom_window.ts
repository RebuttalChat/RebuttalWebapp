import { RebuttalClientInternal } from "../types";

export function close_custom_window(this: RebuttalClientInternal, windowid: string) {
    if (this.window_mgr) {
        this.window_mgr.close(windowid);
    }
};