import { create_app } from "./app";
import { boot_app } from "./ui/bootstrap";

window.onload = () => {
    if (new URLSearchParams(window.location.search).get("ui") === "v2") {
        window.rebuttal_app = boot_app();
        return;
    }
    // Store on window to allow access from debug console
    window.rebuttal_app = create_app();
};
