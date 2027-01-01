import { RebuttalClientInternal } from "../types";

export function get_user_name(this: RebuttalClientInternal): string {
    return this.user_friendly_name;
};
