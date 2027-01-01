import { RebuttalClientInternal } from "../types";
import { WindowManager } from "../windows";

export function get_window_manager(this: RebuttalClientInternal): WindowManager | null {
    return this.window_mgr;
};