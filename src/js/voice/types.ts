import type { PeerUUID, RoomUUID } from '../../../protocol/iface/v1/shared.iface';
import { ProfileUUID } from '../app/types';
import type { EventSource } from '../core/emitter';

export type MediaContentRole = 'main' | 'slides';

export type VoiceRouting = 'p2p' | 'sfu';

export interface RemoteDeviceState {
    webcam: boolean;
    audio: boolean;
    livestream: string | null;
    talking: boolean;
}

export type VideoPayload =
    | RTCIceCandidateInit
    | RTCSessionDescriptionInit
    | { renegotiate: MediaContentRole }
    | 'stream_on'
    | 'stream_off';

export interface ActiveVoiceSession {
    profile_id: ProfileUUID;
    room_id: RoomUUID;
    self_peer_id: PeerUUID;
    routing: VoiceRouting;
    is_stage: boolean;
    focused_peers: ReadonlySet<PeerUUID>;
    room_peers: ReadonlySet<PeerUUID>;
}

export interface LocalDeviceState {
    mic: boolean;
    webcam: boolean;
    livestream: boolean;
    livestream_audio: boolean;
    available_mic: boolean;
    available_webcam: boolean;
    webcam_stream: MediaStream | null;
    blurred_webcam_stream: MediaStream | null;
    filtered_stream: MediaStream | null;
    live_stream: MediaStream | null;
}

export interface PeerVoiceSnapshot {
    peer_id: PeerUUID;
    device_state: RemoteDeviceState;
    webcam_stream: MediaStream | null;
    live_stream: MediaStream | null;
    i_am_watching: boolean;
    watching_me: boolean;
    ice_state: RTCIceConnectionState | 'closed';
    conn_state: RTCPeerConnectionState | 'closed';
}

export interface VoiceDeviceSettings {
    detect_talking: boolean;
    camera_device: string;
    audio_device: string;
    audio_echo_cancel: boolean;
    audio_noise_suppress: boolean;
}

export interface VoiceSignalSink {
    send_peer_video(profile_id: ProfileUUID, to: PeerUUID, payload: VideoPayload): void;
    send_device_state(profile_id: ProfileUUID, state: Partial<RemoteDeviceState>): void;
}

export interface MediaHardwareAdapter {
    get_user_media(constraints: MediaStreamConstraints): Promise<MediaStream>;
    get_display_media(constraints: DisplayMediaStreamOptions): Promise<MediaStream>;
    create_peer_connection(config: RTCConfiguration): RTCPeerConnection;
    enumerate_devices?(): Promise<Array<{ kind: string; deviceId?: string; label?: string }>>;
    create_filtered_stream?(raw_stream: MediaStream): MediaStream;
    create_media_stream?(tracks?: MediaStreamTrack[]): MediaStream;
}

export interface VoiceEngineDeps {
    hardware: MediaHardwareAdapter;
    signal_sink: VoiceSignalSink;
    get_device_settings: () => {
        detect_talking: boolean;
        blur_user: boolean;
        camera_device: string;
        audio_device: string;
        audio_echo_cancel: boolean;
        audio_noise_suppress: boolean;
    };
    create_filtered_audio?: (stream: MediaStream) => MediaStream;
    ice_servers?: RTCIceServer[];
}


export type VoiceAction =
    | {
        type: 'VOICE_SESSION_STARTED';
        profile_id: ProfileUUID;
        room_id: RoomUUID;
        self_peer_id: PeerUUID;
        routing: VoiceRouting;
        is_stage: boolean;
        focused_peers: PeerUUID[];
        room_peers: PeerUUID[];
    }
    | { type: 'VOICE_SESSION_ENDED'; profile_id: ProfileUUID }
    | {
        type: 'VOICE_ROOM_PEERS_UPDATED';
        profile_id: ProfileUUID;
        room_peers: PeerUUID[];
        focused_peers: PeerUUID[];
    }
    | {
        type: 'VOICE_SIGNAL_RECEIVED';
        profile_id: ProfileUUID;
        from: PeerUUID;
        to: PeerUUID;
        payload: VideoPayload;
    }
    | {
        type: 'VOICE_REMOTE_DEVICE_STATE';
        profile_id: ProfileUUID;
        peer_id: PeerUUID;
        state: RemoteDeviceState;
    }
    | { type: 'VOICE_PEER_LEFT'; profile_id: ProfileUUID; peer_id: PeerUUID }
    | { type: 'VOICE_REFRESH_DEVICES' }
    | { type: 'VOICE_TOGGLE_MIC' }
    | { type: 'VOICE_TOGGLE_WEBCAM' }
    | { type: 'VOICE_TOGGLE_LIVESTREAM' }
    | { type: 'VOICE_TOGGLE_LIVESTREAM_AUDIO' }
    | { type: 'VOICE_SET_WATCHING'; peer_id: PeerUUID; watching: boolean }
    | { type: 'VOICE_HANG_UP' }
    | { type: 'VOICE_STOP_ALL_DEVICES' }
    | { type: 'VOICE_REFRESH_DEVICE_AVAILABILITY' }
    | { type: 'VOICE_REFRESH_MEDIA' };

export type VoiceEventMap = {
    'voice:session_changed': { session: ActiveVoiceSession | null };
    'voice:local_devices_changed': LocalDeviceState;
    'voice:peer_stream_changed': {
        profile_id: ProfileUUID;
        peer_id: PeerUUID;
        role: MediaContentRole;
        stream: MediaStream | null;
    };
    'voice:peer_connection_changed': {
        profile_id: ProfileUUID;
        peer_id: PeerUUID;
        ice_state: RTCIceConnectionState | 'closed';
        conn_state: RTCPeerConnectionState | 'closed';
    };
    'voice:watching_changed': {
        profile_id: ProfileUUID;
        peer_id: PeerUUID;
        i_am_watching: boolean;
        watching_me: boolean;
    };
    'voice:remote_device_changed': {
        profile_id: ProfileUUID;
        peer_id: PeerUUID;
        state: RemoteDeviceState;
    };
    'voice:error': { message: string; cause?: unknown };
};

export interface VoiceEngine extends EventSource<VoiceEventMap> {
    dispatch(action: VoiceAction): Promise<void>;
    get_session(): ActiveVoiceSession | null;
    get_local_devices(): LocalDeviceState;
    get_peer(peer_id: PeerUUID): PeerVoiceSnapshot | null;
    get_all_peers(): PeerVoiceSnapshot[];
    is_watching(peer_id: PeerUUID): boolean;
    is_watching_me(peer_id: PeerUUID): boolean;
    dispose(): void;
}
