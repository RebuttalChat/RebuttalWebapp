import { RebuttalClientInternal } from "../types";

export function update_pending_indicator(this: RebuttalClientInternal) {
    const el = this.el.pending_spinner;
    if (!el) return;
    const uploads = this.active_upload_count;
    const messages = this.pending_messages.size;
    const total = uploads + messages;
    if (total === 0) {
        el.style.display = 'none';
        return;
    }
    const parts: string[] = [];
    if (uploads > 0) parts.push(`${uploads} upload${uploads === 1 ? '' : 's'} pending`);
    if (messages > 0) parts.push(`${messages} message${messages === 1 ? '' : 's'} pending`);
    el.title = parts.join(', ');
    el.style.display = 'inline-block';
};