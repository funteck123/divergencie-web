# TKT-0559: recording titles follow the teacher's board name (11 Dec 2026)

Owner rule: the class name the teacher wrote on the board in the video is the ground truth. If the teacher edits it a few minutes into the class, the later name wins. Put the subject code first (AS classes 9701AS style, A2 classes 9701A2 style).

## Done (23 of 24 recordings)
- 18 recordings that have a row in `data/youtube/video_dataset.*` carry the name in the column `teacherTitle`. `scripts/ops/recordings_import.py` uses it as the library title; `scripts/ops/youtube_rename.py` renames the YouTube video to it (needs a Google token with the `youtube.force-ssl` scope: run `google-reauth.mjs --save`).
- 5 older 2022 videos are not in the dataset, so they were renamed on YouTube and in the library directly (YouTube read back 5 of 5, library read back 5 of 5):
  - h6fGe8dhRCg: `0417 Spreadsheets Revision 1 - 27102022`
  - viYklH2crD0: `0510 ESL Note-making 1 - 16102022`
  - 9vVvCgUq4ck: `0580_s22_qp42 discussion` (the board name is the same in 12 frames across the whole video, and the video shows no date, so none was added)
  - nGcEhJvS6HA: `0620 Chemistry acids and bases @12062022`
  - f4kYkAlSsOg: `0620 Periodic Table 1 - 27102022` (the video has no class name; name and date taken from the Drive board note of the same date)

## Left as it is on purpose (owner, 11 Dec 2026)
- beoiGrYn2LU, a 1-minute video of 24 Oct 2022 (old title: "Angle properties revision 2: introduction | IGCSE Maths | DivergenCIE Coaching"). The video has no class name, only a Maths textbook page. The Drive board note of that date is `Angle Properties and Circle Theorem Revision - 24102022`, but the owner said to ignore this row. Do not rename it unless the owner asks.

## Traps
- A rename call can read back the old title for up to 20 seconds. Re-read before calling it a mismatch.
- The rename and the library upsert for videos outside the dataset need the old record fetched from `/api/recordings`, the `Title` changed, and the record posted back (upsert by YouTubeId). A backup of the library before this change is `backups/recordings-20261211-before-C.json`.
