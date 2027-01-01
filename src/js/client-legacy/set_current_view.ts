import { RoomUUID } from "rebuttal-protocol/iface/v1/shared.iface";
import { RebuttalClientInternal } from "../types";

export function set_current_view(this: RebuttalClientInternal, roomid: RoomUUID, follow_bottom = true): void {
    const room = this.get_room(roomid);
    if (room != null) {
        if (this.is_portrait_aspect()) {
            this.close_drawers();
        }
        this.last_user_activity_at = Date.now();
        const view_changed = this.current_view !== roomid;
        this.current_view = roomid;
        if (view_changed) {
            if (this.pending_jump_ref && this.pending_jump_ref.room_id !== roomid) {
                this.pending_jump_ref = null;
            }
            this.el.load_more_text.textContent = "";
            this.el.text_chat_scroller.replaceChildren(this.el.load_more_text);
            this.el.announcement_view.replaceChildren();
            this.set_following_bottom(follow_bottom, false);
        }
        if (room.type === 'text' || room.type === 'announcement' || room.type === 'stage') {
            this.send.get_messages(roomid);
        }
        this.populate_room_list();
        this.populate_room();
    }
};