import { v1_shared_message_real, v1_shared_room } from 'rebuttal-protocol/iface/v1/shared.iface';
import { RebuttalClientInternal } from '../types';
import { render_message_element } from './render_message_element';
import { build_seen_index } from './render_text_room';

function group_announcements_and_replies(
    room: v1_shared_room,
    all_messages: v1_shared_message_real[],
): {
    top_level: v1_shared_message_real[];
    replies_by_parent: Map<number, v1_shared_message_real[]>;
} {
    const messages_by_idx = new Map<number, v1_shared_message_real>();
    for (const msg of all_messages) {
        messages_by_idx.set(msg.ref.idx, msg);
    }

    const top_level: v1_shared_message_real[] = [];
    const replies_by_parent = new Map<number, v1_shared_message_real[]>();

    for (const msg of all_messages) {
        const same_room_replies = (msg.reply ?? []).filter((r) => r.room_id === room.id);
        if (same_room_replies.length === 0) {
            top_level.push(msg);
        } else {
            const parent_ref = same_room_replies[0];
            // Hide replies whose referenced announcement is not loaded in view yet
            if (messages_by_idx.has(parent_ref.idx)) {
                const list = replies_by_parent.get(parent_ref.idx) ?? [];
                list.push(msg);
                replies_by_parent.set(parent_ref.idx, list);
            }
        }
    }

    return { top_level, replies_by_parent };
}

export function render_announcement_room(
    client: RebuttalClientInternal,
    room: v1_shared_room,
): void {
    client.el.mid_view.classList.remove('stage-layout');
    client.el.voice_view.style.display = 'none';
    client.el.announcement_view.style.display = '';
    client.el.stage_text_pane.style.display = '';
    client.el.text_view.style.display = 'none';


    const can_post = client.has_perm('postAnnouncement');
    const is_replying = client.cached_replies.length > 0;
    if (can_post || is_replying) {
        client.el.text_input_form.style.display = '';
        client.el.text_input.disabled = false;
        client.el.text_input.placeholder = is_replying
            ? 'Reply to announcement...'
            : 'Publish an announcement...';
    } else {
        client.el.text_input_form.style.display = 'none';
    }

    const current_room_state = client.rooms.get(room.id);
    const current_view_messages = current_room_state?.segments;
    if (current_view_messages === undefined) {
        client.render_upload_queue();
        return;
    }

    const all_messages: v1_shared_message_real[] = [];
    const sorted_segment_keys = [...current_view_messages.keys()].sort((a, b) => a - b);
    for (const seg_key of sorted_segment_keys) {
        const seg = current_view_messages.get(seg_key);
        if (seg) {
            all_messages.push(...seg);
        }
    }
    all_messages.sort((a, b) => a.ref.idx - b.ref.idx);

    const { top_level, replies_by_parent } = group_announcements_and_replies(room, all_messages);
    const users_by_seen_idx = build_seen_index(client, room.id);

    const container = document.createElement('div');
    container.className = 'announcement-feed';

    for (const announcement of top_level) {
        const thread = document.createElement('div');
        thread.className = 'announcement-thread';

        const post_el = render_message_element(
            client,
            room,
            announcement,
            users_by_seen_idx,
            false,
            false,
        );
        post_el.classList.add('announcement-post');
        thread.appendChild(post_el);

        const child_replies = replies_by_parent.get(announcement.ref.idx) ?? [];
        if (child_replies.length > 0) {
            const replies_box = document.createElement('div');
            replies_box.className = 'announcement-replies';
            for (const rep of child_replies) {
                const rep_el = render_message_element(
                    client,
                    room,
                    rep,
                    users_by_seen_idx,
                    false,
                    true,
                );
                replies_box.appendChild(rep_el);
            }
            thread.appendChild(replies_box);
        }

        container.appendChild(thread);
    }
    client.el.announcement_view.replaceChildren(container);
    requestAnimationFrame(() => {
        client.flush_seen_for_current_view();
    });
    const earliest_seg_num = client.get_earliest_text_segment(room.id);
    if (
        earliest_seg_num !== undefined &&
        earliest_seg_num > 0 &&
        client.el.announcement_view.scrollHeight <= client.el.announcement_view.clientHeight
    ) {
        client.load_more_text();
    }
    client.render_upload_queue();
}
