import { parser } from '../src/js/parser';
import { describe, expect, it } from '@jest/globals';

describe('parser', () => {

    it('parses nothing', () => {
        expect.assertions(1);
        expect(parser.parse("A value").innerHTML).toBe(
            "<span class=\"parsed-message-segment\">A value</span>");
    });
    it('parses single tab in text', () => {
        expect.assertions(1);
        expect(parser.parse("A *bold* text").innerHTML).toBe(
            "<span class=\"parsed-message-segment\">A </span><span class=\"parsed-message-segment bold\">bold</span><span class=\"parsed-message-segment\"> text</span>"
        );
    });
    it('parses two of the same tags', () => {
        expect.assertions(1);
        expect(parser.parse("*A* bold *thing* too").innerHTML).toBe(
            "<span class=\"parsed-message-segment bold\">A</span><span class=\"parsed-message-segment\"> bold </span><span class=\"parsed-message-segment bold\">thing</span><span class=\"parsed-message-segment\"> too</span>"
        )
    });
    it('parses two nested different tags', () => {
        expect.assertions(1);
        expect(parser.parse("*_thing_*").innerHTML).toBe(
            "<span class=\"parsed-message-segment bold italic\">thing</span>"
        );
    });
    it('parses different tags nested inside one', () => {
        expect.assertions(1);
        expect(parser.parse("*_this_ +is+ -not- ~sparta~*").innerHTML).toBe(
            "<span class=\"parsed-message-segment bold italic\">this</span><span class=\"parsed-message-segment bold\"> </span><span class=\"parsed-message-segment bold larger\">is</span><span class=\"parsed-message-segment bold\"> </span><span class=\"parsed-message-segment bold smaller\">not</span><span class=\"parsed-message-segment bold\"> </span><span class=\"parsed-message-segment bold strikethrough\">sparta</span>"
        );
    });
    it('parses tags that aren\'t tags', () => {
        expect.assertions(1);
        expect(parser.parse("minitruth says 1 + 1 = 3. Except now 2 - 1 = 21").innerHTML).toBe(
            "<span class=\"parsed-message-segment\">minitruth says 1 + 1 = 3. Except now 2 - 1 = 21</span>"
        );
    });
    it('skips parsing an empty tag at start', () => {
        expect.assertions(1);
        expect(parser.parse("** double asterisk").innerHTML).toBe(
            "<span class=\"parsed-message-segment\">** double asterisk</span>"
        );
    });
    it('skips parsing an empty tag at end', () => {
        expect.assertions(1);
        expect(parser.parse("double asterisk **").innerHTML).toBe(
            "<span class=\"parsed-message-segment\">double asterisk **</span>"
        );
    });
    it('skips parsing an empty tag in text', () => {
        expect.assertions(1);
        expect(parser.parse("double ** asterisk").innerHTML).toBe(
            "<span class=\"parsed-message-segment\">double ** asterisk</span>"
        );
    });
});
