import type { OverlayVideoFramePayload } from "./overlay-types.ts";

const thumb_w = 160;
const thumb_h = 90;
const sample_interval_ms = 200; // 5 FPS

let canvas: HTMLCanvasElement | null = null;
let ctx: CanvasRenderingContext2D | null = null;
const active_video_peers = new Set<string>();
let timer_id: number | null = null;

function ensure_context(): CanvasRenderingContext2D | null {
    if (!canvas) {
        canvas = document.createElement("canvas");
        canvas.width = thumb_w;
        canvas.height = thumb_h;
        ctx = canvas.getContext("2d", { willReadFrequently: true });
    }
    return ctx;
}

function send_frame(payload: OverlayVideoFramePayload): void {
    window.ipc?.send("overlay:frame", payload);
}

export function clear_all_overlay_videos(): void {
    for (const peer_id of active_video_peers) {
        send_frame({ peer_id, active: false });
    }
    active_video_peers.clear();
}

export function start_overlay_video_sampler(
    get_snapshot: () => {
        in_electron: boolean;
        in_voice: boolean;
        connection_id: string | null;
        my_peer_id: string | null;
        max_videos: number;
        show_own_video: boolean;
        ordered_peer_ids: string[];
    },
): void {
    if (timer_id !== null) return;

    timer_id = window.setInterval(() => {
        const snap = get_snapshot();
        if (
            !snap.in_electron ||
            !snap.in_voice ||
            !snap.connection_id ||
            snap.max_videos <= 0 ||
            document.hasFocus()
        ) {
            if (active_video_peers.size > 0) {
                clear_all_overlay_videos();
            }
            return;
        }

        const render_ctx = ensure_context();
        if (!render_ctx) return;

        const next_active = new Set<string>();

        for (const peer_id of snap.ordered_peer_ids) {
            if (next_active.size >= snap.max_videos) break;
            if (!snap.show_own_video && peer_id === snap.my_peer_id) continue;

            const pair_el = document.getElementById(`${snap.connection_id}-video-pair-${peer_id}`);
            if (!pair_el) continue;

            const live_vid = pair_el.querySelector<HTMLVideoElement>("video.livestreamvideo");
            const cam_vid = pair_el.querySelector<HTMLVideoElement>("video.videovideo");

            const source_video =
                live_vid && live_vid.style.display !== "none" && live_vid.readyState >= 2 && live_vid.videoWidth > 0
                    ? live_vid
                    : cam_vid && !cam_vid.hidden && cam_vid.readyState >= 2 && cam_vid.videoWidth > 0
                        ? cam_vid
                        : null;

            if (!source_video) continue;

            const aspect = source_video.videoWidth / source_video.videoHeight;
            const target_h = thumb_h;
            const target_w = Math.max(16, Math.min(thumb_w, Math.round(target_h * aspect)));

            if (canvas && (canvas.width !== target_w || canvas.height !== target_h)) {
                canvas.width = target_w;
                canvas.height = target_h;
            }

            render_ctx.clearRect(0, 0, target_w, target_h);
            render_ctx.drawImage(source_video, 0, 0, target_w, target_h);
            const image_data = render_ctx.getImageData(0, 0, target_w, target_h);

            next_active.add(peer_id);
            send_frame({
                peer_id,
                active: true,
                width: target_w,
                height: target_h,
                rgba: new Uint8Array(image_data.data.buffer),
            });

        }

        for (const prev_peer_id of active_video_peers) {
            if (!next_active.has(prev_peer_id)) {
                send_frame({ peer_id: prev_peer_id, active: false });
            }
        }
        active_video_peers.clear();
        for (const id of next_active) {
            active_video_peers.add(id);
        }
    }, sample_interval_ms);
}
