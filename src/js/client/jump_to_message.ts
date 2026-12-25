import type { v1_shared_message_reference } from "rebuttal-protocol/iface/v1/shared.iface";
import { RebuttalClientInternal } from "../types";
export function jump_to_message(this: RebuttalClientInternal, ref: v1_shared_message_reference): void {
    if (!this.get_room(ref.room_id)) return;
    if (this.current_view !== ref.room_id) {
        this.pending_jump_ref = ref;
        this.set_current_view(ref.room_id, false);
        requestAnimationFrame(() => { this.highlight_target(ref) });
    } else {
        this.highlight_target(ref);
    }
}