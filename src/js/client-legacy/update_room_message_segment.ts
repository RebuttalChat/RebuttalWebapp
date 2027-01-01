import { RoomUUID, v1_shared_message_real } from "rebuttal-protocol/iface/v1/shared.iface";
import { RebuttalClientInternal } from "../types";
import { resolve_asset_url } from "../client_helpers";

export function normalize_message_urls(server_url: URL, is_electron: boolean, msg: v1_shared_message_real): void {
    if (msg.img) {
        msg.img = resolve_asset_url(server_url, is_electron, msg.img);
    }
    for (const att of msg.attachment) {
        att.path = resolve_asset_url(server_url, is_electron, att.path);
        if (att.thumbnail) {
            att.thumbnail = resolve_asset_url(server_url, is_electron, att.thumbnail);
        }
    }
}

export function update_room_message_segment(this: RebuttalClientInternal, roomid: RoomUUID, idx: number, messages: v1_shared_message_real[]) {
    const is_electron = this.get_app().is_running_in_electron();
    for (const msg of messages) {
        normalize_message_urls(this.hostname, is_electron, msg);
    }
    const room = this.get_or_create_room(roomid);
    room.segments.set(idx, messages);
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
                this.el.load_more_text.textContent = "Loading message...";
                this.send.get_messages(roomid, idx - 1);
            } else {
                /* Reached segment 0 without finding the message */
                this.pending_jump_ref = null;
            }
        }
    }
};