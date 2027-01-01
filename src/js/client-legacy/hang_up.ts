import { RebuttalClientInternal } from "../types";

export function hang_up(this: RebuttalClientInternal) {
    this.send.leave_room();
};