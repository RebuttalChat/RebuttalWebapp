const audio_waveform_cache = new Map<string, number[]>();
const audio_waveform_inflight = new Map<string, Promise<number[]>>();
let shared_decode_ctx: AudioContext | null = null;
let currently_playing_audio: HTMLAudioElement | null = null;

export function format_media_duration(seconds?: number): string {
    if (seconds === undefined || !Number.isFinite(seconds) || seconds < 0) return '';
    const total = Math.round(seconds);
    const mins = Math.floor(total / 60);
    const secs = total % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function fallback_waveform_bars(count = 60): number[] {
    const bars: number[] = [];
    for (let i = 0; i < count; i++) {
        const v = 0.25 + 0.55 * Math.abs(Math.sin(i * 0.42) * Math.cos(i * 0.17));
        bars.push(v);
    }
    return bars;
}

function load_audio_waveform(url: string, bar_count = 60): Promise<number[]> {
    const cached = audio_waveform_cache.get(url);
    if (cached) return Promise.resolve(cached);

    const existing = audio_waveform_inflight.get(url);
    if (existing) return existing;

    const job = (async () => {
        try {
            const res = await fetch(url);
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const buf = await res.arrayBuffer();
            if (!shared_decode_ctx) {
                shared_decode_ctx = new AudioContext();
            }
            const decoded = await shared_decode_ctx.decodeAudioData(buf);
            const channel = decoded.getChannelData(0);
            const block_size = Math.max(1, Math.floor(channel.length / bar_count));
            const raw_peaks: number[] = [];
            let max_peak = 0;

            for (let i = 0; i < bar_count; i++) {
                const start = i * block_size;
                const end = Math.min(channel.length, start + block_size);
                let peak = 0;
                for (let j = start; j < end; j++) {
                    const abs = Math.abs(channel[j]);
                    if (abs > peak) peak = abs;
                }
                raw_peaks.push(peak);
                if (peak > max_peak) max_peak = peak;
            }

            const normalized = raw_peaks.map((p) =>
                max_peak > 0 ? Math.max(0.12, p / max_peak) : 0.15,
            );
            audio_waveform_cache.set(url, normalized);
            return normalized;
        } catch {
            const fb = fallback_waveform_bars(bar_count);
            audio_waveform_cache.set(url, fb);
            return fb;
        } finally {
            audio_waveform_inflight.delete(url);
        }
    })();

    audio_waveform_inflight.set(url, job);
    return job;
}

export function create_inline_audio_player(
    full_url: string,
    label: string,
    known_duration?: number,
): HTMLElement {
    const wrap = document.createElement('div');
    wrap.className = 'message-attachment-audio';
    wrap.onclick = (e: MouseEvent) => e.stopPropagation();

    const header = document.createElement('div');
    header.className = 'message-attachment-audio-header';

    const title = document.createElement('span');
    title.className = 'message-attachment-audio-meta';
    title.textContent = label;
    title.title = label;

    const time_el = document.createElement('span');
    time_el.className = 'message-attachment-audio-time';
    const initial_dur = format_media_duration(known_duration);
    time_el.textContent = initial_dur ? `0:00 / ${initial_dur}` : '0:00';

    header.append(title, time_el);

    const controls = document.createElement('div');
    controls.className = 'message-attachment-audio-controls';

    const play_btn = document.createElement('button');
    play_btn.type = 'button';
    play_btn.className = 'message-audio-btn message-audio-play';
    play_btn.textContent = '▶';
    play_btn.title = 'Play / Pause';

    const canvas = document.createElement('canvas');
    canvas.className = 'message-audio-waveform';
    canvas.width = 240;
    canvas.height = 32;
    canvas.title = 'Click or drag to seek';

    const speeds = [1, 1.25, 1.5, 2, 0.75];
    let speed_idx = 0;
    const speed_btn = document.createElement('button');
    speed_btn.type = 'button';
    speed_btn.className = 'message-audio-btn message-audio-speed';
    speed_btn.textContent = '1×';
    speed_btn.title = 'Playback speed';

    const audio = document.createElement('audio');
    audio.preload = 'metadata';
    audio.src = full_url;

    let bars = audio_waveform_cache.get(full_url) ?? fallback_waveform_bars(60);

    const draw_waveform = () => {
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const w = canvas.width;
        const h = canvas.height;
        ctx.clearRect(0, 0, w, h);

        const total_dur = Number.isFinite(audio.duration) && audio.duration > 0
            ? audio.duration
            : (known_duration ?? 0);
        const progress = total_dur > 0 ? Math.min(1, Math.max(0, audio.currentTime / total_dur)) : 0;

        const accent = getComputedStyle(canvas).color || '#ffffff';
        const count = bars.length;
        const step = w / count;
        const bar_w = Math.max(2, step * 0.62);

        for (let i = 0; i < count; i++) {
            const bar_h = Math.max(3, bars[i] * (h - 4));
            const x = i * step + (step - bar_w) / 2;
            const y = (h - bar_h) / 2;
            const played = (i + 0.5) / count <= progress;

            ctx.globalAlpha = played ? 1.0 : 0.35;
            ctx.fillStyle = accent;
            ctx.fillRect(x, y, bar_w, bar_h);
        }
        ctx.globalAlpha = 1.0;
    };

    const update_time = () => {
        const cur = format_media_duration(audio.currentTime) || '0:00';
        const total = Number.isFinite(audio.duration) && audio.duration > 0
            ? format_media_duration(audio.duration)
            : initial_dur;
        time_el.textContent = total ? `${cur} / ${total}` : cur;
        draw_waveform();
    };

    play_btn.onclick = () => {
        if (audio.paused) {
            if (currently_playing_audio && currently_playing_audio !== audio) {
                currently_playing_audio.pause();
            }
            currently_playing_audio = audio;
            void audio.play().catch(() => { });
        } else {
            audio.pause();
        }
    };

    speed_btn.onclick = () => {
        speed_idx = (speed_idx + 1) % speeds.length;
        const next_speed = speeds[speed_idx];
        audio.playbackRate = next_speed;
        speed_btn.textContent = `${next_speed}×`;
    };

    const seek_to_pointer = (e: PointerEvent) => {
        const rect = canvas.getBoundingClientRect();
        if (rect.width <= 0) return;
        const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
        const total_dur = Number.isFinite(audio.duration) && audio.duration > 0
            ? audio.duration
            : (known_duration ?? 0);
        if (total_dur > 0) {
            audio.currentTime = ratio * total_dur;
            update_time();
        }
    };

    let scrubbing = false;
    canvas.onpointerdown = (e: PointerEvent) => {
        e.stopPropagation();
        scrubbing = true;
        canvas.setPointerCapture(e.pointerId);
        seek_to_pointer(e);
    };
    canvas.onpointermove = (e: PointerEvent) => {
        if (scrubbing) seek_to_pointer(e);
    };
    canvas.onpointerup = (e: PointerEvent) => {
        if (scrubbing) {
            scrubbing = false;
            canvas.releasePointerCapture(e.pointerId);
        }
    };

    audio.onplay = () => { play_btn.textContent = '⏸'; };
    audio.onpause = () => { play_btn.textContent = '▶'; };
    audio.onended = () => {
        play_btn.textContent = '▶';
        update_time();
    };
    audio.ontimeupdate = update_time;
    audio.onloadedmetadata = update_time;

    controls.append(play_btn, canvas, speed_btn);
    wrap.append(header, controls);

    requestAnimationFrame(draw_waveform);
    if (!audio_waveform_cache.has(full_url)) {
        void load_audio_waveform(full_url, 60).then((loaded_bars) => {
            bars = loaded_bars;
            draw_waveform();
        });
    }

    return wrap;
}
