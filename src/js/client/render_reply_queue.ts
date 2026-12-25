import client_template_reply_queue_pill from '../../templates/client-reply-queue-pill.html';
import { RebuttalClientInternal } from "../types";

export function render_reply_queue(this: RebuttalClientInternal) {
    const bar = this.el.reply_queue;
    if (!bar) return;
    bar.replaceChildren();
    if (this.cached_replies.length === 0) {
        bar.style.display = 'none';
        return;
    }
    bar.style.display = 'flex';
    const theme = this.get_app().get_settings().get_theme();
    for (const ref of this.cached_replies) {
        const room = this.get_room(ref.room_id);
        const cached_msg = this.find_cached_message(ref);
        let avatar_src = '';
        let label_text = `↪ #${room ? room.name : ref.room_id.slice(0, 6)} #${ref.idx}`;

        if (cached_msg) {
            const ref_user = cached_msg.user_id
                ? this.get_user_by_uuid(cached_msg.user_id)
                : null;
            const author_name = cached_msg.type === 'webhook'
                ? (cached_msg.user_name || 'Webhook')
                : (ref_user ? ref_user.name : '[deleted user]');
            avatar_src = cached_msg.type === 'webhook'
                ? (cached_msg.img || `img/${theme}/avatar.svg`)
                : (ref_user?.avatar || `img/${theme}/avatar.svg`);

            const snippet = cached_msg.text.length > 36
                ? cached_msg.text.slice(0, 36).trimEnd() + '…'
                : (cached_msg.text || '[attachment]');
            label_text = `#${room ? room.name : ref.room_id.slice(0, 6)} · ${author_name}: ${snippet}`;
        }

        const pill = this.reconstitute(client_template_reply_queue_pill, {
            avatar: avatar_src,
            label: label_text,
        });
        if (!avatar_src) {
            pill.querySelector('.reply-ref-avatar')?.remove();
        }
        const remove_btn = pill.querySelector<HTMLButtonElement>('.reply-queue-remove');
        if (remove_btn) {
            remove_btn.onclick = () => this.remove_reply_reference(ref);
        }

        bar.appendChild(pill);
    }


}