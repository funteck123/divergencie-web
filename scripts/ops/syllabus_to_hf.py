#!/usr/bin/env python3
"""Copy the Syllabus Viewer's text (database.json) and pictures to the private dataset the website reads (lib/syllabusStore.js).

Run after build_database.py changes the data:  python3 scripts/ops/syllabus_to_hf.py
Needs HF_TOKEN (write) in .env.local and the huggingface_hub package.
"""
import re
from pathlib import Path

from huggingface_hub import HfApi

ROOT = Path(__file__).resolve().parents[2]
REPO = "Funteck123/dc-solver-pictures"

token = re.search(r'^HF_TOKEN=["\']?([^"\'\n]+)', (ROOT / ".env.local").read_text(), re.M).group(1)
api = HfApi(token=token)
assert api.dataset_info(REPO).private, "the dataset must stay private"
api.upload_folder(repo_id=REPO, repo_type="dataset", folder_path=str(ROOT / "data" / "syllabus-digitizer"), path_in_repo="syllabus",
                  allow_patterns=["database.json", "images/**/*.png"], commit_message="Syllabus Viewer text and pictures")
print("uploaded")
