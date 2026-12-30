import { RebuttalClientInternal, VideoPayload } from "./types";
import { checker } from 'rebuttal-protocol/checker';
import { any_stc_packet } from "rebuttal-protocol/iface/all.iface";
import { parse_video_content_by_mid, stamp_video_content_by_mid } from "./sdp_content";

function normalize_candidate(pc: RTCPeerConnection, cand: RTCIceCandidateInit): RTCIceCandidateInit {
    if (typeof cand.sdpMLineIndex === "number") {
        const transceiver = pc.getTransceivers()[cand.sdpMLineIndex];
        if (transceiver?.mid && cand.sdpMid !== transceiver.mid) {
            return { ...cand, sdpMid: transceiver.mid };
        }
    }
    return cand;
}

export function handle_message(client: RebuttalClientInternal,
    unknown_packet: unknown) {
    const valid = checker.any_stc_packet.test(unknown_packet);
    if (!valid) {
        console.log("Invalid Packet");
        console.log(unknown_packet);
        return;
    }
    const packet = unknown_packet as any_stc_packet;
    switch (packet.type) {
        case "connect":
            {
                client.el.login_disconnected.style.display = 'none';
                client.el.signup_disconnected.style.display = 'none';
                client.set_server_name(packet.name);
                client.set_server_image(packet.icon);
                client.set_server_motd(packet.message);
                client.el.login_desc.innerHTML = client.el.signup_desc.innerHTML = client.get_app().get_parser().parse(packet.message).innerHTML;
                if (client.username && client.username.length > 0 && client.password && client.password.length > 0 && client.autoconnect) {
                    client.pending_auth_action = 'login';
                    client.send.login(
                        client.username,
                        client.password,
                        "v1",
                        client.get_session_conn_uuid(),
                        client.get_device_descriptor(),
                    );
                    client.password = "";
                }
            }
            return;
        case "login_challenge": {
            if (packet.reason === "retry_new_conn_id") {
                const fresh_conn_uuid = client.rotate_session_conn_uuid();
                if (client.pending_auth_action === 'signup' && client.invite && client.username && client.password) {
                    const friendly_name = client.el.signup_friendly_name.value;
                    client.send.signup(
                        client.invite,
                        friendly_name,
                        client.username,
                        client.password,
                        fresh_conn_uuid,
                        client.get_device_descriptor(),
                    );
                } else if (client.username && client.password) {
                    client.send.login(
                        client.username,
                        client.password,
                        'v1',
                        fresh_conn_uuid,
                        client.get_device_descriptor(),
                    );
                }
            } else if (packet.reason === "two_factor_required") {
                client.show_login_two_factor();
            }
        }
            return;
        case "disconnect": {
            const user = client.get_user_by_uuid(packet.user_id);
            if (user?.peers) {
                for (const peer_id of user.peers) {
                    client.cleanup_stream(peer_id);
                    client.set_watching(peer_id, false);
                }
            }
        }
            return;
        case "login": {
            const { success, user_id, peer_id } = packet;
            if (success) {
                client.pending_auth_action = null;
                client.show_app();
                client.set_user_uuid(user_id);
                client.set_peer_id(peer_id);
                client.get_app().play_sound('login');
                client.clear_errors();
                if (client.get_app().is_running_in_electron()) {
                    void window.ipc?.invoke("profiles:upsert", {
                        profile_id: client.connection_id,
                        hostname: client.hostname.href,
                        conn_uuid: client.get_session_conn_uuid(),
                        username: client.username ?? "",
                        password: client.remember_password ? client.password : undefined,
                        remember_password: client.remember_password,
                        autoconnect: client.autoconnect,
                        server_name: client.get_server_name(),
                        server_image: client.get_server_image(),
                    });
                }
            }
        }
            return;
        case "refresh_now": {
            if (client.get_app().is_running_in_electron()) {
                client.autoconnect = false;
                if (client.password) {
                    client.el.login_password.value = client.password;
                }
                client.show_login();
                return;
            }
            window.location.href = '/';
        }
            return;
        case "update_users": {
            client.set_user_list(packet.user_list);
        }
            return;
        case "update_rooms": {
            client.set_room_list(packet.room_list);
        }
            return;
        case "peer_device_state": {
            const { peer_id, webcam, audio, livestream, talking } = packet;
            const peer = client.peers.get(peer_id);
            const prev = peer?.device_state;
            const was_live = (prev?.livestream ?? null) !== null;
            const is_live = livestream !== null;

            const owner = client.get_user_by_peer_id(peer_id);
            if (owner) {
                const sideuser = document.getElementById(client.connection_id + '-user-' + owner.id + '-selector');
                if (sideuser) {
                    sideuser.classList.toggle('usertalking', talking);
                }
            }
            const videouser = document.getElementById(client.connection_id + '-video-container-' + peer_id);
            if (videouser) {
                videouser.classList.toggle('videodivtalking', talking);
            }

            if (!is_live && was_live) {
                if (peer) {
                    peer.live_stream = undefined;
                }
                if (client.am_i_watching(peer_id)) {
                    client.set_watching(peer_id, false);
                }
            } else if (is_live && !was_live && !client.peer_is_me(peer_id)) {
                client.get_app().play_sound("streamjoin");
            }

            client.update_remote_device_state(peer_id, { webcam, audio, livestream, talking });
        }
            return;
        case "voice_session_started": {
            const { room_id, routing } = packet;
            client.voice_routing = routing;
            client.set_current_voice_room(room_id);
            for (const other of client.get_app().get_all_clients()) {
                if (other !== client && other.get_current_voice_room() !== null) {
                    other.hang_up();
                }
            }
            client.set_current_view(room_id);
            if (routing === 'sfu') {
                void client.sync_sfu_upstream_media();
            } else {
                const vr = client.get_room(room_id);
                if (vr) {
                    for (const other_peer_id of vr.peers) {
                        if (!client.peer_is_me(other_peer_id)) {
                            client.create_peer_connection(other_peer_id);
                        }
                    }
                }
            }
            client.populate_room();
            client.get_app().update_device_state();
        }
            return;
        case "voice_session_ended": {
            client.set_current_voice_room(null);
            client.close_connections();
            client.get_app().play_sound('voiceleave');
            client.get_app().update_device_state();
            client.populate_room();
        }

            return;
        case "join_room": {
            const { peer_id, room_id } = packet;
            if (client.is_in_voice_room(room_id) && !client.peer_is_me(peer_id)) {
                client.get_app().play_sound('voicejoin');
                client.create_peer_connection(peer_id);
            }
            client.populate_room();
            client.get_app().update_device_state();
        }

            return;
        case "update_text": {
            const { room_id, segment, messages } = packet;
            client.update_room_message_segment(room_id, segment, messages);
        }
            return;
        case "leave_room": {
            const { peer_id, room_id } = packet;
            if (client.is_in_voice_room(room_id) && !client.peer_is_me(peer_id)) {
                client.get_app().play_sound('voiceleave');
                client.cleanup_stream(peer_id);
                client.set_watching(peer_id, false);
                void client.set_watching_me(peer_id, false);
            }
        }
            return;
        case "peer_video": {
            const { payload, to, from } = packet;
            if (!client.peer_is_me(to) || payload == null) {
                return;
            }

            if (client.voice_routing === 'sfu' && from === to) {
                void client.handle_sfu_upstream_packet(payload);
                return;
            }

            if (payload === "stream_on" || payload === "stream_off") {
                const watching = payload === "stream_on";
                void client.set_watching_me(from, watching).then(() => {
                    client.populate_room();
                });
                return;
            }
            if (typeof payload !== "object") {
                return;
            }
            const payload_typed = payload as Exclude<VideoPayload, string>;

            const flush_candidates = async (pc: RTCPeerConnection) => {
                const peer = client.peers.get(from);
                if (peer && peer.pending_candidates.length > 0) {
                    const queued = peer.pending_candidates;
                    peer.pending_candidates = [];
                    for (const cand of queued) {
                        await pc.addIceCandidate(normalize_candidate(pc, cand))
                            .catch((e) => console.log("Queued ICE error:", e));
                    }
                }
            };

            if ('type' in payload_typed && typeof payload_typed.type === 'string') {
                if (payload_typed.type === "offer") {
                    let pc = client.get_peer_connection(from);
                    if (pc == undefined) {
                        client.create_peer_connection(from);
                        pc = client.get_peer_connection(from);
                        if (pc == undefined) {
                            return;
                        }
                    }
                    const remote_roles = parse_video_content_by_mid(payload_typed.sdp ?? "");
                    client.get_or_create_peer(from).remote_video_roles = remote_roles;
                    const handle_offer = async () => {
                        if (!pc) return;
                        if (pc.signalingState !== "stable") {
                            if (to < from) {
                                await pc.setLocalDescription({ type: "rollback" });
                            } else {
                                return;
                            }
                        }
                        await pc.setRemoteDescription(payload_typed);
                        if (client.voice_routing !== 'sfu') {
                            await client.replace_peer_media(from, true);
                        }
                        await flush_candidates(pc);
                        const answer = await pc.createAnswer();
                        await pc.setLocalDescription(answer);
                        if (pc.localDescription?.sdp) {
                            const tagged_answer = stamp_video_content_by_mid(
                                pc.localDescription.sdp,
                                remote_roles
                            );
                            client.send.peer_video({ type: "answer", sdp: tagged_answer }, from);
                        }
                    };
                    handle_offer().catch((e) => console.log("Unable to answer offer: " + e));
                    return;
                } else if (payload_typed.type === "answer") {
                    const pc = client.get_peer_connection(from);

                    if (pc == undefined) {
                        console.log("Video answer but no PeerConnection");
                        return;
                    }
                    if (pc.signalingState === "stable") {
                        return;
                    }
                    const remote_roles = parse_video_content_by_mid(payload_typed.sdp ?? "");
                    client.get_or_create_peer(from).remote_video_roles = remote_roles;

                    pc.setRemoteDescription(new RTCSessionDescription(payload_typed))
                        .then(() => flush_candidates(pc))
                        .catch(err => {
                            console.log(err);
                        });
                    return;
                }
            } else if ('candidate' in payload_typed) {
                const pc = client.get_peer_connection(from);
                if (pc == undefined || pc.remoteDescription == null) {
                    client.get_or_create_peer(from).pending_candidates.push(payload_typed);
                    return;
                }
                pc.addIceCandidate(normalize_candidate(pc, payload_typed))
                    .catch((e) => console.log("ICE candidate error:", e));
                return;
            } else if ('renegotiate' in payload_typed && typeof payload_typed.renegotiate === 'string') {
                if (!client.peer_id || client.peer_id < from) {
                    return;
                }
                const pc = client.get_peer_connection(from);
                if (!pc) return;
                const role = payload_typed.renegotiate === "slides" ? "slides" : "main";
                void client.ensure_impolite_video_transceiver(from, role, true);
                return;
            }
        }
            return;
        case "update_perms": {
            client.set_user_permissions(packet.perms);
        }
            return;
        case "update_groups": {
            client.set_server_groups(packet.groups);
        }
            return;
        case 'invite': {
            client.on_invite_code(packet.invite_code);
        }
            return;
        case 'send_message': {
            const { message } = packet;
            const room_id = message.ref.room_id;
            if (Notification.permission == 'granted' && !client.user_is_me(message.user_id)) {
                const user = client.get_user_by_uuid(message.user_id);
                if (user) {
                    new Notification(user.name + " : " + message.text);
                }
            }
            if (client.get_current_view_uuid() == room_id) {
                client.populate_room();
            }
            client.get_app().play_sound("newmessage");
        }
            return;
        case 'server_mute': {
            const { user_id, message } = packet;
            const sideuser = document.getElementById(client.connection_id + '-user-' + user_id + '-selector');
            const videouser = document.getElementById(client.connection_id + '-video-container-' + user_id);
            if (sideuser != null) {
                if (message) {
                    sideuser.classList.add('usermuted');
                    if (videouser) { videouser.classList.add('videodivmuted'); }
                } else {
                    sideuser.classList.remove('usermuted');
                    if (videouser) { videouser.classList.remove('videodivmuted'); }
                }
            }
        }
            return;
        case 'welcome': {
            const { context_menus } = packet;
            client.set_context_menus(context_menus);
        }
            return;
        case 'present_custom_window': {
            const { window } = packet;
            client.show_custom_window(window);
        }
            return;
        case 'close_custom_window': {
            const { window_id } = packet;
            client.close_custom_window(window_id);
        }
            return;
        case 'two_factor_setup_challenge': {
            client.on_two_factor_setup_challenge(packet.secret, packet.otpauth_uri);
        }
            return;
        case 'two_factor_status': {
            client.set_two_factor_enabled(packet.enabled);
        }
            return;
        case 'update_devices': {
            client.set_devices(packet.devices);
        }
            return;
        case 'update_uploads': {
            client.set_uploads(packet.uploads);
        }
            return;
        case 'update_server': {
            client.set_server_name(packet.name);
            client.set_server_image(packet.img);
            client.set_server_motd(packet.message);
        }
            return;
        case 'server_config': {
            client.set_server_config(packet.config);
        }
            return;
        case 'message_react': {
            client.on_message_react(packet.ref, packet.value);
        }
            return;
        case 'update_seen': {
            client.on_update_seen(packet.user_id, packet.ref);
        }
            return;
        case 'message_receipt': {
            client.on_message_receipt(packet.req_id, packet.ref);
        }
            return;
        case 'private_room_receipt': {
            client.on_private_room_receipt(packet.req_id, packet.room_id);
        }
            return;
        case 'private_room_overview': {
            client.on_private_room_overview(packet.rooms);
        }
            return;
        case 'warning': {
            console.warn("Server warning:", packet.reason, packet.req_id ?? "");
        }
            return;
    }
}
