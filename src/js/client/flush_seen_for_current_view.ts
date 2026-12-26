import { RebuttalClientInternal } from "../types";

export function flush_seen_for_current_view(this: RebuttalClientInternal) {
    if (!this.current_view) return;
    if (this.get_app().get_active_tab() !== this.connection_id) return;
    if (document.visibilityState !== 'visible' || !document.hasFocus()) return;
    if (Date.now() - this.last_user_activity_at > 15_000) return;

    const highest_idx = this.get_highest_visible_idx();
    if (highest_idx === null) return;

    const room = this.get_or_create_room(this.current_view);
    if (room.last_sent_seen !== undefined && highest_idx <= room.last_sent_seen) return;
    room.last_sent_seen = highest_idx;
    this.send.seen({ room_id: this.current_view, idx: highest_idx });
};