import { RebuttalClientInternal } from "../types";

export function get_server_motd(this: RebuttalClientInternal): string {
    return this.server_motd;
};
