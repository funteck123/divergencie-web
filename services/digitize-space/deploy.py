#!/usr/bin/env python3
"""Create or update the private Space. Uploads exactly the files listed in FILES, nothing else. Reads HF_TOKEN (write) and DIGITIZE_SECRET
from .env.local; a missing DIGITIZE_SECRET is generated and appended there. Neither value is ever printed. --list shows the files only."""
import os, re, secrets, sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
HERE = os.path.dirname(os.path.abspath(__file__))
REPO = "Funteck123/dc-solver-digitize"
FILES = {"README.md": os.path.join(HERE, "README.md"), "Dockerfile": os.path.join(HERE, "Dockerfile"), "requirements.txt": os.path.join(HERE, "requirements.txt"),
         "app.py": os.path.join(HERE, "app.py"), "extract_mcq.py": os.path.join(ROOT, "prototypes", "mcq-digitizer", "extract_mcq.py")}


def load_env():
    env = {}
    for line in open(os.path.join(ROOT, ".env.local")):
        m = re.match(r"^([A-Z0-9_]+)=(.*)$", line.strip())
        if m: env[m.group(1)] = m.group(2).strip().strip('"').strip("'")
    return env


def main():
    for name, path in FILES.items(): print(f"  {name}  <- {os.path.relpath(path, ROOT)}  ({os.path.getsize(path)} bytes)")
    if "--list" in sys.argv: return
    from huggingface_hub import HfApi, CommitOperationAdd
    env = load_env()
    secret = env.get("DIGITIZE_SECRET")
    if not secret:
        secret = secrets.token_urlsafe(32)
        path = os.path.join(ROOT, ".env.local")
        tail = open(path, "rb").read()[-1:]
        with open(path, "a") as f: f.write(("" if tail in (b"", b"\n") else "\n") + f"DIGITIZE_SECRET={secret}\n")
        print("DIGITIZE_SECRET generated and saved in .env.local")
    api = HfApi(token=env["HF_TOKEN"])
    api.create_repo(REPO, repo_type="space", space_sdk="docker", private=True, exist_ok=True)
    info = api.repo_info(REPO, repo_type="space")
    if not info.private: raise SystemExit("the Space is not private; stopping")
    api.add_space_secret(REPO, "DIGITIZE_SECRET", secret)
    api.create_commit(REPO, [CommitOperationAdd(path_in_repo=n, path_or_fileobj=p) for n, p in FILES.items()], repo_type="space", commit_message="digitize service")
    rt = api.get_space_runtime(REPO)
    print("uploaded; stage", rt.stage, "hardware", rt.hardware, "requested", rt.requested_hardware)


if __name__ == "__main__":
    main()
