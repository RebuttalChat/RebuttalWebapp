import { v1_shared_device_metadata } from "rebuttal-protocol/iface/v1/shared.iface";
import { RebuttalClientInternal } from "../types";
import { refresh_server_settings_ui } from "../server_settings_ui";

export function set_devices(this: RebuttalClientInternal, devices: v1_shared_device_metadata[]): void {
    this.devices = devices;
    refresh_server_settings_ui();
    document.dispatchEvent(new CustomEvent('rebuttal:devices-updated', { detail: { client: this } }));
};