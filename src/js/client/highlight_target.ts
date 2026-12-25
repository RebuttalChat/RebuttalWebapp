import { v1_shared_message_reference } from "rebuttal-protocol/iface/v1/shared.iface";
import { RebuttalClientInternal } from "../types";

export function highlight_target(this: RebuttalClientInternal, ref: v1_shared_message_reference) {
    const target = document.getElementById(
        `${this.connection_id}-text-message-${ref.room_id}-${ref.idx}`,
    );
    if (!target) {
        this.request_missing_segment(ref);
        return;
    }

    this.pending_jump_ref = null;
    this.set_following_bottom(false);
    target.scrollIntoView({ behavior: 'smooth', block: 'center' });

    const prev_timer = Number(target.dataset.highlightTimer);
    if (Number.isFinite(prev_timer)) {
        window.clearTimeout(prev_timer);
    }
    target.classList.remove('message-jump-highlight');
    void target.offsetWidth;
    target.classList.add('message-jump-highlight');

    const timer_id = window.setTimeout(() => {
        target.classList.remove('message-jump-highlight');
        delete target.dataset.highlightTimer;
    }, 5000);
    target.dataset.highlightTimer = String(timer_id);
};

