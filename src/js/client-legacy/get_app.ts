import { RebuttalApp, RebuttalClientInternal } from "../types";

export function get_app(this: RebuttalClientInternal): RebuttalApp {
    return this.app;
};