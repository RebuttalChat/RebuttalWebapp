import type { PeerUUID } from 'rebuttal-protocol/iface/v1/shared.iface';
import { TypedEmitter } from '../core/emitter';
import type {
    ActiveVoiceSession,
    LocalDeviceState,
    MediaContentRole,
    PeerVoiceSnapshot,
    RemoteDeviceState,
    VideoPayload,
    VoiceAction,
    VoiceEngine,
    VoiceEngineDeps,
    VoiceEventMap,
} from './types';

interface VoiceSession {
    profile_id: ActiveVoiceSession['profile_id'];
    room_id: ActiveVoiceSession['room_id'];
    self_peer_id: PeerUUID;
    routing: ActiveVoiceSession['routing'];
    is_stage: boolean;
    focused_peers: Set<PeerUUID>;
    room_peers: Set<PeerUUID>;
}

interface InternalPeerState {
    peer_id: PeerUUID;
    pc?: RTCPeerConnection;
    pending_candidates: RTCIceCandidateInit[];
    remote_video_roles: Map<string, MediaContentRole>;
    local_video_transceivers: { main?: RTCRtpTransceiver; slides?: RTCRtpTransceiver };
    local_audio_sender?: RTCRtpSender;
    device_state: RemoteDeviceState;
    webcam_stream: MediaStream | null;
    live_stream: MediaStream | null;
    i_am_watching: boolean;
    watching_me: boolean;
    ice_state: RTCIceConnectionState | 'closed';
    conn_state: RTCPeerConnectionState | 'closed';
}

const DEFAULT_ICE_SERVERS: RTCIceServer[] = [
    {
        urls: [
            "stun:stun1.l.google.com:19302",
            "stun:stun4.l.google.com:19302",
        ],
    },
];

export function parse_video_content_by_mid(sdp: string): Map<string, MediaContentRole> {
    const map = new Map<string, MediaContentRole>();
    const sections = sdp.split(/\r?\nm=/);
    for (let i = 1; i < sections.length; i++) {
        const sec = sections[i];
        if (!sec.startsWith("video ")) continue;

        const mid_match = sec.match(/\r?\na=mid:([^\r\n]+)/);
        if (!mid_match) continue;
        const mid = mid_match[1].trim();

        const content_match = sec.match(/\r?\na=content:([^\r\n]+)/);
        const raw = content_match ? content_match[1].trim().toLowerCase() : "main";
        const role: MediaContentRole = raw === "slides" ? "slides" : "main";
        map.set(mid, role);
    }
    return map;
}

export function stamp_video_content_by_mid(sdp: string, roles_by_mid: Map<string, MediaContentRole>): string {
    const parts = sdp.split(/\r?\nm=/);
    for (let i = 1; i < parts.length; i++) {
        if (!parts[i].startsWith("video ")) continue;

        const mid_match = parts[i].match(/\r?\na=mid:([^\r\n]+)/);
        if (!mid_match) continue;
        const mid = mid_match[1].trim();
        const role = roles_by_mid.get(mid) ?? "main";

        parts[i] = parts[i].replace(/\r?\na=content:[^\r\n]+/g, "");
        parts[i] = parts[i].replace(/(\r?\na=mid:[^\r\n]+)/, `$1\r\na=content:${role}`);
    }
    return parts.join("\r\nm=");
}


function normalize_candidate(
    pc: RTCPeerConnection,
    cand: RTCIceCandidateInit,
): RTCIceCandidateInit {
    if (cand.sdpMLineIndex != null) {
        const transceiver = pc.getTransceivers()[cand.sdpMLineIndex];
        if (transceiver?.mid && cand.sdpMid !== transceiver.mid) {
            return { ...cand, sdpMid: transceiver.mid };
        }
    }

    return cand;
}

