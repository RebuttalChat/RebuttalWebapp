import { type OverlayPosition } from "./overlay-types";
import { type AppSettings } from "./types";

function get_config<T extends string | number | boolean | null>(
    name: string,
    default_value: T
): T {
    const value = window.localStorage.getItem(name);
    if (value == null) {
        return default_value;
    }
    if (typeof default_value == "string") {
        return value as T;
    } else if (typeof default_value == "number") {
        return parseFloat(value) as T;
    } else if (typeof default_value == "boolean") {
        return (value == "true") as T;
    }
    return default_value;
}

function set_config(name: string, value: string | number | boolean | null) {
    if (value != null) {
        window.localStorage.setItem(name, value + "");
    } else {
        window.localStorage.removeItem(name);
    }
}

export function create_app_settings(): AppSettings {
    type AppSettingsInternal = AppSettings & {
        detect_talking: boolean;
        detect_talking_level: number;
        theme: string;
        sound_theme: string;
        font: string | null;
        sfx_volume: number;
        blur_user: boolean;
        hide_dupe: boolean;
        flip_user: boolean;
        webcam_device: string;
        audio_device: string;
        audio_echo_cancel: boolean;
        audio_noise_sup: boolean;
        overlay_position: OverlayPosition;
        overlay_theme: string;
        overlay_font: string;
        overlay_font_size: number;
        overlay_avatar_size: number;
        overlay_max_videos: number;
        overlay_show_own_video: boolean;
    };

    const sound_theme = get_config("soundtheme", "basic");
    const theme = get_config("theme", "bubblegum");
    const sfx_volume = get_config("sfxvolume", 0.5);
    const font = get_config("font", null);
    const detect_talking_level = get_config("voicetriggerlevel", 0.05);
    const detect_talking = get_config("voicetrigger", true);
    let blur_user = get_config("blurwebcam", false);
    const hide_dupe = get_config("hidedupename", false);
    const flip_user = get_config("flipuser", true);
    const webcam_device = get_config("cameradevice", "none");
    const audio_device = get_config("audiodevice", "none");
    const audio_echo_cancel = get_config("echocancel", true);
    const audio_noise_sup = get_config("noisesuppress", true);
    const overlay_position = get_config("overlay_position", "top-left") as import("./overlay-types").OverlayPosition;
    const overlay_theme = get_config("overlay_theme", "client");
    const overlay_font = get_config("overlay_font", "client");
    const overlay_font_size = get_config("overlay_font_size", 14);
    const overlay_avatar_size = get_config("overlay_avatar_size", 28);
    const overlay_max_videos = get_config("overlay_max_videos", 2);
    const overlay_show_own_video = get_config("overlay_show_own_video", false);

    blur_user = false;

    const settings: AppSettingsInternal = {
        detect_talking,
        detect_talking_level,
        blur_user,
        sfx_volume,
        hide_dupe,
        font: font,
        theme: theme,
        flip_user,
        sound_theme: sound_theme,
        webcam_device,
        audio_device,
        audio_echo_cancel,
        audio_noise_sup,
        overlay_position,
        overlay_theme,
        overlay_font,
        overlay_font_size,
        overlay_avatar_size,
        overlay_max_videos,
        overlay_show_own_video,
        get_detect_talking() {
            return this.detect_talking;
        },
        get_detect_talking_level() {
            return this.detect_talking_level;
        },
        get_theme() {
            return this.theme;
        },
        get_sound_theme() {
            return this.sound_theme;
        },
        get_font() {
            return this.font;
        },
        get_sfx_volume() {
            return this.sfx_volume;
        },
        get_blur_user() {
            return this.blur_user;
        },
        get_hide_duplicate_name() {
            return this.hide_dupe;
        },
        get_webcam_flip() {
            return this.flip_user;
        },
        get_camera_device() {
            return this.webcam_device;
        },
        get_audio_device() {
            return this.audio_device;
        },
        get_audio_echo_cancel() {
            return this.audio_echo_cancel;
        },
        get_audio_noise_suppress() {
            return this.audio_noise_sup;
        },
        set_detect_talking(talking: boolean) {
            this.detect_talking = talking;
            set_config("voicetrigger", talking);
        },
        set_detect_talking_level(level: number) {
            this.detect_talking_level = level;
            set_config("voicetriggerlevel", level);
        },
        set_theme(theme: string) {
            this.theme = theme;
            set_config("theme", theme);
        },
        set_sound_theme(theme: string) {
            this.sound_theme = theme;
            set_config("soundtheme", theme);
        },
        set_font(font: string) {
            this.font = font;
            set_config("font", font);
        },
        set_sfx_volume(vol: number) {
            this.sfx_volume = vol;
            set_config("sfxvolume", vol);
        },
        set_blur_user(blur: boolean) {
            this.blur_user = blur;
            set_config("blurwebcam", blur);
        },
        set_hide_duplicate_name(hide: boolean) {
            this.hide_dupe = hide;
            set_config("hidedupename", hide);
        },
        set_webcam_flip(flip: boolean) {
            this.flip_user = flip;
            set_config("flipuser", flip);
        },
        set_camera_device(dev: string) {
            this.webcam_device = dev;
            set_config("cameradevice", dev);
        },
        set_audio_device(dev: string) {
            this.audio_device = dev;
            set_config("audiodevice", dev);
        },
        set_audio_echo_cancel(cancel: boolean) {
            this.audio_echo_cancel = cancel;
            set_config("echocancel", cancel);
        },
        set_audio_noise_suppress(suppress: boolean) {
            this.audio_noise_sup = suppress;
            set_config("noisesuppress", suppress);
        },
        get_overlay_position() {
            return this.overlay_position;
        },
        set_overlay_position(pos) {
            this.overlay_position = pos;
            set_config("overlay_position", pos);
        },
        get_overlay_theme() {
            return this.overlay_theme;
        },
        set_overlay_theme(theme: string) {
            this.overlay_theme = theme;
            set_config("overlay_theme", theme);
        },
        get_overlay_font() {
            return this.overlay_font;
        },
        set_overlay_font(font: string) {
            this.overlay_font = font;
            set_config("overlay_font", font);
        },
        get_overlay_font_size() {
            return this.overlay_font_size;
        },
        set_overlay_font_size(size: number) {
            this.overlay_font_size = size;
            set_config("overlay_font_size", size);
        },
        get_overlay_avatar_size() {
            return this.overlay_avatar_size;
        },
        set_overlay_avatar_size(size: number) {
            this.overlay_avatar_size = size;
            set_config("overlay_avatar_size", size);
        },
        get_overlay_max_videos() {
            return this.overlay_max_videos;
        },
        set_overlay_max_videos(max: number) {
            this.overlay_max_videos = max;
            set_config("overlay_max_videos", max);
        },
        get_overlay_show_own_video() {
            return this.overlay_show_own_video;
        },
        set_overlay_show_own_video(show: boolean) {
            this.overlay_show_own_video = show;
            set_config("overlay_show_own_video", show);
        },
    };


    return settings;
}
