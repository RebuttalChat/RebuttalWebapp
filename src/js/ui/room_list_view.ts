import type { RoomUUID, v1_shared_room } from 'rebuttal-protocol/iface/v1/shared.iface';
import client_template_room_selector from '../../templates/client-room-selector.html';
import type { AppEngine } from '../app/types';
import type { ClientEngine } from '../client/types';
import { hydrate_template } from './dom';

export interface RoomListViewDeps {
    app: AppEngine;
    client: ClientEngine;
    room_list_container: HTMLElement;
    private_header: HTMLElement;
    add_room_btn: HTMLButtonElement;
    add_private_room_btn: HTMLButtonElement;
    on_open_create_room?: (is_private: boolean) => void;
    on_room_context_menu?: (e: MouseEvent, room: v1_shared_room) => void;
}

export interface RoomListView {
    dispose(): void;
}

export function mount_room_list_view(deps: RoomListViewDeps): RoomListView {
    const row_nodes = new Map<RoomUUID, HTMLElement>();

    const get_room_display_name = (room: v1_shared_room): string => {
        if (room.owner !== undefined && (!room.name || room.name.trim().length === 0)) {
            const me = deps.client.get_self_user_id();
            const other_names = room.members
                .filter((uid) => uid !== me)
                .map((uid) => deps.client.get_user_by_id(uid)?.name ?? uid.slice(0, 8));
            if (other_names.length > 0) {
                return other_names.join(', ');
            }
        }
        return room.name;
    };

    const sync_add_buttons = (): void => {
        deps.add_room_btn.style.display = deps.client.has_permission('createRoom') ? '' : 'none';
        deps.add_private_room_btn.style.display = deps.client.has_permission('privateRoom')
            ? ''
            : 'none';
    };

    const render = (): void => {
        const rooms = deps.client.get_rooms();
        const current_view = deps.client.get_current_view();

        // Auto-select first text/announcement room if nothing is selected yet
        if (!current_view) {
            const first_default = rooms
                .filter((r) => r.owner === undefined && (r.type === 'text' || r.type === 'announcement'))
                .sort((a, b) => a.position - b.position || a.name.localeCompare(b.name))[0];
            if (first_default) {
                void deps.client.dispatch({
                    type: 'CLIENT_SELECT_ROOM',
                    room_id: first_default.id,
                });
                return;
            }
        }

        const valid_ids = new Set(rooms.map((r) => r.id));
        for (const [id, el] of [...row_nodes.entries()]) {
            if (!valid_ids.has(id)) {
                el.remove();
                row_nodes.delete(id);
            }
        }

        const public_rooms = rooms
            .filter((r) => r.owner === undefined)
            .sort((a, b) => a.position - b.position || a.name.localeCompare(b.name));

        const private_rooms = rooms
            .filter((r) => r.owner !== undefined)
            .sort((a, b) => get_room_display_name(a).localeCompare(get_room_display_name(b)));

        const plugin_list = deps.room_list_container.querySelector('.plugin-window-list');
        const theme = deps.app.get_settings().theme;

        const upsert_row = (room: v1_shared_room, is_private: boolean): void => {
            const display_name = get_room_display_name(room);
            const is_voice_like = room.type === 'voice' || room.type === 'stage';
            const icon_name = is_voice_like ? 'vroom.svg' : 'room.svg';

            let row = row_nodes.get(room.id);
            if (!row) {
                const hydrated = hydrate_template(client_template_room_selector, {
                    client: deps.client.profile_id,
                    roomid: room.id,
                    roomname: display_name,
                    roomimg: icon_name,
                    theme,
                });
                row = hydrated.root;
                row_nodes.set(room.id, row);
            }

            row.classList.toggle('private-room-selector', is_private);
            row.classList.toggle('selected', current_view?.id === room.id);

            const img = row.querySelector('img');
            if (img) {
                img.dataset.src = icon_name;
                img.src = `img/${theme}/${icon_name}`;
            }
            const label = row.getElementsByClassName('room-selector-text')[0] as HTMLElement | undefined;
            if (label) {
                label.textContent = display_name;
            }

            row.onclick = () => {
                void deps.client.dispatch({
                    type: 'CLIENT_SELECT_ROOM',
                    room_id: room.id,
                });
            };
            row.oncontextmenu = (e: MouseEvent) => {
                deps.on_room_context_menu?.(e, room);
            };

            if (is_private) {
                if (plugin_list) {
                    deps.room_list_container.insertBefore(row, plugin_list);
                } else {
                    deps.room_list_container.appendChild(row);
                }
            } else {
                deps.room_list_container.insertBefore(row, deps.private_header);
            }
        };

        for (const room of public_rooms) {
            upsert_row(room, false);
        }
        for (const room of private_rooms) {
            upsert_row(room, true);
        }
    };

    deps.add_room_btn.onclick = () => {
        deps.on_open_create_room?.(false);
    };
    deps.add_private_room_btn.onclick = () => {
        deps.on_open_create_room?.(true);
    };

    const unsubs = [
        deps.client.on('client:rooms_updated', () => render()),
        deps.client.on('client:view_changed', () => render()),
        deps.client.on('client:users_updated', () => render()),
        deps.client.on('client:permissions_changed', () => sync_add_buttons()),
        deps.app.on('app:settings_changed', ({ changed_keys }) => {
            if (changed_keys.includes('theme')) {
                render();
            }
        }),
    ];

    sync_add_buttons();
    render();

    return {
        dispose: () => {
            for (const unsub of unsubs) {
                unsub();
            }
            row_nodes.clear();
        },
    };
}
