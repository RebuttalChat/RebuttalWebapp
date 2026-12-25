import { RebuttalClientInternal } from "../types";

export function get_context_menu_permissions(this: RebuttalClientInternal): string[] {
    const perms = new Set<string>();
    for (const items of this.context_menus.values()) {
        for (const item of items) {
            if (item.permission_required && item.permission_required.length > 0) {
                perms.add(item.permission_required);
            }
        }
    }
    return [...perms];
};