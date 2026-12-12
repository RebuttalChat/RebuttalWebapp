import { create_app } from "../src/js/app";
import { type RebuttalApp } from "../src/js/types";
import { describe, expect, it } from '@jest/globals';
const rebuttal_app: RebuttalApp = create_app(true);


describe("app and client reconstitute HTML correct", () => {
    it("accepts a simple HTML entity", () => {
        expect.assertions(1);
        expect(rebuttal_app.reconstitute("<br>", {}).outerHTML).toBe("<br>");
    });

    it("accepts elements with classes", () => {
        expect.assertions(1);
        expect(rebuttal_app.reconstitute("<img srg='here.png' class='none'>", {}).outerHTML).toBe("<img srg=\"here.png\" class=\"none\">");
    });

    it("generates element when needed", () => {
        expect.assertions(1);
        expect(rebuttal_app.get_or_reconstitute('image', "<img id='image' src='test.png'>", {}).outerHTML).toBe("<img id=\"image\" src=\"test.png\">");
    });

    it("returns existing element when found in DOM", () => {
        expect.assertions(1);
        const div = document.createElement("div");
        div.id = "image";
        document.getElementsByTagName("body")[0].appendChild(div);
        expect(rebuttal_app.get_or_reconstitute('image', "<img id='image' src='test.png'>", {}).outerHTML).toBe("<div id=\"image\"></div>");
    });

    it("feeds values in to constructed element", () => {
        expect.assertions(1);
        expect(rebuttal_app.reconstitute('<{{tag}} id=\'{{id}}\' class=\'{{id}}\'>', { tag: 'img', id: 'alsoimg' }).outerHTML).toBe("<img id=\"alsoimg\" class=\"alsoimg\">");
    });
    it("populates theme automatically", () => {
        expect.assertions(1);
        expect(rebuttal_app.reconstitute("<img src='{{theme}}' id='{{theme}}' class='{{theme}}'>", {}).outerHTML).toBe("<img src=\"bubblegum\" id=\"bubblegum\" class=\"bubblegum\">");
    })
    it("chokes on bad html", () => {
        expect.assertions(1);
        expect(() => { rebuttal_app.reconstitute("<This isn't html.", {}) }).toThrow("Invalid reconstitution of HTML");
    })
})
