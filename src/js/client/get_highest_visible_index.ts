import { RebuttalClientInternal } from "../types";

export function get_highest_visible_idx(this: RebuttalClientInternal): number | null {
    const room_id = this.current_view;
    if (!room_id) return null;
    const scroller = this.el.text_chat_scroller;
    if (!scroller || scroller.clientHeight === 0) return null;

    const scroller_rect = scroller.getBoundingClientRect();
    const rows = scroller.querySelectorAll<HTMLElement>('.message[data-msg-idx]');
    let max_visible_idx: number | null = null;

    for (const row of rows) {
        if (row.dataset.roomId !== room_id) continue;
        const idx = Number(row.dataset.msgIdx);
        if (!Number.isFinite(idx)) continue;

        const rect = row.getBoundingClientRect();
        if (rect.height === 0) continue;

        const bottom_in_view =
            rect.bottom >= scroller_rect.top &&
            rect.bottom <= scroller_rect.bottom + 1;

        /* Oh MY */
        if (bottom_in_view && (max_visible_idx === null || idx > max_visible_idx)) {
            max_visible_idx = idx;
        }
    }
    return max_visible_idx;
};