import { RebuttalClientInternal } from "../types";

export function set_server_name(this: RebuttalClientInternal, name: string): void {
    this.server_name = name;
};