import { MediaContentRole } from "./types";


export function parse_video_content_by_mid(sdp: string): Map<string, MediaContentRole> {
    const map = new Map<string, MediaContentRole>();
    const sections = sdp.split(/\r?\nm=/);
    for (let i = 1; i < sections.length; i++) {
        const sec = sections[i];
        if (!sec.startsWith("video ")) continue;

        const mid_match = sec.match(/\r?\na=mid:([^\r\n]+)/);
        if (!mid_match) continue;
        const mid = mid_match[1].trim();

        const content_match = sec.match(/\r?\na=content:([^\r\n]+)/);
        const raw = content_match ? content_match[1].trim().toLowerCase() : "main";
        const role: MediaContentRole = raw === "slides" ? "slides" : "main";
        map.set(mid, role);
    }
    return map;
}

export function stamp_video_content_by_mid(sdp: string, roles_by_mid: Map<string, MediaContentRole>): string {
    const parts = sdp.split(/\r?\nm=/);
    for (let i = 1; i < parts.length; i++) {
        if (!parts[i].startsWith("video ")) continue;

        const mid_match = parts[i].match(/\r?\na=mid:([^\r\n]+)/);
        if (!mid_match) continue;
        const mid = mid_match[1].trim();
        const role = roles_by_mid.get(mid) ?? "main";

        parts[i] = parts[i].replace(/\r?\na=content:[^\r\n]+/g, "");
        parts[i] = parts[i].replace(/(\r?\na=mid:[^\r\n]+)/, `$1\r\na=content:${role}`);
    }
    return parts.join("\r\nm=");
}
