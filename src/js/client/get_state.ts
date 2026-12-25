import { RebuttalClientInternal, ServerState } from "../types";

export function get_state(this: RebuttalClientInternal): ServerState {
    return this.state;
};