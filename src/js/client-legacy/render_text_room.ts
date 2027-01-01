import { UserUUID, v1_shared_room } from 'rebuttal-protocol/iface/v1/shared.iface';
import client_template_text_segment from '../../templates/client-text-segment.html';
import { RebuttalClientInternal } from '../types';
import { render_message_element } from './render_message_element';

export function build_seen_index(
    client: RebuttalClientInternal,
    room_id: string,
): Map<number, UserUUID[]> {
    const me = client.get_user_uuid();
    const room_seen = client.rooms.get(room_id)?.seen_by_user;
    const users_by_seen_idx = new Map<number, UserUUID[]>();
    if (room_seen) {
        for (const [uid, seen_idx] of room_seen.entries()) {
            if (uid === me) continue;
            const list = users_by_seen_idx.get(seen_idx) ?? [];
            list.push(uid);
            users_by_seen_idx.set(seen_idx, list);
        }
    }
    return users_by_seen_idx;
}

export function finalize_text_scroller(
    client: RebuttalClientInternal,
    room_id: string,
): void {
    requestAnimationFrame(() => {
        client.flush_seen_for_current_view();
    });
    if (client.el.text_chat_scroller.clientHeight >= client.el.text_chat_scroller.scrollHeight) {
        const earliest_seg_num = client.get_earliest_text_segment(room_id);
        if (earliest_seg_num === undefined || earliest_seg_num > 0) {
            client.load_more_text();
        }
    }
    const scroller = client.el.text_chat_scroller;
    if (client.following_bottom) {
        scroller.scrollTo({
            top: scroller.scrollHeight,
            behavior: 'smooth',
        });
    }
    client.render_upload_queue();
}

export function render_text_room(
    client: RebuttalClientInternal,
    room: v1_shared_room,
    standalone = true,
): void {
    if (standalone) {
        client.el.mid_view.classList.remove('stage-layout');
        client.el.voice_view.style.display = 'none';
        client.el.announcement_view.style.display = 'none';
        client.el.stage_text_pane.style.display = '';
    }

    client.el.text_view.style.display = '';
    client.el.text_input_form.style.display = '';
    client.el.text_input.disabled = false;
    client.el.text_input.placeholder = '';

    const current_room_state = client.rooms.get(room.id);
    const current_view_messages = current_room_state?.segments;
    if (current_view_messages === undefined) {
        client.render_upload_queue();
        return;
    }

    const users_by_seen_idx = build_seen_index(client, room.id);
    const hide_dup_name = client.get_app().get_settings().get_hide_duplicate_name();
    let previous_user_uuid: UserUUID | null = null;
    const sorted_segment_keys = [...current_view_messages.keys()].sort((a, b) => a - b);

    for (const segment_key of sorted_segment_keys) {
        const segment_div = client.get_or_reconstitute(
            `${client.connection_id}-text-segment-${room.id}-${segment_key}`,
            client_template_text_segment,
            { segment: `${room.id}-${segment_key}` },
        );

        const segment = current_view_messages.get(segment_key);
        if (segment !== undefined) {
            for (const message of segment) {
                const hide_sender = Boolean(
                    hide_dup_name &&
                    message.user_id &&
                    previous_user_uuid === message.user_id,
                );
                const message_div = render_message_element(
                    client,
                    room,
                    message,
                    users_by_seen_idx,
                    hide_sender,
                    false,
                );
                segment_div.append(message_div);
                previous_user_uuid = message.user_id ?? null;
            }
        }
        client.el.text_chat_scroller.appendChild(segment_div);
    }

    finalize_text_scroller(client, room.id);
}