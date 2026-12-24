import { create_voice_audio_pipeline } from "./sound_reader";

export interface VoiceRecording {
    stop_and_get_file(): Promise<File | null>;
    cancel(): void;
}

function encode_wav_mono_16bit(chunks: Float32Array[], sample_rate: number): Blob {
    let total_samples = 0;
    for (const chunk of chunks) {
        total_samples += chunk.length;
    }

    const data_bytes = total_samples * 2;
    const buffer = new ArrayBuffer(44 + data_bytes);
    const view = new DataView(buffer);

    const write_str = (offset: number, str: string) => {
        for (let i = 0; i < str.length; i++) {
            view.setUint8(offset + i, str.charCodeAt(i));
        }
    };

    write_str(0, 'RIFF');
    view.setUint32(4, 36 + data_bytes, true);
    write_str(8, 'WAVE');
    write_str(12, 'fmt ');
    view.setUint32(16, 16, true); // PCM chunk size
    view.setUint16(20, 1, true); // PCM format
    view.setUint16(22, 1, true); // Mono
    view.setUint32(24, sample_rate, true);
    view.setUint32(28, sample_rate * 2, true); // Byte rate
    view.setUint16(32, 2, true); // Block align
    view.setUint16(34, 16, true); // Bits per sample
    write_str(36, 'data');
    view.setUint32(40, data_bytes, true);

    let offset = 44;
    for (const chunk of chunks) {
        for (let i = 0; i < chunk.length; i++) {
            const clamped = Math.max(-1, Math.min(1, chunk[i]));
            const int16 = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
            view.setInt16(offset, int16, true);
            offset += 2;
        }
    }

    return new Blob([buffer], { type: 'audio/wav' });
}

function start_ogg_recording(
    stream: MediaStream,
    mime_type: string,
    on_tick?: (elapsed_seconds: number) => void,
): VoiceRecording {
    const recorder = new MediaRecorder(stream, { mimeType: mime_type });
    const chunks: BlobPart[] = [];
    let cancelled = false;
    const started_at = Date.now();

    const timer_id = window.setInterval(() => {
        if (on_tick) {
            on_tick(Math.floor((Date.now() - started_at) / 1000));
        }
    }, 250);

    const cleanup = () => {
        window.clearInterval(timer_id);
        for (const track of stream.getTracks()) {
            track.stop();
        }
    };

    recorder.ondataavailable = (ev: BlobEvent) => {
        if (ev.data && ev.data.size > 0) {
            chunks.push(ev.data);
        }
    };

    recorder.start();

    return {
        cancel() {
            if (cancelled) return;
            cancelled = true;
            try {
                if (recorder.state !== 'inactive') {
                    recorder.stop();
                }
            } catch {
                /* ignore */
            }
            cleanup();
        },
        stop_and_get_file(): Promise<File | null> {
            return new Promise((resolve) => {
                if (cancelled) {
                    cleanup();
                    resolve(null);
                    return;
                }
                const finish = () => {
                    cleanup();
                    if (cancelled || chunks.length === 0) {
                        resolve(null);
                        return;
                    }
                    const blob = new Blob(chunks, { type: 'audio/ogg' });
                    resolve(new File([blob], `voice-note-${Date.now()}.ogg`, { type: 'audio/ogg' }));
                };

                if (recorder.state === 'inactive') {
                    finish();
                } else {
                    recorder.onstop = finish;
                    recorder.stop();
                }
            });
        },
    };
}

async function start_wav_recording(
    stream: MediaStream,
    on_tick?: (elapsed_seconds: number) => void,
): Promise<VoiceRecording> {
    const ctx = new AudioContext();
    if (ctx.state === 'suspended') {
        await ctx.resume();
    }
    const recorded_sample_rate = ctx.sampleRate || 48000;
    const source = ctx.createMediaStreamSource(stream);
    const processor = ctx.createScriptProcessor(4096, 1, 1);
    const silent_gain = ctx.createGain();
    silent_gain.gain.value = 0;

    const pcm_chunks: Float32Array[] = [];
    let cancelled = false;
    const started_at = Date.now();

    const timer_id = window.setInterval(() => {
        if (on_tick) {
            on_tick(Math.floor((Date.now() - started_at) / 1000));
        }
    }, 250);

    processor.onaudioprocess = (ev: AudioProcessingEvent) => {
        if (cancelled) return;
        const input = ev.inputBuffer.getChannelData(0);
        pcm_chunks.push(new Float32Array(input));
    };

    source.connect(processor);
    processor.connect(silent_gain);
    silent_gain.connect(ctx.destination);

    const cleanup = () => {
        window.clearInterval(timer_id);
        processor.disconnect();
        source.disconnect();
        silent_gain.disconnect();
        void ctx.close().catch(() => { });
        for (const track of stream.getTracks()) {
            track.stop();
        }
    };

    return {
        cancel() {
            if (cancelled) return;
            cancelled = true;
            pcm_chunks.length = 0;
            cleanup();
        },
        // eslint-disable-next-line @typescript-eslint/require-await
        async stop_and_get_file(): Promise<File | null> {
            cleanup();
            if (cancelled || pcm_chunks.length === 0) {
                return null;
            }
            const blob = encode_wav_mono_16bit(pcm_chunks, recorded_sample_rate);
            return new File([blob], `voice-note-${Date.now()}.wav`, { type: 'audio/wav' });
        },
    };
}
export async function start_voice_note_recording(
    audio_constraints: MediaTrackConstraints,
    on_tick?: (elapsed_seconds: number) => void,
): Promise<VoiceRecording> {
    const raw_stream = await navigator.mediaDevices.getUserMedia({
        audio: audio_constraints,
        video: false,
    });

    const pipeline = create_voice_audio_pipeline(raw_stream);
    const wrap_recording = (rec: VoiceRecording): VoiceRecording => ({
        cancel() {
            rec.cancel();
            pipeline.teardown();
            for (const track of raw_stream.getTracks()) {
                track.stop();
            }
        },
        async stop_and_get_file() {
            try {
                return await rec.stop_and_get_file();
            } finally {
                pipeline.teardown();
                for (const track of raw_stream.getTracks()) {
                    track.stop();
                }
            }
        },
    });

    const ogg_candidates = ['audio/ogg;codecs=opus', 'audio/ogg'];
    for (const candidate of ogg_candidates) {
        if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(candidate)) {
            return wrap_recording(start_ogg_recording(pipeline.stream, candidate, on_tick));
        }
    }

    return wrap_recording(await start_wav_recording(pipeline.stream, on_tick));
}
