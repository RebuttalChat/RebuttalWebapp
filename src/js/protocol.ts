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
                // Hide 'No connection' icon
                client.el.login_disconnected.style.display = 'none';
                client.el.signup_disconnected.style.display = 'none';
                // Show server details
                client.el.login_image.src = client.el.signup_image.src = packet.icon;
                client.el.login_desc.innerHTML = client.el.signup_desc.innerHTML = client.get_app().get_parser().parse(packet.message).innerHTML;
                // TODO Re implement themelist, context menus and protocol check
                /*
                if (!client.get_app().is_running_in_electron()) {
                    client.get_app().update_themes(packet.themelist);
                }
                client.set_context_menus(packet.contextmenus);
                */
                /*if (!("v1" in packet.protocols)) {
                    client.el.login_reply.innerHTML = "Unable to connect : No protocol v1";
                }*/
                if (client.username && client.username.length > 0 && client.password && client.password.length > 0 && client.autoconnect) {
                    // If the details are no longer correct, don't go into an infinite login loop
                    client.send.login(client.username, client.password, "v1");
                    client.password = "";
                }
            }
            return;
        case "error": {
            client.add_error(
                client.get_app().get_parser().parse(packet.message).innerHTML
            );
        }
            return;
        case "disconnect": {
            client.cleanup_stream(packet.userid);
            client.set_watching(packet.userid, false);
        }
            return;
        case "login": {
            const { success, userid } = packet;
            if (success) {
                client.show_app();
                client.set_user_uuid(userid);
                client.get_app().play_sound('login');
            } else {
                client.show_login();
                client.add_error('Invalid email or password');
            }
        }
            return
        case "refreshNow": {
            window.location.href = '/';
        }
            return
        case "updateUsers": {
            client.set_user_list(packet.userList);
        }
            return
        case "updateRooms": {
            client.set_room_list(packet.roomList);
        }
            return
        case "chatdev": {
            client.update_remote_device_state(packet.userid, packet.video, packet.audio);
        }
            return
        case "joinRoom": {
            const { userid, roomid } = packet;
            if (client.is_in_voice_room(roomid)) {
                // Someone joined our room
                client.get_app().play_sound('voicejoin');
            }
            if (client.user_is_me(userid)) {
                if (client.pending_voice_room === roomid) {
                    client.pending_voice_room = null;
                    client.voluntary_voice_leave = false;
                    client.voice_evicted_reason = null;
                    client.set_current_voice_room(roomid);
                    client.set_current_view(roomid);
                }
                client.populate_room();
            }
            client.get_app().update_device_state();
        }
            return
        case "updateText": {
            const { roomid, segment, messages } = packet;
            client.update_room_message_segment(roomid, segment, messages);
        }
            return
        case "leaveRoom": {
            const { userid, roomid } = packet;
            if (client.is_in_voice_room(roomid) && !client.user_is_me(userid)) {
                // Someone left our room
                client.get_app().play_sound('voiceleave');
            }
            if (client.user_is_me(userid)) {
                const was_in_voice = client.get_current_voice_room() !== null;
                client.set_current_voice_room(null);
                client.close_connections();
                client.i_am_watching = [];
                client.watching_me = [];
                if (client.get_app().has_live_stream()) {
                    client.get_app().close_livestream();
                }
                if (was_in_voice && !client.voluntary_voice_leave) {
                    client.voice_evicted_reason = "Disconnected from voice: joined from another location";
                }
                client.voluntary_voice_leave = false;
                client.get_app().play_sound('voiceleave');
                client.get_app().update_device_state();
                client.populate_room();
            } else {
                client.cleanup_stream(userid);
                client.set_watching(userid, false);
                void client.set_watching_me(userid, false);
            }
        }
            return;
        case "video": {
            const { payload, touserid, fromuserid } = packet;
            const payload_typed = payload as VideoPayload;
            if (!client.user_is_me(touserid)) {
                return;
            }
            const flush_candidates = async (pc: RTCPeerConnection) => {
                const queued = client.pending_candidates.get(fromuserid);
                if (queued) {
                    client.pending_candidates.delete(fromuserid);
                    for (const cand of queued) {
                        await pc.addIceCandidate(normalize_candidate(pc, cand))
                            .catch((e) => console.log("Queued ICE error:", e));
                    }
                }
            };

            if ('type' in payload_typed && typeof payload_typed.type == 'string') {
                if (payload_typed.type == "offer") {
                    let pc = client.get_peer_connection(fromuserid);
                    if (pc == undefined) {
                        client.create_peer_connection(fromuserid);
                        pc = client.get_peer_connection(fromuserid);
                        if (pc == undefined) {
                            return;
                        }
                    }
                    const remote_roles = parse_video_content_by_mid(payload_typed.sdp ?? "");
                    client.remote_video_roles.set(fromuserid, remote_roles);
                    const handle_offer = async () => {
                        if (!pc) return;
                        if (pc.signalingState !== "stable") {
                            if (touserid < fromuserid) {
                                await pc.setLocalDescription({ type: "rollback" });
                            } else {
                                return;
                            }
                        }
                        await pc.setRemoteDescription(payload_typed);
                        await client.replace_peer_media(fromuserid);
                        await flush_candidates(pc);
                        const answer = await pc.createAnswer();
                        await pc.setLocalDescription(answer);
                        if (pc.localDescription?.sdp) {
                            const tagged_answer = stamp_video_content_by_mid(
                                pc.localDescription.sdp,
                                remote_roles
                            );
                            client.send.video({ type: "answer", sdp: tagged_answer }, fromuserid);
                        }
                    };
                    handle_offer().catch((e) => console.log("Unable to answer offer: " + e));
                    return;
                } else if (payload_typed.type == "answer") {
                    const pc = client.get_peer_connection(fromuserid);

                    if (pc == undefined) {
                        console.log("Video answer but no PeerConnection");
                        return;
                    }
                    console.log("Got answer");

                    if (pc.signalingState == "stable") {
                        console.log("Ignoring answer while stable");
                        return;
                    }
                    const remote_roles = parse_video_content_by_mid(payload_typed.sdp ?? "");
                    client.remote_video_roles.set(fromuserid, remote_roles);

                    pc.setRemoteDescription(new RTCSessionDescription(payload_typed))
                        .then(() => flush_candidates(pc))
                        .then(() => {
                            console.log("SRD from answer complete");
                        })
                        .catch(err => {
                            console.log(err);
                        });
                    return;
                }
            } else if ('candidate' in payload_typed) {
                const pc = client.get_peer_connection(fromuserid);
                if (pc == undefined || pc.remoteDescription == null) {
                    const queue = client.pending_candidates.get(fromuserid) ?? [];
                    queue.push(payload_typed);
                    client.pending_candidates.set(fromuserid, queue);
                    return;
                }
                pc.addIceCandidate(normalize_candidate(pc, payload_typed))
                    .catch((e) => console.log("ICE candidate error:", e));
                return;
            } else if ('renegotiate' in payload_typed && typeof payload_typed.renegotiate === 'string') {
                if (!client.user_uuid || client.user_uuid < fromuserid) {
                    return;
                }
                const pc = client.get_peer_connection(fromuserid);
                if (!pc) return;
                const role = payload_typed.renegotiate === "slides" ? "slides" : "main";
                void client.ensure_impolite_video_transceiver(fromuserid, role, true);
                return;
            }


        }
            return
        case "updatePerms": {
            client.set_user_permissions(packet.perms);
        }
            return
        case "updateGroups": {
            client.set_server_groups(packet.groups);
        }
            return
        case 'invite': {
            client.on_invite_code(packet.invite_code);
        }
            return
        case 'sendMessage': {
            const { roomid, message } = packet;
            if (Notification.permission == 'granted') {
                if (client.user_is_me(message.userid)) {
                    return;
                }
                const user = client.get_user_by_uuid(message.userid);

                console.log(message);
                if (user) {
                    new Notification(user.name + " : " + message.text);
                }
            }
            if (client.get_current_view_uuid() == roomid) {
                client.populate_room();
            }
            client.get_app().play_sound("newmessage");
        }
            return
        case 'servermute': {
            const { userid, message } = packet;
            const sideuser = document.getElementById('user-' + userid)
            const videouser = document.getElementById('videodiv-' + userid);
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
            return
        case 'talking': {
            const { userid, talking } = packet;
            const user = client.get_user_by_uuid(userid);
            if (user) {
                user.talking = talking;
            }
            const sideuser = document.getElementById(client.connection_id + '-user-' + userid + '-selector');
            const videouser = document.getElementById(client.connection_id + '-video-container-' + userid);
            if (talking) {
                if (sideuser) { sideuser.classList.add('usertalking'); }
                if (videouser) { videouser.classList.add('videodivtalking'); }
                //if (client.get_app().is_running_in_electron()) { window.ipc.send('talkstart', userid); }
            } else {
                if (sideuser) { sideuser.classList.remove('usertalking'); }
                if (videouser) { videouser.classList.remove('videodivtalking'); }
                //if (client.get_app().is_running_in_electron()) { window.ipc.send('talkstop', userid); }
            }
        }
            return;

        case 'golive': {
            const { livestate, livelabel, userid, roomid } = packet;
            const user = client.get_user_by_uuid(userid);
            if (user) {
                user.livestate = livestate;
                user.livelabel = livelabel;
            }
            for (const r of client.get_room_list()) {
                const ru = r.userlist.find((u) => u.id === userid);
                if (ru) {
                    ru.livestate = livestate;
                    ru.livelabel = livelabel;
                }
            }
            if (!livestate) {
                client.live_streams.delete(userid);
                if (client.am_i_watching(userid)) {
                    client.set_watching(userid, false);
                }
            }
            if (livestate && client.is_in_voice_room(roomid)) {
                client.get_app().play_sound("streamstarted");
            }
            client.populate_room();
        }
            return;

        case 'letmesee': {
            const { touserid, fromuserid, message } = packet;
            if (client.user_is_me(touserid)) {
                void client.set_watching_me(fromuserid, message).then(() => {
                    client.populate_room();
                });
            } else {
                client.populate_room();
            }
        }
            return;
        case 'welcome': {
            const { contextmenus } = packet;
            client.set_context_menus(contextmenus);
        }
            return;
        case 'presentcustomwindow': {
            const { window } = packet;
            client.show_custom_window(window);
        }
            return
        case 'closecustomwindow': {
            const { windowid } = packet;
            client.close_custom_window(windowid);
        }
            return;

    }
}