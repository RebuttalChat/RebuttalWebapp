import { PeerUUID } from "rebuttal-protocol/iface/v1/shared.iface";
import { RebuttalClientInternal } from "../types";
import { stamp_video_content_by_mid } from "../sdp_content";

export function create_peer_connection(this: RebuttalClientInternal, peer_id: PeerUUID): void {
    if (!this.peer_id) {
        throw new Error("Cannot create peers without knowing our Peer ID");
    }
    const peer = this.peer_connection.get(peer_id);
    if (this.peer_is_me(peer_id)) {
        throw new Error("That's us.");
    }
    if (peer != undefined) {
        return;
    }
    const pc = new RTCPeerConnection({
        bundlePolicy: 'max-bundle',
        iceServers: [
            {
                urls: [
                    "stun:stun1.l.google.com:19302",
                    "stun:stun4.l.google.com:19302",
                ],
            }
        ]
    });
    this.local_video_transceivers.set(peer_id, {});

    pc.onicecandidate = (event) => {
        console.log("onicecandidate");
        if (event.candidate && event.candidate.candidate) {
            this.send.peer_video(event.candidate.toJSON(), peer_id);
        }
    };
    pc.ontrack = (event) => {
        console.log("ontrack");
        const ele = <HTMLVideoElement>document.getElementById(this.connection_id + '-video-' + peer_id);
        const ele2 = <HTMLVideoElement>document.getElementById(this.connection_id + '-live-' + peer_id);

        if (event.track.kind === 'audio') {
            let webcam_stream = this.webcam_streams.get(peer_id);
            if (!webcam_stream) {
                webcam_stream = new MediaStream();
                this.webcam_streams.set(peer_id, webcam_stream);
            }
            if (!webcam_stream.getAudioTracks().includes(event.track)) {
                webcam_stream.addTrack(event.track);
            }
            if (ele && ele.srcObject !== webcam_stream) {
                ele.srcObject = webcam_stream;
            }
            return;
        }

        if (event.track.kind === 'video') {
            const mid = event.transceiver?.mid ?? "";
            const role = this.remote_video_roles.get(peer_id)?.get(mid) ?? "main";

            if (role === "slides") {
                const live_stream = new MediaStream([event.track]);
                this.live_streams.set(peer_id, live_stream);
                if (ele2) {
                    ele2.srcObject = live_stream;
                }
            } else {
                let webcam_stream = this.webcam_streams.get(peer_id);
                if (!webcam_stream) {
                    webcam_stream = new MediaStream();
                    this.webcam_streams.set(peer_id, webcam_stream);
                }
                for (const old of webcam_stream.getVideoTracks()) {
                    webcam_stream.removeTrack(old);
                }
                webcam_stream.addTrack(event.track);
                if (ele) {
                    ele.srcObject = webcam_stream;
                }
            }
            this.populate_room();
        }
    };

    pc.oniceconnectionstatechange = () => {
        console.log("oniceconnectionstatechange");
        const current = this.peer_connection.get(peer_id);
        if (!current) return;
        if (current.iceConnectionState === 'failed') {
            this.restart_stream(peer_id);
        } else if (current.iceConnectionState === 'connected' || current.iceConnectionState === 'completed') {
            void this.replace_peer_media(peer_id);
        }
        this.update_connection_overlay(peer_id, current);
    };

    pc.onconnectionstatechange = () => {
        console.log("onconnectionstatechange");
        if (pc.connectionState === 'failed') {
            this.restart_stream(peer_id);
        }
        this.update_connection_overlay(peer_id, pc);
    };

    pc.onnegotiationneeded = () => {
        if (pc.signalingState !== "stable") {
            return;
        }
        console.log("onnegotiationneeded ");
        if (this.peer_id && this.peer_id < peer_id) {
            return;
        }
        pc.createOffer()
            .then((offer) => pc.setLocalDescription(offer))
            .then(() => {
                if (!pc.localDescription?.sdp) return;
                const tagged_sdp = stamp_video_content_by_mid(
                    pc.localDescription.sdp,
                    this.get_local_video_roles_by_mid(peer_id, pc)
                );
                this.send.peer_video({ type: "offer", sdp: tagged_sdp }, peer_id);
            })
            .catch((e) => console.log("Failed to offer call " + e));
    };

    this.peer_connection.set(peer_id, pc);

    if (this.peer_id > peer_id) {
        pc.addTransceiver("audio", { direction: "sendrecv" });
        const main_tr = pc.addTransceiver("video", { direction: "sendrecv" });
        this.local_video_transceivers.set(peer_id, { main: main_tr });
        void this.replace_peer_media(peer_id);
    }
};