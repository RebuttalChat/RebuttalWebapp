import { RebuttalClientInternal } from "../types";

export function is_portrait_aspect(this: RebuttalClientInternal): boolean {
    return window.matchMedia("(max-aspect-ratio: 1/1)").matches;
};