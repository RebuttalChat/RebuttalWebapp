import { RebuttalClientInternal } from "../types";

export function get_server_url(this: RebuttalClientInternal): URL {
    return this.hostname;
};