export function create_voice_engine(deps: VoiceEngineDeps): VoiceEngine {
    const emitter = new TypedEmitter<VoiceEventMap>();
    const ice_servers = deps.ice_servers ?? DEFAULT_ICE_SERVERS;

    let session: VoiceSession | null = null;
    const peers = new Map<PeerUUID, InternalPeerState>();

    let sfu_upstream_pc: RTCPeerConnection | null = null;
    let sfu_upstream_transceivers: {
        audio?: RTCRtpTransceiver;
        main?: RTCRtpTransceiver;
        slides?: RTCRtpTransceiver;
    } = {};
    let sfu_pending_candidates: RTCIceCandidateInit[] = [];
    let sfu_sync_queue: Promise<void> = Promise.resolve();

    let allow_mic = false;
    let allow_webcam = false;
    let allow_livestream_video = false;
    let allow_livestream_audio = false;
    let available_mic = true;
    let available_webcam = true;
    let webcam_stream: MediaStream | null = null;
    let blurred_webcam_stream: MediaStream | null = null;
    let filtered_stream: MediaStream | null = null;
    let live_stream: MediaStream | null = null;

    const stop_blurred_webcam = (): void => {
        if (blurred_webcam_stream) {
            for (const t of blurred_webcam_stream.getTracks()) {
                t.stop();
            }
            blurred_webcam_stream = null;
        }
    };

    const sync_blurred_webcam = (): void => {
        const settings = deps.get_device_settings();
        const has_filter = typeof deps.hardware.create_filtered_stream === 'function';
        const want_blur = Boolean(settings.blur_user) && has_webcam() && has_filter;

        if (!want_blur) {
            stop_blurred_webcam();
            return;
        }
        if (!blurred_webcam_stream && webcam_stream && has_filter) {
            blurred_webcam_stream = deps.hardware.create_filtered_stream!(webcam_stream);
        }
    };


    const make_stream = (tracks?: MediaStreamTrack[]): MediaStream => {
        if (deps.hardware.create_media_stream) {
            return deps.hardware.create_media_stream(tracks);
        }
        return tracks ? new MediaStream(tracks) : new MediaStream();
    };

    const has_mic = (): boolean =>
        Boolean(allow_mic && webcam_stream && webcam_stream.getAudioTracks().length > 0);

    const has_webcam = (): boolean =>
        Boolean(allow_webcam && webcam_stream && webcam_stream.getVideoTracks().length > 0);

    const has_live_stream = (): boolean =>
        Boolean(allow_livestream_video && live_stream && live_stream.getVideoTracks().length > 0);

    const get_local_devices_snapshot = (): LocalDeviceState => ({
        mic: has_mic(),
        webcam: has_webcam(),
        livestream: has_live_stream(),
        livestream_audio: Boolean(allow_livestream_audio && live_stream),
        available_mic,
        available_webcam,
        webcam_stream,
        blurred_webcam_stream,
        filtered_stream,
        live_stream,
    });

    const emit_local_devices = (): void => {
        if (webcam_stream) {
            for (const audio of webcam_stream.getAudioTracks()) {
                audio.enabled = allow_mic;
            }
            for (const video of webcam_stream.getVideoTracks()) {
                video.enabled = allow_webcam;
            }
        }
        if (live_stream) {
            for (const audio of live_stream.getAudioTracks()) {
                audio.enabled = allow_livestream_audio;
            }
            for (const video of live_stream.getVideoTracks()) {
                video.enabled = allow_livestream_video;
            }
        }

        const snapshot = get_local_devices_snapshot();
        emitter.emit('voice:local_devices_changed', snapshot);

        if (session) {
            const can_speak = !session.is_stage || session.focused_peers.has(session.self_peer_id);
            const live_label =
                can_speak && snapshot.livestream
                    ? (live_stream?.getVideoTracks()[0]?.label || 'Screen Share')
                    : null;
            deps.signal_sink.send_device_state(session.profile_id, {
                audio: can_speak && snapshot.mic,
                webcam: can_speak && snapshot.webcam,
                livestream: live_label,
            });
        }
    };

    const emit_session = (): void => {
        emitter.emit('voice:session_changed', {
            session: session
                ? {
                    profile_id: session.profile_id,
                    room_id: session.room_id,
                    self_peer_id: session.self_peer_id,
                    routing: session.routing,
                    is_stage: session.is_stage,
                    focused_peers: new Set(session.focused_peers),
                    room_peers: new Set(session.room_peers),
                }
                : null,
        });
    };

    const get_active_publish_tracks = (): {
        audio: MediaStreamTrack | null;
        main: MediaStreamTrack | null;
        slides: MediaStreamTrack | null;
    } => {
        if (!session) {
            return { audio: null, main: null, slides: null };
        }
        if (session.is_stage && !session.focused_peers.has(session.self_peer_id)) {
            return { audio: null, main: null, slides: null };
        }

        const settings = deps.get_device_settings();
        let audio: MediaStreamTrack | null = null;
        if (has_mic() && settings.detect_talking && filtered_stream && filtered_stream.getAudioTracks().length > 0) {
            audio = filtered_stream.getAudioTracks()[0] ?? null;
        } else if (has_mic() && webcam_stream) {
            audio = webcam_stream.getAudioTracks()[0] ?? null;
        }

        const active_cam_stream =
            deps.get_device_settings().blur_user && blurred_webcam_stream
                ? blurred_webcam_stream
                : webcam_stream;
        const main = has_webcam() ? (active_cam_stream?.getVideoTracks()[0] ?? null) : null;
        const slides = has_live_stream() ? (live_stream?.getVideoTracks()[0] ?? null) : null;
        return { audio, main, slides };
    };


    const get_or_create_peer = (peer_id: PeerUUID): InternalPeerState => {
        let state = peers.get(peer_id);
        if (!state) {
            state = {
                peer_id,
                pending_candidates: [],
                remote_video_roles: new Map(),
                local_video_transceivers: {},
                device_state: { webcam: false, audio: false, livestream: null, talking: false },
                webcam_stream: null,
                live_stream: null,
                i_am_watching: false,
                watching_me: false,
                ice_state: 'closed',
                conn_state: 'closed',
            };
            peers.set(peer_id, state);
        }
        return state;
    };

    const close_peer = (peer_id: PeerUUID): void => {
        const state = peers.get(peer_id);
        if (!state) {
            return;
        }
        if (state.pc) {
            state.pc.ontrack = null;
            state.pc.onicecandidate = null;
            state.pc.oniceconnectionstatechange = null;
            state.pc.onconnectionstatechange = null;
            state.pc.close();
            state.pc = undefined;
        }
        if (session) {
            if (state.webcam_stream) {
                emitter.emit('voice:peer_stream_changed', {
                    profile_id: session.profile_id,
                    peer_id,
                    role: 'main',
                    stream: null,
                });
            }
            if (state.live_stream) {
                emitter.emit('voice:peer_stream_changed', {
                    profile_id: session.profile_id,
                    peer_id,
                    role: 'slides',
                    stream: null,
                });
            }
            emitter.emit('voice:peer_connection_changed', {
                profile_id: session.profile_id,
                peer_id,
                ice_state: 'closed',
                conn_state: 'closed',
            });
        }
        peers.delete(peer_id);
    };

    const close_sfu_upstream = (): void => {
        if (sfu_upstream_pc) {
            sfu_upstream_pc.onicecandidate = null;
            sfu_upstream_pc.oniceconnectionstatechange = null;
            sfu_upstream_pc.onconnectionstatechange = null;
            sfu_upstream_pc.close();
            sfu_upstream_pc = null;
        }
        sfu_upstream_transceivers = {};
        sfu_pending_candidates = [];
    };

    const teardown_session = (): void => {
        const prev = session;
        for (const peer_id of [...peers.keys()]) {
            close_peer(peer_id);
        }
        close_sfu_upstream();
        session = null;
        if (prev) {
            emit_session();
        }
    };
    const ensure_sfu_upstream_pc = (): RTCPeerConnection | null => {
        if (!session) {
            return null;
        }
        if (sfu_upstream_pc) {
            return sfu_upstream_pc;
        }
        const active_profile_id = session.profile_id;
        const self_peer_id = session.self_peer_id;
        const pc = deps.hardware.create_peer_connection({
            bundlePolicy: 'max-bundle',
            iceServers: ice_servers,
        });
        pc.onicecandidate = (event) => {
            if (event.candidate && event.candidate.candidate && session?.profile_id === active_profile_id) {
                deps.signal_sink.send_peer_video(active_profile_id, self_peer_id, event.candidate.toJSON());
            }
        };
        sfu_upstream_transceivers = {};
        sfu_upstream_pc = pc;
        return pc;
    };

    const run_sfu_upstream_sync = async (): Promise<void> => {
        if (!session || session.routing !== 'sfu') {
            return;
        }
        const pc = ensure_sfu_upstream_pc();
        if (!pc) {
            return;
        }

        const tracks = get_active_publish_tracks();
        const slots = sfu_upstream_transceivers;
        let needs_offer = false;

        if (tracks.audio) {
            if (!slots.audio || slots.audio.direction === 'stopped') {
                slots.audio = pc.addTransceiver(tracks.audio, { direction: 'sendonly' });
                needs_offer = true;
            } else {
                await slots.audio.sender.replaceTrack(tracks.audio).catch(() => { });
            }
        } else if (slots.audio && slots.audio.direction !== 'stopped') {
            await slots.audio.sender.replaceTrack(null).catch(() => { });
        }

        if (tracks.main) {
            if (!slots.main || slots.main.direction === 'stopped') {
                slots.main = pc.addTransceiver(tracks.main, { direction: 'sendonly' });
                needs_offer = true;
            } else {
                await slots.main.sender.replaceTrack(tracks.main).catch(() => { });
            }
        } else if (slots.main && slots.main.direction !== 'stopped') {
            await slots.main.sender.replaceTrack(null).catch(() => { });
        }

        if (tracks.slides) {
            if (!slots.slides || slots.slides.direction === 'stopped') {
                slots.slides = pc.addTransceiver(tracks.slides, { direction: 'sendonly' });
                needs_offer = true;
            } else {
                await slots.slides.sender.replaceTrack(tracks.slides).catch(() => { });
            }
        } else if (slots.slides && slots.slides.direction !== 'stopped') {
            await slots.slides.sender.replaceTrack(null).catch(() => { });
        }

        if (!needs_offer || pc.signalingState !== 'stable') {
            return;
        }

        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        if (!pc.localDescription?.sdp || !session) {
            return;
        }

        const roles = new Map<string, MediaContentRole>();
        if (slots.main?.mid) {
            roles.set(slots.main.mid, 'main');
        }
        if (slots.slides?.mid) {
            roles.set(slots.slides.mid, 'slides');
        }
        const tagged_sdp = stamp_video_content_by_mid(pc.localDescription.sdp, roles);
        deps.signal_sink.send_peer_video(session.profile_id, session.self_peer_id, {
            type: 'offer',
            sdp: tagged_sdp,
        });
    };

    const sync_sfu_upstream = (): Promise<void> => {
        sfu_sync_queue = sfu_sync_queue.catch(() => { }).then(() => run_sfu_upstream_sync());
        return sfu_sync_queue;
    };
    const ensure_peer_pc = (peer_id: PeerUUID): RTCPeerConnection | null => {
        if (!session) {
            return null;
        }
        const peer = get_or_create_peer(peer_id);
        if (peer.pc) {
            return peer.pc;
        }
        const active_profile_id = session.profile_id;
        const pc = deps.hardware.create_peer_connection({
            bundlePolicy: 'max-bundle',
            iceServers: ice_servers,
        });
        pc.onicecandidate = (event) => {
            if (event.candidate && event.candidate.candidate && session?.profile_id === active_profile_id) {
                deps.signal_sink.send_peer_video(active_profile_id, peer_id, event.candidate.toJSON());
            }
        };
        pc.oniceconnectionstatechange = () => {
            peer.ice_state = pc.iceConnectionState;
            if (session?.profile_id === active_profile_id) {
                emitter.emit('voice:peer_connection_changed', {
                    profile_id: active_profile_id,
                    peer_id,
                    ice_state: peer.ice_state,
                    conn_state: peer.conn_state,
                });
            }
        };
        pc.onconnectionstatechange = () => {
            peer.conn_state = pc.connectionState;
            if (session?.profile_id === active_profile_id) {
                emitter.emit('voice:peer_connection_changed', {
                    profile_id: active_profile_id,
                    peer_id,
                    ice_state: peer.ice_state,
                    conn_state: peer.conn_state,
                });
            }
        };
        pc.ontrack = (event) => {
            if (session?.profile_id !== active_profile_id) {
                return;
            }
            if (event.track.kind === 'audio') {
                let stream = peer.webcam_stream;
                if (!stream) {
                    stream = make_stream();
                    peer.webcam_stream = stream;
                }
                if (!stream.getAudioTracks().includes(event.track)) {
                    stream.addTrack(event.track);
                }
                emitter.emit('voice:peer_stream_changed', {
                    profile_id: active_profile_id,
                    peer_id,
                    role: 'main',
                    stream,
                });
                return;
            }
            if (event.track.kind === 'video') {
                const mid = event.transceiver?.mid ?? '';
                const role: MediaContentRole = peer.remote_video_roles.get(mid) ?? 'main';
                if (role === 'slides') {
                    const stream = make_stream([event.track]);
                    peer.live_stream = stream;
                    emitter.emit('voice:peer_stream_changed', {
                        profile_id: active_profile_id,
                        peer_id,
                        role: 'slides',
                        stream,
                    });
                } else {
                    let stream = peer.webcam_stream;
                    if (!stream) {
                        stream = make_stream();
                        peer.webcam_stream = stream;
                    }
                    for (const old of stream.getVideoTracks()) {
                        stream.removeTrack(old);
                    }
                    stream.addTrack(event.track);
                    emitter.emit('voice:peer_stream_changed', {
                        profile_id: active_profile_id,
                        peer_id,
                        role: 'main',
                        stream,
                    });
                }
            }
        };
        peer.pc = pc;
        return pc;
    };

    const sync_p2p_peer_media = async (peer_id: PeerUUID, in_answer = false): Promise<void> => {
        if (!session || session.routing !== 'p2p') {
            return;
        }
        const pc = ensure_peer_pc(peer_id);
        if (!pc) {
            return;
        }
        const peer = get_or_create_peer(peer_id);
        const tracks = get_active_publish_tracks();
        const impolite = session.self_peer_id > peer_id;
        let needs_negotiation = false;

        if (!peer.local_audio_sender) {
            if (impolite) {
                const tr = pc.addTransceiver(tracks.audio ?? 'audio', { direction: 'sendrecv' });
                peer.local_audio_sender = tr.sender;
                needs_negotiation = true;
            } else {
                const existing_audio = pc.getSenders().find((s) => s.track?.kind === 'audio') ?? pc.getSenders()[0];
                if (existing_audio) {
                    peer.local_audio_sender = existing_audio;
                    await existing_audio.replaceTrack(tracks.audio).catch(() => { });
                }
            }
        } else {
            await peer.local_audio_sender.replaceTrack(tracks.audio).catch(() => { });
        }

        const main_tr = peer.local_video_transceivers.main;
        if (!main_tr || main_tr.direction === 'stopped') {
            if (impolite) {
                peer.local_video_transceivers.main = pc.addTransceiver(tracks.main ?? 'video', {
                    direction: 'sendrecv',
                });
                needs_negotiation = true;
            } else if (in_answer) {
                const video_tr = pc.getTransceivers().find((t) => t.receiver.track.kind === 'video');
                if (video_tr) {
                    peer.local_video_transceivers.main = video_tr;
                    await video_tr.sender.replaceTrack(tracks.main).catch(() => { });
                }
            } else if (tracks.main) {
                deps.signal_sink.send_peer_video(session.profile_id, peer_id, {
                    renegotiate: 'main',
                });
            }
        } else {
            await main_tr.sender.replaceTrack(tracks.main).catch(() => { });
        }

        const slide_track = peer.watching_me ? tracks.slides : null;
        const slide_tr = peer.local_video_transceivers.slides;
        if (slide_track) {
            if (!slide_tr || slide_tr.direction === 'stopped') {
                if (impolite || in_answer) {
                    peer.local_video_transceivers.slides = pc.addTransceiver(slide_track, {
                        direction: 'sendrecv',
                    });
                    needs_negotiation = true;
                } else {
                    deps.signal_sink.send_peer_video(session.profile_id, peer_id, {
                        renegotiate: 'slides',
                    });
                }
            } else {
                await slide_tr.sender.replaceTrack(slide_track).catch(() => { });
            }
        } else if (slide_tr && slide_tr.direction !== 'stopped') {
            await slide_tr.sender.replaceTrack(null).catch(() => { });
        }

        if (!in_answer && needs_negotiation && pc.signalingState === 'stable') {
            const offer = await pc.createOffer();
            await pc.setLocalDescription(offer);
            if (pc.localDescription?.sdp && session) {
                const roles = new Map<string, MediaContentRole>();
                if (peer.local_video_transceivers.main?.mid) {
                    roles.set(peer.local_video_transceivers.main.mid, 'main');
                }
                if (peer.local_video_transceivers.slides?.mid) {
                    roles.set(peer.local_video_transceivers.slides.mid, 'slides');
                }
                const tagged = stamp_video_content_by_mid(pc.localDescription.sdp, roles);
                deps.signal_sink.send_peer_video(session.profile_id, peer_id, {
                    type: 'offer',
                    sdp: tagged,
                });
            }
        }
    };
    const sync_all_outbound_media = async (): Promise<void> => {
        if (!session) {
            return;
        }
        if (session.routing === 'sfu') {
            await sync_sfu_upstream();
            return;
        }
        for (const peer_id of session.room_peers) {
            if (peer_id !== session.self_peer_id) {
                await sync_p2p_peer_media(peer_id, false);
            }
        }
    };
    const handle_signal = async (from: PeerUUID, to: PeerUUID, payload: VideoPayload): Promise<void> => {
        if (!session || to !== session.self_peer_id) {
            return;
        }
        if (session.routing === 'sfu' && from === session.self_peer_id) {
            if (typeof payload !== 'object' || payload === null || !sfu_upstream_pc) {
                return;
            }
            if ('type' in payload && payload.type === 'answer') {
                if (sfu_upstream_pc.signalingState === 'stable') {
                    return;
                }
                await sfu_upstream_pc.setRemoteDescription(payload);
                const queued = sfu_pending_candidates;
                sfu_pending_candidates = [];
                for (const cand of queued) {
                    await sfu_upstream_pc.addIceCandidate(normalize_candidate(sfu_upstream_pc, cand)).catch(() => { });
                }
            } else if ('candidate' in payload) {
                if (sfu_upstream_pc.remoteDescription == null) {
                    sfu_pending_candidates.push(payload);
                    return;
                }
                await sfu_upstream_pc.addIceCandidate(normalize_candidate(sfu_upstream_pc, payload)).catch(() => { });
            }
            return;
        }
        const peer = get_or_create_peer(from);
        if (payload === 'stream_on' || payload === 'stream_off') {
            peer.watching_me = payload === 'stream_on';
            emitter.emit('voice:watching_changed', {
                profile_id: session.profile_id,
                peer_id: from,
                i_am_watching: peer.i_am_watching,
                watching_me: peer.watching_me,
            });
            if (session.routing === 'p2p') {
                await sync_p2p_peer_media(from, false);
            }
            return;
        }
        if (typeof payload !== 'object' || payload === null) {
            return;
        }
        const pc = ensure_peer_pc(from);
        if (!pc) {
            return;
        }
        const flush_candidates = async () => {
            const queued = peer.pending_candidates;
            peer.pending_candidates = [];
            for (const cand of queued) {
                await pc.addIceCandidate(normalize_candidate(pc, cand)).catch(() => { });
            }
        };

        if ('type' in payload && payload.type === 'offer') {
            const remote_roles = parse_video_content_by_mid(payload.sdp ?? '');
            peer.remote_video_roles = remote_roles;
            if (pc.signalingState !== 'stable') {
                if (session.self_peer_id < from) {
                    await pc.setLocalDescription({ type: 'rollback' });
                } else {
                    return;
                }
            }
            await pc.setRemoteDescription(payload);
            if (session.routing === 'p2p') {
                await sync_p2p_peer_media(from, true);
            }
            await flush_candidates();
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            if (pc.localDescription?.sdp && session) {
                const tagged = stamp_video_content_by_mid(pc.localDescription.sdp, remote_roles);
                deps.signal_sink.send_peer_video(session.profile_id, from, {
                    type: 'answer',
                    sdp: tagged,
                });
            }
            return;
        } if ('type' in payload && payload.type === 'answer') {
            if (pc.signalingState === 'stable') {
                return;
            }
            peer.remote_video_roles = parse_video_content_by_mid(payload.sdp ?? '');
            await pc.setRemoteDescription(payload);
            await flush_candidates();
            return;
        }

        if ('candidate' in payload) {
            if (pc.remoteDescription == null) {
                peer.pending_candidates.push(payload);
                return;
            }
            await pc.addIceCandidate(normalize_candidate(pc, payload)).catch(() => { });
            return;
        }

        if ('renegotiate' in payload && session.routing === 'p2p') {
            if (session.self_peer_id < from) {
                return;
            }
            const role: MediaContentRole = payload.renegotiate === 'slides' ? 'slides' : 'main';
            const track = role === 'slides' ? get_active_publish_tracks().slides : get_active_publish_tracks().main;
            if (!track) {
                return;
            }
            const existing = peer.local_video_transceivers[role];
            if (!existing || existing.direction === 'stopped') {
                peer.local_video_transceivers[role] = pc.addTransceiver(track, {
                    direction: 'sendrecv',
                });
            } else {
                await existing.sender.replaceTrack(track).catch(() => { });
            }
            if (pc.signalingState === 'stable') {
                const offer = await pc.createOffer();
                await pc.setLocalDescription(offer);
                if (pc.localDescription?.sdp && session) {
                    const roles = new Map<string, MediaContentRole>();
                    if (peer.local_video_transceivers.main?.mid) {
                        roles.set(peer.local_video_transceivers.main.mid, 'main');
                    }
                    if (peer.local_video_transceivers.slides?.mid) {
                        roles.set(peer.local_video_transceivers.slides.mid, 'slides');
                    }
                    const tagged = stamp_video_content_by_mid(pc.localDescription.sdp, roles);
                    deps.signal_sink.send_peer_video(session.profile_id, from, {
                        type: 'offer',
                        sdp: tagged,
                    });
                }
            }
        }
    };

    const close_webcam_device = async (): Promise<void> => {
        stop_blurred_webcam();
        if (!webcam_stream) {
            return;
        }
        for (const track of webcam_stream.getTracks()) {
            track.stop();
        }
        webcam_stream = null;
        filtered_stream = null;
        await sync_all_outbound_media();
    };

    const close_livestream_device = async (): Promise<void> => {
        if (!live_stream) {
            return;
        }
        for (const track of live_stream.getTracks()) {
            track.stop();
        }
        live_stream = null;
        await sync_all_outbound_media();
    };

    const refresh_device_availability = async (): Promise<void> => {
        if (!deps.hardware.enumerate_devices) {
            return;
        }
        try {
            const devices = await deps.hardware.enumerate_devices();
            available_mic = devices.some((d) => d.kind === 'audioinput');
            available_webcam = devices.some((d) => d.kind === 'videoinput');
            if (!available_mic) {
                allow_mic = false;
            }
            if (!available_webcam) {
                allow_webcam = false;
            }
            emit_local_devices();
        } catch (err) {
            emitter.emit('voice:error', { message: 'Unable to enumerate media devices', cause: err });
        }
    };

    const ensure_webcam_or_mic = async (): Promise<void> => {
        if (!allow_webcam && !allow_mic) {
            return;
        }
        const has_video_track = Boolean(webcam_stream && webcam_stream.getVideoTracks().length > 0);
        const has_audio_track = Boolean(webcam_stream && webcam_stream.getAudioTracks().length > 0);
        const needs_video = allow_webcam && !has_video_track;
        const needs_audio = allow_mic && !has_audio_track;
        if (!needs_video && !needs_audio) {
            return;
        }

        const settings = deps.get_device_settings();
        const video_constraints: boolean | MediaTrackConstraints = needs_video
            ? {
                // TODO Options here
                width: { min: 640, ideal: 1280 },
                height: { min: 400, ideal: 720 },
                frameRate: 30,
                deviceId:
                    settings.camera_device && settings.camera_device !== 'none' && settings.camera_device !== 'undefined'
                        ? { exact: settings.camera_device }
                        : undefined,
            }
            : false;
        const audio_constraints: boolean | MediaTrackConstraints = needs_audio
            ? {
                sampleSize: 16,
                channelCount: 1,
                echoCancellation: settings.audio_echo_cancel,
                noiseSuppression: settings.audio_noise_suppress,
                deviceId:
                    settings.audio_device && settings.audio_device !== 'none' && settings.audio_device !== 'undefined'
                        ? { exact: settings.audio_device }
                        : undefined,
            }
            : false;

        try {
            const stream = await deps.hardware.get_user_media({
                video: video_constraints,
                audio: audio_constraints,
            });
            if (!webcam_stream) {
                webcam_stream = stream;
            } else {
                for (const track of stream.getTracks()) {
                    webcam_stream.addTrack(track);
                }
            }
            if (needs_audio && webcam_stream.getAudioTracks().length > 0 && deps.create_filtered_audio) {
                filtered_stream = deps.create_filtered_audio(webcam_stream);
            }
            sync_blurred_webcam();
            emit_local_devices();
            await sync_all_outbound_media();

        } catch (err) {
            const is_not_found = err instanceof DOMException && err.name === 'NotFoundError';
            if (needs_video) {
                allow_webcam = false;
                if (is_not_found) {
                    available_webcam = false;
                }
            }
            if (needs_audio) {
                allow_mic = false;
                if (is_not_found) {
                    available_mic = false;
                }
            }
            emit_local_devices();
            emitter.emit('voice:error', { message: 'Failed to acquire media devices', cause: err });
            await refresh_device_availability();
        }
    };

    const ensure_livestream = async (): Promise<void> => {
        if (!allow_livestream_video) {
            await close_livestream_device();
            emit_local_devices();
            return;
        }
        if (live_stream) {
            return;
        }
        try {
            const stream = await deps.hardware.get_display_media({
                video: { displaySurface: 'window' } as MediaTrackConstraints,
                audio: { suppressLocalAudioPlayback: false } as MediaTrackConstraints,
            });
            live_stream = stream;
            const video_track = stream.getVideoTracks()[0];
            video_track?.addEventListener('ended', () => {
                allow_livestream_video = false;
                void close_livestream_device().then(() => {
                    emit_local_devices();
                });
            });
            emit_local_devices();
            await sync_all_outbound_media();
        } catch (err) {
            allow_livestream_video = false;
            emit_local_devices();
            emitter.emit('voice:error', { message: 'Failed to capture screen share', cause: err });
        }
    };

    const dispatch = async (action: VoiceAction): Promise<void> => {
        switch (action.type) {
            case 'VOICE_SESSION_STARTED': {
                if (session) {
                    teardown_session();
                }
                session = {
                    profile_id: action.profile_id,
                    room_id: action.room_id,
                    self_peer_id: action.self_peer_id,
                    routing: action.routing,
                    is_stage: action.is_stage,
                    focused_peers: new Set(action.focused_peers),
                    room_peers: new Set(action.room_peers),
                };
                for (const peer_id of action.room_peers) {
                    if (peer_id !== action.self_peer_id) {
                        get_or_create_peer(peer_id);
                    }
                }
                emit_session();
                emit_local_devices();
                await sync_all_outbound_media();
                return;
            }

            case 'VOICE_SESSION_ENDED': {
                if (session && session.profile_id === action.profile_id) {
                    allow_mic = false;
                    allow_webcam = false;
                    allow_livestream_video = false;
                    allow_livestream_audio = false;
                    await close_webcam_device();
                    await close_livestream_device();
                    emit_local_devices();
                    teardown_session();
                }
                return;
            }

            case 'VOICE_ROOM_PEERS_UPDATED': {
                if (!session || session.profile_id !== action.profile_id) {
                    return;
                }
                const next_peers = new Set(action.room_peers);
                const next_focused = new Set(action.focused_peers);

                for (const existing_id of [...peers.keys()]) {
                    if (!next_peers.has(existing_id)) {
                        close_peer(existing_id);
                    }
                }
                for (const peer_id of next_peers) {
                    if (peer_id !== session.self_peer_id) {
                        get_or_create_peer(peer_id);
                    }
                }

                const focus_changed =
                    next_focused.size !== session.focused_peers.size ||
                    [...next_focused].some((id) => !session!.focused_peers.has(id));
                session.room_peers = next_peers;
                session.focused_peers = next_focused;
                emit_session();
                if (focus_changed) {
                    emit_local_devices();
                }
                await sync_all_outbound_media();
                return;
            }
            case 'VOICE_PEER_LEFT': {
                if (!session || session.profile_id !== action.profile_id) {
                    return;
                }
                session.room_peers.delete(action.peer_id);
                session.focused_peers.delete(action.peer_id);
                close_peer(action.peer_id);
                emit_session();
                return;
            }
            case 'VOICE_SIGNAL_RECEIVED': {
                if (!session || session.profile_id !== action.profile_id) {
                    return;
                }
                await handle_signal(action.from, action.to, action.payload);
                return;
            }
            case 'VOICE_REMOTE_DEVICE_STATE': {
                if (!session || session.profile_id !== action.profile_id) {
                    return;
                }
                const peer = get_or_create_peer(action.peer_id);
                peer.device_state = { ...action.state };
                emitter.emit('voice:remote_device_changed', {
                    profile_id: session.profile_id,
                    peer_id: action.peer_id,
                    state: { ...peer.device_state },
                });
                return;
            }
            case 'VOICE_TOGGLE_MIC': {
                if (!available_mic && !allow_mic) {
                    await refresh_device_availability();
                    if (!available_mic) {
                        return;
                    }
                }
                allow_mic = !allow_mic;
                await ensure_webcam_or_mic();
                emit_local_devices();
                await sync_all_outbound_media();
                return;
            }
            case 'VOICE_TOGGLE_WEBCAM': {
                if (!available_webcam && !allow_webcam) {
                    await refresh_device_availability();
                    if (!available_webcam) {
                        return;
                    }
                }
                allow_webcam = !allow_webcam;
                await ensure_webcam_or_mic();
                sync_blurred_webcam();
                emit_local_devices();
                await sync_all_outbound_media();
                return;
            }
            case 'VOICE_REFRESH_MEDIA': {
                sync_blurred_webcam();
                emit_local_devices();
                await sync_all_outbound_media();
                return;
            }
            case 'VOICE_TOGGLE_LIVESTREAM': {
                allow_livestream_video = !allow_livestream_video;
                await ensure_livestream();
                return;
            }
            case 'VOICE_TOGGLE_LIVESTREAM_AUDIO': {
                allow_livestream_audio = !allow_livestream_audio;
                emit_local_devices();
                return;
            }
            case 'VOICE_SET_WATCHING': {
                if (!session) {
                    return;
                }
                const peer = get_or_create_peer(action.peer_id);
                if (peer.i_am_watching === action.watching) {
                    return;
                }
                peer.i_am_watching = action.watching;
                deps.signal_sink.send_peer_video(
                    session.profile_id,
                    action.peer_id,
                    action.watching ? 'stream_on' : 'stream_off',
                );
                emitter.emit('voice:watching_changed', {
                    profile_id: session.profile_id,
                    peer_id: action.peer_id,
                    i_am_watching: peer.i_am_watching,
                    watching_me: peer.watching_me,
                });
                return;
            }
            case 'VOICE_HANG_UP': {
                teardown_session();
                return;
            }
            case 'VOICE_STOP_ALL_DEVICES': {
                allow_mic = false;
                allow_webcam = false;
                allow_livestream_video = false;
                allow_livestream_audio = false;
                await close_webcam_device();
                await close_livestream_device();
                emit_local_devices();
                return;
            }
            case 'VOICE_REFRESH_DEVICE_AVAILABILITY': {
                await refresh_device_availability();
                return;
            }
        }
    };
    const snapshot_peer = (peer: InternalPeerState): PeerVoiceSnapshot => ({
        peer_id: peer.peer_id,
        device_state: { ...peer.device_state },
        webcam_stream: peer.webcam_stream,
        live_stream: peer.live_stream,
        i_am_watching: peer.i_am_watching,
        watching_me: peer.watching_me,
        ice_state: peer.ice_state,
        conn_state: peer.conn_state,
    });
    return {
        on: emitter.on.bind(emitter),
        off: emitter.off.bind(emitter),
        dispatch,
        get_session: () =>
            session
                ? {
                    profile_id: session.profile_id,
                    room_id: session.room_id,
                    self_peer_id: session.self_peer_id,
                    routing: session.routing,
                    is_stage: session.is_stage,
                    focused_peers: new Set(session.focused_peers),
                    room_peers: new Set(session.room_peers),
                }
                : null,
        get_local_devices: get_local_devices_snapshot,
        get_peer: (peer_id: PeerUUID) => {
            const p = peers.get(peer_id);
            return p ? snapshot_peer(p) : null;
        },
        get_all_peers: () => [...peers.values()].map(snapshot_peer),
        is_watching: (peer_id: PeerUUID) => peers.get(peer_id)?.i_am_watching ?? false,
        is_watching_me: (peer_id: PeerUUID) => peers.get(peer_id)?.watching_me ?? false,
        dispose: () => {
            teardown_session();
            stop_blurred_webcam();
            webcam_stream?.getTracks().forEach((t) => t.stop());
            live_stream?.getTracks().forEach((t) => t.stop());
            webcam_stream = null;
            filtered_stream = null;
            live_stream = null;
            emitter.clear();
        },
    };
}