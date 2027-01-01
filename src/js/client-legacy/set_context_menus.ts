import { v1_shared_context_menu_collection } from "rebuttal-protocol/iface/v1/shared.iface";
import { RebuttalClientInternal } from "../types";

export function set_context_menus(this: RebuttalClientInternal, new_menus: v1_shared_context_menu_collection): void {
    this.context_menus.clear();
    this.context_menus.set('user', new_menus.user ?? []);
    this.context_menus.set('text_room', new_menus.text_room ?? []);
    this.context_menus.set('voice_room', new_menus.voice_room ?? []);
    this.context_menus.set('private_text_room', new_menus.private_text_room ?? []);
    this.context_menus.set('private_voice_room', new_menus.private_voice_room ?? []);
    this.context_menus.set('message', new_menus.message ?? []);
};