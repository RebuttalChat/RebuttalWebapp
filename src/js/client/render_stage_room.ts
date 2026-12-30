import { v1_shared_room } from 'rebuttal-protocol/iface/v1/shared.iface';
import { RebuttalClientInternal } from '../types';
import { render_voice_lobby } from './render_voice_lobby';
import { render_peer_video_grid } from './render_voice_room';
import { render_text_room } from './render_text_room';
import client_stage_audience from '../../templates/client-stage-audience.html';
import client_stage_raise from '../../templates/client-stage-raise.html'
function render_stage_controls(
    client: RebuttalClientInternal,
    room: v1_shared_room,
    focused_set: Set<string>,
    raised_set: Set<string>,
): void {
    const controls_bar = document.getElementById(
        client.connection_id + '-stage-controls-bar',
    ) as HTMLDivElement | null;
    const action_btn = document.getElementById(
        client.connection_id + '-stage-action-btn',
    ) as HTMLButtonElement | null;
    const raised_list = document.getElementById(
        client.connection_id + '-stage-raised-list',
    ) as HTMLDivElement | null;
    if (!controls_bar || !action_btn || !raised_list) {
        return;
    }

    const my_peer_id = client.peer_id;
    const am_i_speaker = Boolean(my_peer_id && focused_set.has(my_peer_id));
    const am_i_raised = Boolean(my_peer_id && raised_set.has(my_peer_id));
    const can_manage_stage = client.has_perm('manageStage');

    if (my_peer_id) {
        action_btn.style.display = '';
        if (am_i_speaker) {
            action_btn.textContent = 'Step Down to Audience';
            action_btn.onclick = () => {
                client.send.stage_speaker(my_peer_id, false);
            };
        } else if (can_manage_stage) {
            action_btn.textContent = focused_set.size === 0 ? 'Go Live' : 'Join';
            action_btn.onclick = () => {
                client.send.stage_speaker(my_peer_id, true);
            };
        } else {
            action_btn.textContent = am_i_raised ? 'Lower Hand' : 'Raise Hand';
            action_btn.onclick = () => {
                client.send.stage_raise(!am_i_raised);
            };
        }
    } else {
        action_btn.style.display = 'none';
        action_btn.onclick = null;
    }

    const active_chip_ids = new Set<string>();
    if (can_manage_stage && room.raised.length > 0) {
        raised_list.style.display = 'flex';
        for (const raised_peer of room.raised) {
            const chip_id = client.connection_id + '-stage-raise-chip-' + raised_peer;
            active_chip_ids.add(chip_id);
            const u = client.get_user_by_peer_id(raised_peer);
            const chip = client.get_or_reconstitute(
                chip_id,
                client_stage_raise,
                { peerid: raised_peer },
            ) as HTMLButtonElement;
            chip.textContent = `Platform ${u ? u.name : ''}`;
            chip.onclick = () => {
                client.send.stage_speaker(raised_peer, true);
            };
            raised_list.appendChild(chip);
        }
    } else {
        raised_list.style.display = 'none';
    }

    for (const child of [...raised_list.children]) {
        if (!active_chip_ids.has(child.id)) {
            child.remove();
        }
    }

    const has_content = Boolean(my_peer_id) || (can_manage_stage && room.raised.length > 0);
    controls_bar.style.display = has_content ? 'flex' : 'none';
}

function render_stage_audience(
    client: RebuttalClientInternal,
    room: v1_shared_room,
    focused_set: Set<string>,
    raised_set: Set<string>,
): void {
    const audience_bar = document.getElementById(
        client.connection_id + '-stage-audience-bar',
    ) as HTMLDivElement | null;
    if (!audience_bar) {
        return;
    }

    const audience_peers = room.peers.filter((pid) => !focused_set.has(pid));
    const active_ids = new Set<string>();
    let visible_count = 0;

    for (const pid of audience_peers) {
        if (!raised_set.has(pid)) {
            continue;
        }
        const u = client.get_user_by_peer_id(pid);
        const userid = u?.id ?? pid;
        const badge_id = client.connection_id + '-stage-audience-' + userid;
        active_ids.add(badge_id);

        const badge = client.get_or_reconstitute(
            badge_id,
            client_stage_audience,
            { userid },
        );
        badge.classList.toggle('stage-audience-member-raised', raised_set.has(pid));

        const avatar = badge.getElementsByClassName('audienceavatar')[0] as HTMLImageElement | undefined;
        if (avatar) {
            avatar.src = u?.avatar
                ? u.avatar
                : 'img/' + client.get_app().get_settings().get_theme() + '/avatar.svg';
        }

        const name_span = badge.getElementsByClassName('audiencename')[0] as HTMLSpanElement | undefined;
        if (name_span) {
            name_span.textContent = u?.name || pid.slice(0, 8);
        }

        audience_bar.appendChild(badge);
        visible_count++;
    }

    for (const child of [...audience_bar.children]) {
        if (!active_ids.has(child.id)) {
            child.remove();
        }
    }

    audience_bar.style.display = visible_count > 0 ? 'flex' : 'none';
}

export function render_stage_room(
    client: RebuttalClientInternal,
    room: v1_shared_room,
): void {
    client.el.mid_view.classList.add('stage-layout');
    client.el.voice_view.style.display = '';
    client.el.announcement_view.style.display = 'none';
    client.el.stage_text_pane.style.display = '';

    const voiceroom = client.get_current_voice_room();
    const is_joined = Boolean(voiceroom && voiceroom.id === room.id);

    if (!is_joined) {
        const controls_bar = document.getElementById(client.connection_id + '-stage-controls-bar');
        const audience_bar = document.getElementById(client.connection_id + '-stage-audience-bar');
        if (controls_bar) controls_bar.style.display = 'none';
        if (audience_bar) audience_bar.style.display = 'none';
        render_voice_lobby(client, room);
    } else {
        const focused_set = new Set(room.focused);
        const raised_set = new Set(room.raised);

        render_peer_video_grid(client, room.focused);
        render_stage_controls(client, room, focused_set, raised_set);
        render_stage_audience(client, room, focused_set, raised_set);
    }


    render_text_room(client, room, false);
}
