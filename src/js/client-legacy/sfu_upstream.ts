import { RebuttalClientInternal, VideoPayload } from "../types";
import { stamp_video_content_by_mid } from "../sdp_content";

function ensure_sfu_upstream_pc(client: RebuttalClientInternal): RTCPeerConnection | null {
    const self_peer_id = client.peer_id;
    if (!self_peer_id) {
        return null;
    }
    if (client.sfu_upstream_pc) {
        return client.sfu_upstream_pc;
    }

    const pc = new RTCPeerConnection({
        bundlePolicy: 'max-bundle',
        iceServers: [
            {
                urls: [
                    "stun:stun1.l.google.com:19302",
                    "stun:stun4.l.google.com:19302",
                ],
            },
        ],
    });

    pc.onicecandidate = (event) => {
        if (event.candidate && event.candidate.candidate && client.peer_id) {
            client.send.peer_video(event.candidate.toJSON(), client.peer_id);
        }
    };
    pc.oniceconnectionstatechange = () => {
        console.log('[SFU client upstream] ice:', pc?.iceConnectionState, 'conn:', pc?.connectionState);
    };
    pc.onconnectionstatechange = () => {
        console.log('[SFU client upstream] conn:', pc?.connectionState, 'sig:', pc?.signalingState);
    };
    client.sfu_upstream_transceivers = {};
    client.sfu_upstream_pc = pc;
    return pc;
}

const sfu_sync_queues = new WeakMap<RebuttalClientInternal, Promise<void>>();

export function sync_sfu_upstream_media(this: RebuttalClientInternal): Promise<void> {
    const prev = sfu_sync_queues.get(this) ?? Promise.resolve();
    const next = prev
        .catch(() => { })
        .then(() => run_sync_sfu_upstream_media(this));
    sfu_sync_queues.set(this, next);
    return next;
}
async function run_sync_sfu_upstream_media(client: RebuttalClientInternal): Promise<void> {
    if (client.voice_routing !== 'sfu' || !client.current_voice || !client.peer_id) {
        return;
    }

    const pc = ensure_sfu_upstream_pc(client);
    if (!pc) {
        return;
    }

    const blur_canvas = <HTMLCanvasElement>document.getElementById('blurcanvas');
    const local_webcam = client.get_app().get_local_webcam_stream();
    const local_filtered_stream = client.get_app().get_local_filtered_stream();
    const local_live_stream = client.get_app().get_local_live_stream();

    let audio_track: MediaStreamTrack | null = null;
    if (
        client.get_app().has_mic() &&
        client.get_app().get_settings().get_detect_talking() &&
        local_filtered_stream &&
        local_filtered_stream.getAudioTracks().length > 0
    ) {
        audio_track = local_filtered_stream.getAudioTracks()[0];
    } else if (
        client.get_app().has_mic() &&
        local_webcam &&
        local_webcam.getAudioTracks().length > 0
    ) {
        audio_track = local_webcam.getAudioTracks()[0];
    }

    let webcam_track: MediaStreamTrack | null = null;
    if (
        client.get_app().has_webcam() &&
        local_webcam &&
        client.get_app().get_settings().get_blur_user() &&
        blur_canvas
    ) {
        webcam_track = blur_canvas.captureStream().getVideoTracks()[0] ?? null;
    } else if (
        client.get_app().has_webcam() &&
        local_webcam &&
        local_webcam.getVideoTracks().length > 0
    ) {
        webcam_track = local_webcam.getVideoTracks()[0];
    }

    let live_track: MediaStreamTrack | null = null;
    if (
        client.get_app().has_live_stream() &&
        local_live_stream &&
        local_live_stream.getVideoTracks().length > 0
    ) {
        live_track = local_live_stream.getVideoTracks()[0];
    }

    const slots = client.sfu_upstream_transceivers;
    let needs_offer = false;

    if (audio_track) {
        if (!slots.audio || slots.audio.direction === "stopped") {
            slots.audio = pc.addTransceiver(audio_track, { direction: "sendonly" });
            needs_offer = true;
        } else {
            await slots.audio.sender.replaceTrack(audio_track).catch(() => { });
        }
    } else if (slots.audio && slots.audio.direction !== "stopped") {
        await slots.audio.sender.replaceTrack(null).catch(() => { });
    }

    if (webcam_track) {
        if (!slots.main || slots.main.direction === "stopped") {
            slots.main = pc.addTransceiver(webcam_track, { direction: "sendonly" });
            needs_offer = true;
        } else {
            await slots.main.sender.replaceTrack(webcam_track).catch(() => { });
        }
    } else if (slots.main && slots.main.direction !== "stopped") {
        await slots.main.sender.replaceTrack(null).catch(() => { });
    }

    if (live_track) {
        if (!slots.slides || slots.slides.direction === "stopped") {
            slots.slides = pc.addTransceiver(live_track, { direction: "sendonly" });
            needs_offer = true;
        } else {
            await slots.slides.sender.replaceTrack(live_track).catch(() => { });
        }
    } else if (slots.slides && slots.slides.direction !== "stopped") {
        await slots.slides.sender.replaceTrack(null).catch(() => { });
    }

    if (needs_offer && pc.signalingState === "stable") {
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        if (pc.localDescription?.sdp && client.peer_id) {
            const roles = new Map<string, "main" | "slides">();
            if (slots.main?.mid) {
                roles.set(slots.main.mid, "main");
            }
            if (slots.slides?.mid) {
                roles.set(slots.slides.mid, "slides");
            }
            const tagged_sdp = stamp_video_content_by_mid(pc.localDescription.sdp, roles);
            client.send.peer_video({ type: "offer", sdp: tagged_sdp }, client.peer_id);
        }
    }
}

export async function handle_sfu_upstream_packet(
    this: RebuttalClientInternal,
    payload: VideoPayload,
): Promise<void> {
    if (typeof payload !== "object" || payload === null) {
        return;
    }
    const pc = this.sfu_upstream_pc;
    if (!pc) {
        return;
    }

    if ('type' in payload && payload.type === "answer") {
        if (pc.signalingState === "stable") {
            return;
        }
        await pc.setRemoteDescription(new RTCSessionDescription(payload));
        if (this.sfu_pending_candidates.length > 0) {
            const queued = this.sfu_pending_candidates;
            this.sfu_pending_candidates = [];
            for (const cand of queued) {
                await pc.addIceCandidate(cand).catch(() => { });
            }
        }
    } else if ('candidate' in payload) {
        if (pc.remoteDescription == null) {
            this.sfu_pending_candidates.push(payload);
            return;
        }
        await pc.addIceCandidate(payload).catch(() => { });
    }
}
