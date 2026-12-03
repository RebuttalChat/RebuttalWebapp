/* eslint-disable @typescript-eslint/no-unsafe-call */
/* eslint-disable @typescript-eslint/no-unsafe-member-access */
import { RebuttalClientInternal, VideoPayload } from "./types";
import * as QRCode from 'qrcode';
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
                client.el.login_desc.innerHTML = client.el.signup_desc.innerHTML = client.getApp().getParser().parse(packet.message).innerHTML;
                // TODO Re implement themelist, context menus and protocol check
                /*
                if (!client.getApp().isRunningInElectron()) {
                    client.getApp().updateThemes(packet.themelist);
                }
                client.setContextMenus(packet.contextmenus);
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
            client.addError(
                client.getApp().getParser().parse(packet.message).innerHTML
            );
        }
            return;
        case "disconnect": {
            client.cleanupStream(packet.userid);
            client.setWatching(packet.userid, false);
        }
            return;
        case "login": {
            const { success, userid } = packet;
            if (success) {
                client.showApp();
                client.setUserUUID(userid);
                client.getApp().playSound('login');
            } else {
                client.showLogin();
                client.addError('Invalid email or password');
            }
        }
            return
        case "refreshNow": {
            window.location.href = '/';
        }
            return
        case "updateUsers": {
            client.setUserList(packet.userList);
        }
            return
        case "updateRooms": {
            client.setRoomList(packet.roomList);
        }
            return
        case "chatdev": {
            client.updateRemoteDeviceState(packet.userid, packet.video, packet.audio);
        }
            return
        case "joinRoom": {
            const { userid, roomid } = packet;
            if (client.isInVoiceRoom(roomid)) {
                // Someone joined our room
                client.getApp().playSound('voicejoin');
            }
            if (client.userIsMe(userid)) {
                if (client.pending_voice_room === roomid) {
                    client.pending_voice_room = null;
                    client.voluntary_voice_leave = false;
                    client.voice_evicted_reason = null;
                    client.setCurrentVoiceRoom(roomid);
                    client.setCurrentView(roomid);
                }
                client.populateRoom();
            }
            client.getApp().updateDeviceState();
        }
            return
        case "updateText": {
            const { roomid, segment, messages } = packet;
            client.updateRoomMessageSegment(roomid, segment, messages);
        }
            return
        case "leaveRoom": {
            const { userid, roomid } = packet;
            if (client.isInVoiceRoom(roomid) && !client.userIsMe(userid)) {
                // Someone left our room
                client.getApp().playSound('voiceleave');
            }
            if (client.userIsMe(userid)) {
                const was_in_voice = client.getCurrentVoiceRoom() !== null;
                client.setCurrentVoiceRoom(null);
                client.closeConnections();
                client.i_am_watching = [];
                client.watching_me = [];
                if (client.getApp().hasLiveStream()) {
                    client.getApp().closeLivestream();
                }
                if (was_in_voice && !client.voluntary_voice_leave) {
                    client.voice_evicted_reason = "Disconnected from voice: joined from another location";
                }
                client.voluntary_voice_leave = false;
                client.getApp().playSound('voiceleave');
                client.getApp().updateDeviceState();
                client.populateRoom();
            } else {
                client.cleanupStream(userid);
                client.setWatching(userid, false);
                void client.setWatchingMe(userid, false);
            }
        }
            return;
        case "video": {
            const { payload, touserid, fromuserid } = packet;
            const payload_typed = payload as VideoPayload;
            if (!client.userIsMe(touserid)) {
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
                    let pc = client.getPeerConnection(fromuserid);
                    if (pc == undefined) {
                        client.createPeerConnection(fromuserid);
                        pc = client.getPeerConnection(fromuserid);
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
                        await client.replacePeerMedia(fromuserid);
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
                    const pc = client.getPeerConnection(fromuserid);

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
                const pc = client.getPeerConnection(fromuserid);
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
                const pc = client.getPeerConnection(fromuserid);
                if (!pc) return;
                const role = payload_typed.renegotiate === "slides" ? "slides" : "main";
                void client.ensureImpoliteVideoTransceiver(fromuserid, role, true);
                return;
            }


        }
            return
        case "updatePerms": {
            client.setUserPermissions(packet.perms);
        }
            return
        case "updateGroups": {
            client.setServerGroups(Object.keys(packet.groups));
        }
            return
        case 'invite': {
            const url = client.getServerURL();
            const invite_url = 'https://' + url.hostname + (url.port ? ':' + url.port : '') + '/?invite=' + packet.invite_code
            client.el.invite_user_reply.textContent = invite_url;

            client.el.invite_user_reply.onclick = () => {
                navigator.clipboard.writeText(invite_url).then(() => { }, () => { });
            }
            QRCode.toCanvas(client.el.invite_qr_code, invite_url).catch((err) => { console.log("Unable to generate QR code " + err) });
        }
            return
        case 'sendMessage': {
            const { roomid, message } = packet;
            if (Notification.permission == 'granted') {
                if (client.userIsMe(message.userid)) {
                    return;
                }
                const user = client.getUserByUUID(message.userid);

                console.log(message);
                if (user) {
                    new Notification(user.name + " : " + message.text);
                }
            }
            if (client.getCurrentViewUUID() == roomid) {
                client.populateRoom();
            }
            client.getApp().playSound("newmessage");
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
            const user = client.getUserByUUID(userid);
            if (user) {
                user.talking = talking;
            }
            const sideuser = document.getElementById(client.connection_id + '-user-' + userid + '-selector');
            const videouser = document.getElementById(client.connection_id + '-video-container-' + userid);
            if (talking) {
                if (sideuser) { sideuser.classList.add('usertalking'); }
                if (videouser) { videouser.classList.add('videodivtalking'); }
                //if (client.getApp().isRunningInElectron()) { window.ipc.send('talkstart', userid); }
            } else {
                if (sideuser) { sideuser.classList.remove('usertalking'); }
                if (videouser) { videouser.classList.remove('videodivtalking'); }
                //if (client.getApp().isRunningInElectron()) { window.ipc.send('talkstop', userid); }
            }
        }
            return;

        case 'golive': {
            const { livestate, livelabel, userid, roomid } = packet;
            const user = client.getUserByUUID(userid);
            if (user) {
                user.livestate = livestate;
                user.livelabel = livelabel;
            }
            for (const r of client.getRoomList()) {
                const ru = r.userlist.find((u) => u.id === userid);
                if (ru) {
                    ru.livestate = livestate;
                    ru.livelabel = livelabel;
                }
            }
            if (!livestate) {
                client.live_streams.delete(userid);
                if (client.amIWatching(userid)) {
                    client.setWatching(userid, false);
                }
            }
            if (livestate && client.isInVoiceRoom(roomid)) {
                client.getApp().playSound("streamstarted");
            }
            client.populateRoom();
        }
            return;

        case 'letmesee': {
            const { touserid, fromuserid, message } = packet;
            if (client.userIsMe(touserid)) {
                void client.setWatchingMe(fromuserid, message).then(() => {
                    client.populateRoom();
                });
            } else {
                client.populateRoom();
            }
        }
            return;
        case 'welcome': {
            const { contextmenus } = packet;
            client.setContextMenus(contextmenus);
        }
            return;
        case 'presentcustomwindow': {
            const { window } = packet;
            client.showCustomWindow(window);
        }
            return
        case 'closecustomwindow': {
            const { windowid } = packet;
            client.closeCustomWindow(windowid);
        }
            return;

    }
}