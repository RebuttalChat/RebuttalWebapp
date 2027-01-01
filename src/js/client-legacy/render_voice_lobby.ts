import client_template_lobby from '../../templates/voice-lobby.html';
import client_template_lobby_user from '../../templates/voice-lobby-user.html';
import { v1_shared_room, v1_shared_user } from 'rebuttal-protocol/iface/v1/shared.iface';
import { RebuttalClientInternal } from '../types';
import { bind_user_context_menu } from '../context_menus';

export function render_voice_lobby(
    client: RebuttalClientInternal,
    room: v1_shared_room,
): void {
    client.el.voice_view.replaceChildren();

    const lobby = client.reconstitute(client_template_lobby, {
        client: client.connection_id,
        roomid: room.id,
    });

    const title = lobby.querySelector<HTMLElement>('.voice-lobby-title');
    if (title) {
        title.textContent = room.name;
    }

    const list = lobby.querySelector<HTMLElement>('.voice-lobby-users');
    const empty = lobby.querySelector<HTMLElement>('.voice-lobby-empty');
    const more = lobby.querySelector<HTMLElement>('.voice-lobby-more');

    const max_preview_users = 8;
    const lobby_users = room.peers
        .map((peer_id) => client.get_user_by_peer_id(peer_id))
        .filter((u): u is v1_shared_user => u !== null)
        .sort((a, b) => a.id.localeCompare(b.id));
    const visible = lobby_users.slice(0, max_preview_users);
    const overflow = lobby_users.length - visible.length;

    if (list && empty && more) {
        if (visible.length === 0) {
            empty.style.display = '';
            more.style.display = 'none';
        } else {
            empty.style.display = 'none';
            for (const full_user of visible) {
                const row = client.reconstitute(client_template_lobby_user, {
                    client: client.connection_id,
                    userid: full_user.id,
                });

                const img = row.querySelector<HTMLImageElement>('.voice-lobby-avatar');
                if (img) {
                    img.src = full_user.avatar
                        ? full_user.avatar
                        : 'img/' + client.get_app().get_settings().get_theme() + '/avatar.svg';
                }

                const name = row.querySelector<HTMLElement>('.voice-lobby-name');
                if (name) {
                    name.textContent = full_user.name;
                }

                bind_user_context_menu(client, row, full_user);
                list.insertBefore(row, more);
            }

            if (overflow > 0) {
                more.textContent = `+ ${overflow} more`;
                more.style.display = '';
            } else {
                more.style.display = 'none';
            }
        }
    }

    const join_btn = lobby.querySelector<HTMLButtonElement>('.voice-lobby-join');
    if (join_btn) {
        join_btn.onclick = () => {
            client.send.join_room(room.id);
        };
    }

    client.el.voice_view.appendChild(lobby);
}

