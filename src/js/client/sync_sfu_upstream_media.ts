import { RebuttalClientInternal, MediaContentRole } from "../types";
import { stamp_video_content_by_mid } from "../sdp_content";

export async function sync_sfu_upstream_media(this: RebuttalClientInternal): Promise<void> {
    if (this.voice_routing !== 'sfu' || !this.current_voice || !this.peer_id) {
        return;
    }

    const my_peer_id = this.peer_id;
    let pc = this.sfu_upstream_pc;
    let is_new = false;

    if (!pc) {
        is_new = true;
        pc = new RTCPeerConnection({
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
        this.sfu_upstream_pc = pc;
        this.sfu_upstream_transceivers = {};

        pc.onicecandidate = (event) => {
            if (event.candidate && event.candidate.candidate) {
                this.send.peer_video(event.candidate.toJSON(), my_peer_id);
            }
        };


        const audio_tr = pc.addTransceiver("audio", { direction: "sendonly" });
        const main_tr = pc.addTransceiver("video", { direction: "sendonly" });
        this.sfu_upstream_transceivers = { audio: audio_tr, main: main_tr };
        console.log(
            '[SFU client upstream] synced senders:',
            pc.getSenders().map((s) => ({
                kind: s.track?.kind,
                id: s.track?.id,
                enabled: s.track?.enabled,
                readyState: s.track?.readyState,
            })),
        );
        setTimeout(() => {
            if (!pc) return;
            void pc.getStats().then((stats) => {
                const outbound = [...stats.values()].filter((s: RTCStats) => s.type === 'outbound-rtp');
                console.log('[SFU client upstream stats]', {
                    ice: pc?.iceConnectionState,
                    conn: pc?.connectionState,
                    outbound,
                });
            });
        }, 2000);

    }

    const blur_canvas = <HTMLCanvasElement>document.getElementById('blurcanvas');
    const local_webcam = this.get_app().get_local_webcam_stream();
    const local_filtered_stream = this.get_app().get_local_filtered_stream();
    const local_live_stream = this.get_app().get_local_live_stream();

    let audio_track: MediaStreamTrack | null = null;
    if (
        this.get_app().has_mic() &&
        this.get_app().get_settings().get_detect_talking() &&
        local_filtered_stream &&
        local_filtered_stream.getAudioTracks().length > 0
    ) {
        audio_track = local_filtered_stream.getAudioTracks()[0];
    } else if (this.get_app().has_mic() && local_webcam && local_webcam.getAudioTracks().length > 0) {
        audio_track = local_webcam.getAudioTracks()[0];
    }

    let webcam_track: MediaStreamTrack | null = null;
    if (this.get_app().has_webcam() && local_webcam && this.get_app().get_settings().get_blur_user() && blur_canvas) {
        webcam_track = blur_canvas.captureStream().getVideoTracks()[0] ?? null;
    } else if (this.get_app().has_webcam() && local_webcam && local_webcam.getVideoTracks().length > 0) {
        webcam_track = local_webcam.getVideoTracks()[0];
    }

    let live_track: MediaStreamTrack | null = null;
    if (this.get_app().has_live_stream() && local_live_stream && local_live_stream.getVideoTracks().length > 0) {
        live_track = local_live_stream.getVideoTracks()[0];
    }

    const slots = this.sfu_upstream_transceivers;
    let needs_offer = is_new;

    if (slots.audio) {
        await slots.audio.sender.replaceTrack(audio_track).catch(() => { });
        const next_dir: RTCRtpTransceiverDirection = audio_track ? "sendonly" : "inactive";
        if (slots.audio.direction !== next_dir) {
            slots.audio.direction = next_dir;
            needs_offer = true;
        }
    }

    if (slots.main) {
        await slots.main.sender.replaceTrack(webcam_track).catch(() => { });
        const next_dir: RTCRtpTransceiverDirection = webcam_track ? "sendonly" : "inactive";
        if (slots.main.direction !== next_dir) {
            slots.main.direction = next_dir;
            needs_offer = true;
        }
    }

    if (live_track) {
        if (!slots.slides || slots.slides.direction === "stopped") {
            slots.slides = pc.addTransceiver(live_track, { direction: "sendonly" });
            needs_offer = true;
        } else {
            await slots.slides.sender.replaceTrack(live_track).catch(() => { });
            if (slots.slides.direction !== "sendonly") {
                slots.slides.direction = "sendonly";
                needs_offer = true;
            }
        }
    } else if (slots.slides && slots.slides.direction !== "stopped") {
        await slots.slides.sender.replaceTrack(null).catch(() => { });
        if (slots.slides.direction !== "inactive") {
            slots.slides.direction = "inactive";
            needs_offer = true;
        }
    }

    if (!needs_offer || pc.signalingState !== "stable") {
        return;
    }

    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    if (!pc.localDescription?.sdp) {
        return;
    }

    const roles_by_mid = new Map<string, MediaContentRole>();
    if (slots.main?.mid) {
        roles_by_mid.set(slots.main.mid, "main");
    }
    if (slots.slides?.mid) {
        roles_by_mid.set(slots.slides.mid, "slides");
    }

    const tagged_sdp = stamp_video_content_by_mid(pc.localDescription.sdp, roles_by_mid);
    this.send.peer_video({ type: "offer", sdp: tagged_sdp }, my_peer_id);
}
