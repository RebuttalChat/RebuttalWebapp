import type {
    UserUUID,
    v1_shared_room,
    v1_shared_room_type,
    v1_shared_user,
} from 'rebuttal-protocol/iface/v1/shared.iface';
import template_create_private_room from '../../../templates/local-window-create-private-room.html';
import template_create_room from '../../../templates/local-window-create-room.html';
import template_rename_room from '../../../templates/local-window-rename-room.html';
import { hydrate_template } from '../dom';
import type { LocalWindowAction, WindowManager } from '../window_manager';

type CreateRoomModalRefKey = 'room-name' | 'room-type' | 'room-pos';

export function open_create_room_modal(
    wm: WindowManager,
    conn_id: string,
    default_position: number,
    on_create: (name: string, room_type: v1_shared_room_type, position: number) => void,
): void {
    const { root: body, refs } = hydrate_template<CreateRoomModalRefKey>(template_create_room, {
        client: conn_id,
    });
    const name_input = refs['room-name'] as HTMLInputElement;
    const type_select = refs['room-type'] as HTMLSelectElement;
    const pos_input = refs['room-pos'] as HTMLInputElement;
    pos_input.value = String(default_position);

    const commit = () => {
        const name = name_input.value.trim();
        if (!name) return;
        const room_type = type_select.value;
        const pos = parseInt(pos_input.value, 10) || 0;
        on_create(name, room_type as v1_shared_room_type, pos);
        wm.hide_overlay();
    };
    name_input.onkeydown = (e: KeyboardEvent) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            commit();
        }
    };
    wm.present_local({
        title: 'Create Room',
        width: 420,
        body,
        actions: [
            {
                label: 'Cancel',
                style: 'default',
                closeWindow: true,
                on_click: () => { },
            },
            {
                label: 'Create',
                style: 'suggested',
                closeWindow: false,
                on_click: commit,
            },
        ],
    });
    name_input.focus();
}

type RenameRoomModalRefKey = 'room-name';

export function open_rename_room_modal(
    wm: WindowManager,
    conn_id: string,
    current_name: string,
    on_rename: (new_name: string) => void,
): void {
    const { root: body, refs } = hydrate_template<RenameRoomModalRefKey>(template_rename_room, {
        client: conn_id,
    });
    const input = refs['room-name'] as HTMLInputElement;
    input.value = current_name;

    const commit = () => {
        const next = input.value.trim();
        if (!next) return;
        on_rename(next);
        wm.hide_overlay();
    };
    input.onkeydown = (e: KeyboardEvent) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            commit();
        }
    };
    wm.present_local({
        title: 'Rename Room',
        width: 400,
        body,
        actions: [
            {
                label: 'Cancel',
                style: 'default',
                closeWindow: true,
                on_click: () => { },
            },
            {
                label: 'Rename',
                style: 'suggested',
                closeWindow: false,
                on_click: commit,
            },
        ],
    });
    input.focus();
}

type CreatePrivateRoomModalRefKey = 'room-type' | 'room-name' | 'members-list';

export function open_create_private_room_modal(
    wm: WindowManager,
    conn_id: string,
    users: v1_shared_user[],
    self_id: UserUUID | undefined,
    on_create: (room_type: v1_shared_room_type, members: UserUUID[], room_name?: string) => void,
): void {
    const { root: body, refs } = hydrate_template<CreatePrivateRoomModalRefKey>(
        template_create_private_room,
        { client: conn_id },
    );
    const type_select = refs['room-type'] as HTMLSelectElement;
    const name_input = refs['room-name'] as HTMLInputElement;
    const members_list = refs['members-list'];

    const selected = new Set<UserUUID>();
    const other_users = users.filter((u) => u.id !== self_id && !u.hidden);

    if (other_users.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'window-text window-text-caption';
        empty.textContent = 'No other users available.';
        members_list.appendChild(empty);
    } else {
        for (const user of other_users) {
            const row = document.createElement('label');
            row.className = 'window-hstack';
            row.style.cursor = 'pointer';

            const cb = document.createElement('input');
            cb.type = 'checkbox';
            cb.onchange = () => {
                if (cb.checked) {
                    selected.add(user.id);
                } else {
                    selected.delete(user.id);
                }
            };

            const name = document.createElement('span');
            name.className = 'window-text';
            name.textContent = user.name;

            row.append(cb, name);
            members_list.appendChild(row);
        }
    }

    const commit = () => {
        if (selected.size === 0) return;
        const room_type = type_select.value as v1_shared_room_type;
        const trimmed_name = name_input.value.trim();
        on_create(
            room_type,
            [...selected],
            trimmed_name.length > 0 ? trimmed_name : undefined,
        );
        wm.hide_overlay();
    };

    wm.present_local({
        title: 'Create Private Room',
        width: 420,
        body,
        actions: [
            {
                label: 'Cancel',
                style: 'default',
                closeWindow: true,
                on_click: () => { },
            },
            {
                label: 'Create',
                style: 'suggested',
                closeWindow: false,
                on_click: commit,
            },
        ],
    });
}

