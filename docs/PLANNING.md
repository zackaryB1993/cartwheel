# Person selection: planning

Working notes for the Cartwheel take home. The brief is in
`Software_Engineer___Person_selection.pdf` in this directory.

Settled decisions and their reasoning are in `DECISIONS.md`. This file holds
what is still open, the architecture, and the build order.

Last updated: 2026-12-04

## Summary of what is settled

See `DECISIONS.md` for the reasoning.

- Two stages. Stage 1 is the single-frame flow and covers milestones 1 to 3.
  Stage 2 processes the whole video on the backend, as a background job that
  returns WebM with transparency.
- Uploads are limited to 10 MB.
- PNG, JPEG, and MP4 uploads. In stage 1 a video is reduced to one chosen
  frame in the browser.
- `frontend/`: Vite, React, TypeScript, onnxruntime-web, Tailwind CSS.
- Light theme in Cartwheel's colours (decision 16).
- `backend/`: Node, Fastify, TypeScript, sharp. Layered into routes, handlers,
  services, and repositories (decision 18).
- One mask per selected person, sent as a PNG the same size as the source
  image.
- The user chooses hard or soft edges.
- NMS and mask building are written in TypeScript. Only the main model file
  comes from the reference repo.

## Open

### Still to confirm

- What "options to choose from" means for the result: one combined cutout, one
  cutout per person, or both.

### Confirmed while building

- The model file is `yolov8n-seg.onnx` from the Hyuto reference repo, kept at
  `frontend/public/model/`. Its input is `images` (1 x 3 x 640 x 640) and its
  outputs are `output0` (1 x 116 x 8400) and `output1` (1 x 32 x 160 x 160).
- Thresholds are the reference repo's: score 0.25 and overlap 0.45.
- Licensing: the reference repo's code is MIT. The YOLOv8 weights come from
  Ultralytics, which publishes them under AGPL-3.0. Fine for a take home that
  names this model, and worth a line in the write-up.

## Architecture (stage 1)

```
Browser                                         Backend
-------                                         -------
upload (png / jpeg / mp4)
  -> image, or video frame captured to canvas
  -> letterbox to 640x640
  -> YOLOv8n-seg (onnxruntime-web)
  -> filter to person, NMS
  -> one mask per person, scaled to source size
  -> user selects people, picks hard or soft edges
  -> POST /api/cutout  ------------------------> decode image, apply EXIF rotation
       image + selected masks + edge choice      check mask sizes match
                                                 threshold masks if hard edges
                                                 combine masks, write alpha channel
  <- RGBA PNG  <-------------------------------- return PNG
  -> show result on a checkerboard, download
```

Notes:

- The Vite dev server proxies `/api` to the backend, so no CORS setup is needed
  in development.
- Phone photos carry EXIF rotation. Browsers apply it when drawing; image
  libraries on the server usually do not unless asked. The backend applies it
  before comparing sizes, otherwise masks land sideways on portrait photos.
- The backend rejects unsupported types and mismatched sizes with clear errors.

## Build order (stage 1)

1. Scaffold `frontend/` and `backend/`, with the dev proxy.
2. Upload and view: images directly, videos with a scrubber and a "use this
   frame" button.
3. Detection: run the model, keep people, build one mask per person.
4. Selection: tinted overlay per person, click to toggle, list with confidence
   scores, hard or soft edge control.
5. Backend: `POST /api/cutout`.
6. Result view with download.
7. Write-up in `README.md`.

## Stage 2: whole video

Started only after stage 1 works end to end. See decision 9.

Flow:

1. The user picks a frame and selects people, as in stage 1.
2. The browser sends the video, the time of the chosen frame, and the masks of
   the selected people in that frame.
3. The backend runs the model on every frame, matches the people it finds to
   the ones selected, cuts them out, and builds the output video.

Settled (see decisions 10 to 14):

- Jobs run in the background with an in-memory queue. The browser polls for
  progress.
- Tracking is detect on every frame, then match by box overlap.
- Output is WebM (VP9 with alpha).
- Uploads are limited to 10 MB, checked in the browser and enforced on the
  backend.
- Videos are saved to a local folder through a storage module that S3 can
  replace later.

Open questions, to be settled before stage 2 starts:

- A frame captured from a high resolution video and saved as PNG can be larger
  than 10 MB, even when the video itself is under the limit. Either send
  captured frames as high quality JPEG or give them a separate limit.
- What happens to a selected person when the tracker loses them partway
  through.
- Check that onnxruntime-node and ffmpeg run the pipeline at an acceptable
  speed on the sample clips.

## Testing

- Backend: unit tests for the compositing endpoint (one mask, several masks,
  hard and soft edges, size mismatch, rotated JPEG).
- Frontend: unit tests for NMS and mask building.
- Manual: full flow with a still image and with each sample video in
  `../assets`.

## Out of scope for now

Candidates for the "what I would do next" section of the write-up:

- Inference in a web worker so the UI stays responsive.
- Downscaling very large images before upload.
- Storage, retention, and scaling of the backend.
- More upload formats.

## Write-up checklist

The brief asks for:

- What is sent to the backend and why.
- The important choices and their tradeoffs.
- What to do next with more time.
- How the coding agent was used and how its output was checked.
