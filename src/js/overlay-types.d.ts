export type OverlayPosition =
    | "top-left"
    | "mid-left"
    | "bottom-left"
    | "top-right"
    | "mid-right"
    | "bottom-right";

export interface OverlayThemePayload {
    font_family?: string | null;
    bg_color: string;
    text_color: string;
    talking_color: string;
    rounded: boolean;
}

export interface OverlayConfigPayload {
    position: OverlayPosition;
    font_size: number;
    avatar_size: number;
    max_videos: number;
    show_own_video: boolean;
}

export interface OverlayPeerPayload {
    peer_id: string;
    name: string;
    avatar_url?: string;
    talking: boolean;
    muted: boolean;
    deafened: boolean;
    webcam: boolean;
    livestream: boolean;
    watching_me: boolean;
}

export interface OverlayUpdatePayload {
    in_voice: boolean;
    peers: OverlayPeerPayload[];
    theme?: OverlayThemePayload;
    config?: OverlayConfigPayload;
}

export interface OverlayVideoFramePayload {
    peer_id: string;
    active: boolean;
    width?: number;
    height?: number;
    rgba?: Uint8Array;
}

