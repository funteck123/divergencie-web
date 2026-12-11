import { describe, expect, it } from "vitest";
import { wrapText } from "./paint";

const measure = (s: string) => s.length * 10; // every character 10 px wide

describe("wrapText", () => {
  it("keeps short text on one line", () => {
    expect(wrapText("hello world", 200, measure)).toEqual(["hello world"]);
  });
  it("breaks between words when the line is full", () => {
    expect(wrapText("one two three four", 90, measure)).toEqual(["one two", "three", "four"]);
  });
  it("always breaks at a newline and keeps empty lines", () => {
    expect(wrapText("a\n\nb", 200, measure)).toEqual(["a", "", "b"]);
  });
  it("cuts a word that is wider than the line", () => {
    expect(wrapText("abcdefghij", 40, measure)).toEqual(["abcd", "efgh", "ij"]);
  });
  it("gives one empty line for empty text", () => {
    expect(wrapText("", 100, measure)).toEqual([""]);
  });
});
