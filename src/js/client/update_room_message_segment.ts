import { RoomUUID, v1_shared_message_real } from "rebuttal-protocol/iface/v1/shared.iface";
import { RebuttalClientInternal } from "../types";

export function update_room_message_segment(this: RebuttalClientInternal, roomid: RoomUUID, idx: number, messages: v1_shared_message_real[]) {
    if (!this.messages.has(roomid)) {
        this.messages.set(roomid, new Map());
    }
    const room = this.messages.get(roomid);
    if (room != undefined) {
        room.set(idx, messages);
        if (roomid == this.current_view) {
            this.el.load_more_text.textContent = "";
            this.populate_room();

            if (this.pending_jump_ref && this.pending_jump_ref.room_id === roomid) {
                const target_ref = this.pending_jump_ref;
                const found_in_segment = messages.some((m) => m.ref.idx === target_ref.idx);
                if (found_in_segment || this.find_cached_message(target_ref) !== null) {
                    this.pending_jump_ref = null;
                    requestAnimationFrame(() => {
                        this.jump_to_message(target_ref);
                    });
                } else if (idx > 0) {
                    this.el.load_more_text.textContent = "Loading referenced message...";
                    this.send.get_messages(roomid, idx - 1);
                } else {
                    /* Reached segment 0 without finding the message */
                    this.pending_jump_ref = null;
                }
            }
        }

    }
};