export function open_manage_private_room_modal(
    wm: WindowManager,
    room: v1_shared_room,
    users: v1_shared_user[],
    self_id: UserUUID | undefined,
    on_invite: (user_ids: UserUUID[]) => void,
    on_remove: (user_id: UserUUID) => void,
): void {
    const body = document.createElement('div');
    body.className = 'window-vstack';

    const is_owner = Boolean(self_id && room.owner === self_id);
    const member_set = new Set(room.members);

    const current_section = document.createElement('div');
    current_section.className = 'window-section';
    const current_title = document.createElement('div');
    current_title.className = 'window-section-title';
    current_title.textContent = `Members (${room.members.length})`;
    const current_box = document.createElement('div');
    current_box.className = 'window-section-body';

    for (const member_id of room.members) {
        const u = users.find((user) => user.id === member_id);
        const row = document.createElement('div');
        row.className = 'window-row-between';

        const label = document.createElement('span');
        label.className = 'window-text';
        const suffix = member_id === room.owner ? ' (Owner)' : member_id === self_id ? ' (You)' : '';
        label.textContent = `${u ? u.name : '[deleted user]'}${suffix}`;
        row.appendChild(label);

        if (is_owner && member_id !== self_id) {
            const kick_btn = document.createElement('button');
            kick_btn.type = 'button';
            kick_btn.className = 'window-btn window-btn-destructive';
            kick_btn.textContent = 'Remove';
            kick_btn.onclick = () => {
                on_remove(member_id);
                wm.hide_overlay();
            };
            row.appendChild(kick_btn);
        }
        current_box.appendChild(row);
    }
    current_section.append(current_title, current_box);
    body.appendChild(current_section);

    const candidates = users.filter((u) => !member_set.has(u.id) && !u.hidden);
    const to_invite = new Set<UserUUID>();

    if (candidates.length > 0) {
        const invite_section = document.createElement('div');
        invite_section.className = 'window-section';
        const invite_title = document.createElement('div');
        invite_title.className = 'window-section-title';
        invite_title.textContent = 'Add Members';
        const invite_box = document.createElement('div');
        invite_box.className = 'window-section-body';
        invite_box.style.maxHeight = '140px';
        invite_box.style.overflowY = 'auto';
        for (const cand of candidates) {
            const row = document.createElement('label');
            row.className = 'window-hstack';
            row.style.cursor = 'pointer';
            const cb = document.createElement('input');
            cb.type = 'checkbox';
            cb.onchange = () => {
                if (cb.checked) {
                    to_invite.add(cand.id);
                } else {
                    to_invite.delete(cand.id);
                }
            };
            const name = document.createElement('span');
            name.className = 'window-text';
            name.textContent = cand.name;
            row.append(cb, name);
            invite_box.appendChild(row);
        }
        invite_section.append(invite_title, invite_box);
        body.appendChild(invite_section);
    }
    const actions: LocalWindowAction[] = [
        {
            label: 'Close',
            style: 'default',
            closeWindow: true,
            on_click: () => { },
        },
    ];
    if (self_id && member_set.has(self_id)) {
        actions.unshift({
            label: 'Leave Room',
            style: 'destructive',
            closeWindow: true,
            on_click: () => on_remove(self_id),
        });
    }
    if (candidates.length > 0) {
        actions.push({
            label: 'Invite Selected',
            style: 'suggested',
            closeWindow: false,
            on_click: () => {
                if (to_invite.size === 0) return;
                on_invite([...to_invite]);
                wm.hide_overlay();
            },
        });
    }
    wm.present_local({
        title: 'Private Room Members',
        width: 440,
        body,
        actions,
    });
}