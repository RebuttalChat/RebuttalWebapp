import client_template_room_selector from '../../templates/client-room-selector.html';
import { bind_textroom_context_menu, bind_voiceroom_context_menu } from "../context_menus";
import { RebuttalClientInternal } from "../types";
import { v1_shared_room } from 'rebuttal-protocol/iface/v1/shared.iface';

export function populate_room_list(this: RebuttalClientInternal) {
    /* Remove rows no longer in room list */
    const valid_ids = new Set(
        this.room_list.map((r) => `${this.connection_id}-room-${r.id}-selector`),
    );
    for (const child of [...this.el.room_list.querySelectorAll('.room-selector:not(.plugin-window-selector)')]) {
        if (!valid_ids.has(child.id)) {
            child.remove();
        }
    }
    if (this.current_view && !this.room_list.some((r) => r.id === this.current_view)) {
        this.current_view = null;
    }

    const public_rooms = this.room_list
        .filter((r) => r.owner === undefined)
        .sort((a, b) => a.position - b.position || a.name.localeCompare(b.name));

    const private_rooms = this.room_list
        .filter((r) => r.owner !== undefined)
        .sort((a, b) =>
            this.get_room_display_name(a).localeCompare(this.get_room_display_name(b)),
        );

    const private_header = document.getElementById(`${this.connection_id}-private-room-header`);
    const plugin_list = this.el.room_list.querySelector('.plugin-window-list');

    const insert_public_room = (el: HTMLElement) => {
        if (private_header) {
            this.el.room_list.insertBefore(el, private_header);
        } else if (plugin_list) {
            this.el.room_list.insertBefore(el, plugin_list);
        } else {
            this.el.room_list.appendChild(el);
        }
    };

    const insert_private_room = (el: HTMLElement) => {
        if (plugin_list) {
            this.el.room_list.insertBefore(el, plugin_list);
        } else {
            this.el.room_list.appendChild(el);
        }
    };

    const render_room_row = (room: v1_shared_room, is_private: boolean): boolean => {
        if ((room.type === 'text' || room.type === 'announcement') && this.current_view == null) {
            this.set_current_view(room.id);
            return true;
        }

        const display_name = this.get_room_display_name(room);
        const is_voice_like = room.type === 'voice' || room.type === 'stage';
        const room_label = this.get_or_reconstitute(
            this.connection_id + "-room-" + room.id + "-selector",
            client_template_room_selector,
            {
                roomid: room.id,
                roomname: display_name,
                roomimg: is_voice_like ? 'vroom.svg' : 'room.svg',
            },
        );

        room_label.classList.toggle('private-room-selector', is_private);
        room_label.classList.toggle('selected', this.current_view == room.id);

        room_label.onclick = () => {
            this.set_current_view(room.id);
        };
        (<HTMLDivElement>room_label.getElementsByClassName("room-selector-text")[0]).textContent =
            display_name;

        if (is_voice_like) {
            bind_voiceroom_context_menu(this, room_label, room);
        } else {
            bind_textroom_context_menu(this, room_label, room);
        }

        if (is_private) {
            insert_private_room(room_label);
        } else {
            insert_public_room(room_label);
        }
        return false;
    };
    for (const room of public_rooms) {
        if (render_room_row(room, false)) return;
    }
    for (const room of private_rooms) {
        if (render_room_row(room, true)) return;
    }
}