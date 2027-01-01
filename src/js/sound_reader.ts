import { AppSettings } from "./types";
export interface VoiceAudioPipeline {
    stream: MediaStream;
    is_talking(): boolean;
    teardown(): void;
}

export interface AudioPipelineOptions {
    get_settings?: () => {
        audio_noise_suppress: boolean;
        detect_talking: boolean;
        detect_talking_level: number;
    };
    on_talking_change?: (talking: boolean) => void;
}

export function create_voice_audio_pipeline(
    raw_stream: MediaStream,
    options?: AudioPipelineOptions,
): VoiceAudioPipeline {
    const ctx = new AudioContext();
    const source = ctx.createMediaStreamSource(raw_stream);

    const highpass = ctx.createBiquadFilter();
    highpass.type = 'highpass';
    highpass.frequency.value = 85;
    highpass.Q.value = 0.7;

    const analyser = ctx.createAnalyser();
    analyser.fftSize = 512;

    const gate_gain = ctx.createGain();
    gate_gain.gain.value = 1.0;

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -24;
    compressor.knee.value = 12;
    compressor.ratio.value = 3;
    compressor.attack.value = 0.005;
    compressor.release.value = 0.15;

    const dest = ctx.createMediaStreamDestination();

    source.connect(highpass);
    highpass.connect(analyser);
    analyser.connect(gate_gain);
    gate_gain.connect(compressor);
    compressor.connect(dest);

    const samples = new Float32Array(analyser.fftSize);
    let talking = false;
    let last_voice_at = 0;
    let active = true;
    const hold_ms = 350;

    const interval_id = window.setInterval(() => {
        if (!active) return;

        const v2_settings = options?.get_settings?.();
        const legacy_app = window.rebuttal_app;
        let legacy_settings: AppSettings | undefined = undefined;
        if ('get_settings' in legacy_app) {
            legacy_settings = legacy_app.get_settings();
        }
        const noise_suppress =
            v2_settings?.audio_noise_suppress ??
            legacy_settings?.get_audio_noise_suppress() ??
            false;
        const detect_talking =
            v2_settings?.detect_talking ??
            legacy_settings?.get_detect_talking() ??
            false;
        const raw_level =
            v2_settings?.detect_talking_level ??
            legacy_settings?.get_detect_talking_level() ??
            0.02;

        highpass.frequency.value = noise_suppress ? 85 : 10;

        analyser.getFloatTimeDomainData(samples);
        let peak = 0;
        for (let i = 0; i < samples.length; i++) {
            const abs = Math.abs(samples[i]);
            if (abs > peak) peak = abs;
        }

        const ui_threshold = detect_talking ? Math.max(0.005, raw_level) : 0.02;
        const gate_threshold = detect_talking ? ui_threshold * 0.7 : 0.008;

        const now = performance.now();
        if (peak >= gate_threshold) {
            last_voice_at = now;
        }
        talking = peak >= ui_threshold;

        const gate_open = talking || now - last_voice_at < hold_ms;
        const gate_enabled = detect_talking || noise_suppress;
        const target_gain = !gate_enabled || gate_open ? 1.0 : detect_talking ? 0.0 : 0.18;
        const time_constant = target_gain > gate_gain.gain.value ? 0.005 : 0.12;
        gate_gain.gain.setTargetAtTime(target_gain, ctx.currentTime, time_constant);
    }, 25);

    return {
        stream: dest.stream,
        is_talking() {
            return talking;
        },
        teardown() {
            if (!active) return;
            active = false;
            window.clearInterval(interval_id);
            source.disconnect();
            highpass.disconnect();
            analyser.disconnect();
            gate_gain.disconnect();
            compressor.disconnect();
            void ctx.close().catch(() => { });
        },
    };
}

export function create_sound_reader(
    src: MediaStream,
    options?: AudioPipelineOptions,
): MediaStream {
    const pipeline = create_voice_audio_pipeline(src, options);
    let last_talking: boolean | null = null;

    const timer_id = window.setInterval(() => {
        const talking = pipeline.is_talking();
        if (talking === last_talking) {
            return;
        }
        last_talking = talking;
        if (options?.on_talking_change) {
            options.on_talking_change(talking);
            return;
        }
        if ('get_all_clients' in window.rebuttal_app) {
            for (const client of window.rebuttal_app?.get_all_clients() ?? []) {
                if (client.get_current_voice_room() != null) {
                    client.send.peer_device_state({ talking });
                }
            }
        }
    }, 200);

    const cleanup = () => {
        window.clearInterval(timer_id);
        pipeline.teardown();
    };

    for (const track of src.getAudioTracks()) {
        track.addEventListener('ended', cleanup, { once: true });
    }

    return pipeline.stream;
}
