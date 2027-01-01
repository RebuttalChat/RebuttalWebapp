import { v0_shared_device } from "rebuttal-protocol/iface/v1/shared.iface";
import { RebuttalClientInternal } from "../types";

export function get_device_descriptor(this: RebuttalClientInternal): v0_shared_device {
    return this.device_descriptor;
};