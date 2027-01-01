import { v1_shared_upload } from "rebuttal-protocol/iface/v1/shared.iface";
import { RebuttalClientInternal } from "../types";

export async function upload_file(this: RebuttalClientInternal, file: File | Blob, file_name?: string): Promise<v1_shared_upload> {
    this.active_upload_count++;
    this.update_pending_indicator();
    try {
        const resolved_name = file_name || (file instanceof File ? file.name : "upload");
        const user_id = this.get_user_uuid() ?? "";
        const encoded_pass = btoa(
            Array.from(new TextEncoder().encode(this.password ?? ""), (b) => String.fromCharCode(b)).join(""),
        );

        let upload_url = "/upload";
        if (this.get_app().is_running_in_electron() && this.hostname) {
            const base = new URL(this.hostname.href);
            base.protocol = "https:";
            base.pathname = "/upload";
            base.search = "";
            upload_url = base.toString();
        }

        const form = new FormData();
        form.append("file", file, resolved_name);

        const res = await fetch(upload_url, {
            method: "POST",
            headers: {
                "X-User-Id": user_id,
                "X-Conn-Id": this.session_conn_uuid,
                "X-Password": encoded_pass,
            },
            body: form,
        });
        if (!res.ok) {
            const detail = await res.text().catch(() => '');
            throw new Error(`Upload failed (${res.status}): ${detail}`);
        }
        return (await res.json()) as v1_shared_upload;
    } finally {
        this.active_upload_count = Math.max(0, this.active_upload_count - 1);
        this.update_pending_indicator();
    }
};