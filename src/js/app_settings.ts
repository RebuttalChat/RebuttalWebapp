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
    };

    return settings;
}
