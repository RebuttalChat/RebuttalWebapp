import { v1_shared_custom_window } from "rebuttal-protocol/iface/v1/shared.iface";
import { RebuttalClientInternal } from "../types";

export function show_custom_window(this: RebuttalClientInternal, custom_window: v1_shared_custom_window) {
    if (this.window_mgr) {
        this.window_mgr.present(custom_window);
    }
};