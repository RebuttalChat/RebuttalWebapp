import { v4 as uuidv4 } from 'uuid';
import type { ConnUUID, v0_shared_device } from 'rebuttal-protocol/iface/v0/shared.iface';
import type { UserUUID, v1_reacts } from 'rebuttal-protocol/iface/v1/shared.iface';

export function detect_device_descriptor(is_electron: boolean): v0_shared_device {
    const ua = navigator.userAgent || '';
    let os = 'Unknown';
    if (/Windows/i.test(ua)) os = 'Windows';
    else if (/Mac OS X|Macintosh/i.test(ua)) os = 'macOS';
    else if (/Android/i.test(ua)) os = 'Android';
    else if (/iPhone|iPad|iPod/i.test(ua)) os = 'iOS';
    else if (/Linux/i.test(ua)) os = 'Linux';

    const type: 'desktop' | 'mobile' | 'other' = is_electron
        ? 'desktop'
        : (/Android|iPhone|iPad|iPod|Mobile/i.test(ua) ? 'mobile' : 'other');

    return {
        os,
        client: is_electron ? 'Rebuttal Desktop' : 'Rebuttal WebApp',
        type,
    };
}

export function load_or_create_conn_uuid(origin: string, provided?: ConnUUID): ConnUUID {
    if (provided) {
        return provided;
    }
    const key = `rebuttal_conn_uuid_${origin}`;
    try {
        const existing = window.localStorage.getItem(key);
        if (existing) {
            return existing;
        }
        const generated = uuidv4();
        window.localStorage.setItem(key, generated);
        return generated;
    } catch {
        return uuidv4();
    }
}

export function summarize_top_reacts(
    reacts: v1_reacts,
    limit = 5,
): { emoji: string; count: number; users: UserUUID[] }[] {
    const grouped = new Map<string, UserUUID[]>();
    for (const [user_id, emoji] of Object.entries(reacts)) {
        if (!emoji) continue;
        const users = grouped.get(emoji) ?? [];
        users.push(user_id);
        grouped.set(emoji, users);
    }
    return [...grouped.entries()]
        .map(([emoji, users]) => ({ emoji, count: users.length, users }))
        .sort((a, b) => b.count - a.count)
        .slice(0, limit);
}

export function resolve_asset_url(hostname: URL, is_electron: boolean, asset_path: string): string {
    if (!asset_path) return '';
    if (/^(https?:|data:|blob:)/i.test(asset_path)) return asset_path;
    const normalized = asset_path.startsWith('/') ? asset_path : `/${asset_path}`;
    if (is_electron && hostname) {
        const proto = hostname.protocol === 'wss:' ? 'https:' : 'http:';
        return `${proto}//${hostname.host}${normalized}`;
    }
    return normalized;
}
