---
title: DC Solver Digitize
sdk: docker
app_port: 7860
pinned: false
---

Private Hugging Face Space: `POST /api/digitize` for the Question Solver (upload a multiple-choice question paper and mark scheme, get the questions back).

- Body `{ "qpBase64", "msBase64" }`, reply identical to the old PC service. Header `X-Digitize-Secret` must equal the Space secret `DIGITIZE_SECRET`.
- A private Space also needs `Authorization: Bearer <HF token with read access to this Space>`.
- Uploaded PDFs are kept only in a temporary folder during the request. Nothing is stored or logged.
- Deploy or update: `python3 services/digitize-space/deploy.py` (copies `extract_mcq.py` from `prototypes/mcq-digitizer/`, so there is one source of truth).
