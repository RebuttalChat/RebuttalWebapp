import { RebuttalClientInternal } from "../types";

export function get_two_factor_enabled(this: RebuttalClientInternal): boolean {
    return this.two_factor_enabled;
};
