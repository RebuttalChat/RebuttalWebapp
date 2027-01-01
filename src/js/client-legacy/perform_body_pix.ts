import { BodyPix, drawBokehEffect } from "@tensorflow-models/body-pix/dist";
import { RebuttalClientInternal } from "../types";

export async function perform_body_pix(this: RebuttalClientInternal, net: BodyPix, canvas: HTMLCanvasElement, video: HTMLVideoElement) {
    while (canvas && video && document.body.contains(canvas) && document.contains(video) && this.get_app().get_local_webcam_stream != null) {
        const segm = await net.segmentPerson(video);
        drawBokehEffect(
            canvas,
            video,
            segm,
            5,
            3,
            false
        );
    }
    console.log("Stopped blur thread");
};