#!/usr/bin/env python3
"""TKT-0559: renames uploaded class recordings on YouTube to the class name the teacher wrote on the board (dataset column teacherTitle).

Needs a Google token that includes the YouTube scope "youtube.force-ssl" (node --env-file=.env.local scripts/ops/google-reauth.mjs --save). Only the title changes: the description, tags and
category are sent back exactly as YouTube holds them. A row whose title already equals teacherTitle is skipped; a rerun does nothing twice.

  python3 scripts/ops/youtube_rename.py [--dry-run]        (needs the environment of .env.local: set -a; . ./.env.local; set +a)
"""
import csv, json, os, sys, urllib.parse, urllib.request

API = "https://www.googleapis.com/youtube/v3/videos"

def token():
    d = urllib.parse.urlencode({"client_id": os.environ["GOOGLE_OAUTH_CLIENT_ID"], "client_secret": os.environ["GOOGLE_OAUTH_CLIENT_SECRET"], "refresh_token": os.environ["GOOGLE_OAUTH_REFRESH_TOKEN"], "grant_type": "refresh_token"}).encode()
    r = json.load(urllib.request.urlopen(urllib.request.Request("https://oauth2.googleapis.com/token", data=d), timeout=30))
    return r["access_token"], r.get("scope", "")

def call(url, tk, body=None, method="GET"):
    req = urllib.request.Request(url, data=json.dumps(body).encode() if body is not None else None, method=method, headers={"Authorization": "Bearer " + tk, "Content-Type": "application/json"})
    return json.load(urllib.request.urlopen(req, timeout=60))

def main():
    dry = "--dry-run" in sys.argv
    rows = [r for r in csv.DictReader(open("data/youtube/video_dataset.csv", newline="", encoding="utf8")) if r.get("youtubeId") and r.get("teacherTitle")]
    tk, scope = token()
    print(f"{len(rows)} videos have a teacher title; token scope has force-ssl: {'youtube.force-ssl' in scope or scope.endswith('/youtube')}")
    done = 0
    for r in rows:
        vid, new = r["youtubeId"], r["teacherTitle"].strip()
        if len(new) > 100: print("TOO LONG", vid, new); continue
        try: item = call(f"{API}?part=snippet&id={vid}", tk)["items"][0]
        except Exception as e: print("CANNOT READ", vid, str(e)[:80]); continue
        sn = item["snippet"]
        if sn["title"] == new: print("already", vid); continue
        print(("would rename" if dry else "renaming"), vid, "|", sn["title"], "->", new)
        if dry: continue
        body = {"id": vid, "snippet": {"title": new, "description": sn.get("description", ""), "categoryId": sn["categoryId"], **({"tags": sn["tags"]} if sn.get("tags") else {})}}
        call(f"{API}?part=snippet", tk, body, "PUT")
        back = call(f"{API}?part=snippet&id={vid}", tk)["items"][0]["snippet"]["title"]
        print("   read back:", "OK" if back == new else "MISMATCH " + back); done += back == new
    print("renamed and verified:", done)

if __name__ == "__main__":
    main()
