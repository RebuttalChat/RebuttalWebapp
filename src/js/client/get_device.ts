import { v1_shared_device_metadata } from "rebuttal-protocol/iface/v1/shared.iface";
import { RebuttalClientInternal } from "../types";

export function get_devices(this: RebuttalClientInternal): v1_shared_device_metadata[] {
    return this.devices;
};