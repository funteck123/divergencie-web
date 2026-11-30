import { describe, expect, it } from "vitest";
import { byChapter, joinRecordings, totalsOf, type DatasetRow } from "./adminLogic";

const d = (o: Partial<DatasetRow>): DatasetRow => ({ key: "k", title: "t", curriculum: "IGCSE", subject: "Physics", code: "0625", component: "", chapterNo: "1", chapter: "Motion, forces and energy", date: "", batch: "", instructor: "", category: "class", youtubeId: "", hold: "", duplicate: false, processed: false, ready: false, ...o });
const lib = (id: string, hidden = false, chapter = "Motion forces and energy") => ({ RecordingID: id, YouTubeId: id, Title: id, Level: "IGCSE", Subject: "Physics", SubjectCode: "0625", ChapterNo: 0, ChapterName: chapter, Date: "", Batch: "", DurationMin: 1, Hidden: hidden });

describe("recording catalogue for Management", () => {
  const rows = joinRecordings([d({ key: "a", youtubeId: "yt-a", processed: true }), d({ key: "b" }), d({ key: "c", duplicate: true, processed: true }), d({ key: "e", chapter: "" })], [lib("yt-a"), lib("yt-old", true)]);
  it("joins the catalogue with the portal and keeps older channel videos", () => {
    expect(rows.map((r) => [r.key, r.portal, r.source])).toEqual([["a", "Visible", "Catalogue"], ["b", "Not in portal", "Catalogue"], ["c", "Not in portal", "Catalogue"], ["e", "Not in portal", "Catalogue"], ["lib-yt-old", "Hidden", "Older channel video"]]);
  });
  it("counts a duplicate once and an unmapped recording as unmapped", () => {
    expect(totalsOf(rows)).toEqual({ recordings: 5, unique: 4, mapped: 3, processed: 1, onYouTube: 2, inPortal: 2, visible: 1, hidden: 1 });
  });
  it("gives one line per chapter, whatever its spelling", () => {
    const c = byChapter(rows);
    expect(c.map((x) => [x.chapter, x.recordings, x.onYouTube, x.visible])).toEqual([["Motion, forces and energy", 3, 2, 1], ["(not set)", 1, 0, 0]]);
  });
});
