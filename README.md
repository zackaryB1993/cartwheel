# Person Select

A small app for choosing people in a picture. Upload an image or a video, the
YOLOv8n-seg model finds the people in your browser, you pick who to keep, and
a backend returns PNGs with everything else transparent.

All three milestones are built, along with video upload with frame picking.

## Running it

Requires Node 26 (the current LTS release). With nvm, run `nvm use` in this
folder to pick it up from `.nvmrc`.

```
npm run install:all
npm run dev:backend      # terminal 1, http://127.0.0.1:3001
npm run dev:frontend     # terminal 2, http://localhost:5173
```

Open the frontend address. Sample files are in `assets/`.

```
npm test                 # backend and frontend unit tests
npm run typecheck
```

## What it does

1. **Upload.** PNG, JPEG or MP4, up to 10 MB. A video opens in a player where
   you scrub to a frame and choose "Use this frame".
2. **Select.** The model runs in the browser. Each person gets an outline and
   a numbered badge. Click a person in the picture or in the list to select
   them. Small background figures are tucked behind "Show smaller people".
3. **Result.** Choose soft or hard edges and press "Cut out". The backend
   returns one cutout with everyone selected and one per person, shown on a
   checkerboard with a download button for each.

## What is sent to the backend, and why

One multipart form to `POST /api/cutout` with three kinds of part:

| Part | Contents |
| --- | --- |
| `image` | The picture. An uploaded image is sent as the original file. A video frame is sent as a PNG, or as a high quality JPEG if the PNG would be over 10 MB. |
| `mask` (repeated) | One PNG per selected person, the same size as the picture. White is the person, black is not, and grey is the soft outline. |
| `edges` | `soft` or `hard`. |

**Masks are pictures.** The browser already holds each mask as pixels for the
overlay, and `sharp` on the backend reads PNGs directly, so neither side needs
conversion code. A mostly black PNG compresses to a few KB. I considered
polygons and run-length encoding as JSON. They are smaller and easier to store
or edit, but they can only describe hard edges.

**One mask per person.** Merging the masks in the browser would be slightly
simpler, but the backend could no longer tell people apart. Keeping them
separate is what lets it return a cutout per person as well as a combined one.

**Masks always carry soft values.** The backend sharpens them when hard edges
are chosen. Soft can be turned into hard but not the reverse, so the edge
choice can change without running detection again.

**Masks are full size.** The backend lines a mask up with the image by size
alone, with no box coordinates to send. If the sizes differ the request is
rejected, because a mismatch means a bug (such as a phone photo rotated on one
side only) and resizing would hide it.

The reply is JSON with the cutouts as base64 PNGs: `combined`, and `people` in
the order the masks were sent.

## Important choices

The full list with reasoning is in [docs/DECISIONS.md](docs/DECISIONS.md).
These are the ones I would expect to discuss.

**I wrote the post-processing in TypeScript.** The reference repo uses two
extra ONNX helper files for duplicate removal and mask building. They are
binary files that cannot be read or unit tested, and the mask helper paints
every person into one shared picture. Writing those steps myself (about 400
lines in `frontend/src/lib/segmentation/`) gave me one mask per person, unit
tests, and code I can walk through. I took only the model file from the
reference repo and did not use its Create React App setup or OpenCV.js.

**Masks are built at the picture's real size.** The model produces masks on a
160 by 160 grid. I enlarge them straight to the source resolution, within each
person's box, and keep the in-between values at the outline.

**Node and Fastify for the backend.** Node is what I know best, the backend's
job is small, and `sharp` covers it. Python would be the better choice if
inference moved to the server, since the tooling there is much larger.

**The backend is layered.** Routes, handlers and services are separate, and
services know nothing about HTTP. The cutout service is tested as a plain
function on 2 by 2 pixel pictures where every expected value is written out.

**The pipeline logic has no browser code in it.** Only `detector.ts` touches
the ONNX runtime and the canvas. The rest takes arrays and returns arrays, so
it runs in unit tests and in Node, and can be reused on a server.

**Small people are hidden by size, not confidence.** In the boxing sample the
model finds 7 people, 4 of them in the crowd. I first planned to hide low
confidence detections, but the referee scores 0.31, below some spectators. So
the cut-off is area: under a fifth of the largest person.

**Removed pixels are blanked.** A transparent pixel can still hold its
original colour, which an editor can bring back. The backend clears them, so
the background is really gone from the file.

Design notes for each half, with the reason for every choice, are in
[docs/FRONTEND-DESIGN.md](docs/FRONTEND-DESIGN.md) and
[docs/BACKEND-DESIGN.md](docs/BACKEND-DESIGN.md).

## Limitations

- **Mask detail.** Everything finer than the 160 by 160 grid is interpolation.
  Hair, fingers and loose clothing are approximate. Soft edges can show a
  faint halo of background, and hard edges can look slightly jagged.
- **People close together.** In the boxing sample the referee's mask spills
  onto a boxer where they overlap.
- **Partly hidden, very small or unusual poses** score low or are missed. The
  crowd in the boxing sample has roughly thirty people and the model finds
  four.
- **Detection runs on the main thread**, so the page pauses for a moment.
- **The 20% size cut-off** was picked from one sample frame.
- **The backend holds everything in memory**, has no login and no rate limit.
  The 10 MB limit is per file, not per request.
- **Licensing.** The YOLOv8 weights are published by Ultralytics under
  AGPL-3.0, which would need attention before commercial use.

## What I would do next

1. **Process the whole video.** This is designed but not built (see
   [docs/PLANNING.md](docs/PLANNING.md)). The browser would send the video,
   the chosen frame's time and the selected masks. The backend would run the
   model on every frame with onnxruntime-node, reusing the same TypeScript
   pipeline, follow the selected people between frames by box overlap, and
   return WebM with transparency. It would run as a background job the browser
   polls. The hard part is keeping track of people when they cross.
2. **Move detection into a web worker** so the page stays responsive, and try
   WebGPU for speed.
3. **Better masks.** A larger model, or a matting model to refine the outline.
4. **Let the user fix a mask**, by adding or removing areas with a brush.
5. **Production concerns.** Upload straight to object storage, a durable job
   queue, a retention policy for uploads and results, rate limits, and replies
   that return links in place of base64.
6. **Component and browser tests.** The logic is unit tested, and the React
   components were only checked by hand.

## How I used a coding agent, and how I checked it

I used Claude Code throughout.

**Planning came first.** Before any code, I worked through the open choices
with the agent one at a time: mask format, backend language, edges, storage,
theme, project structure. I am new to image segmentation, so I had it explain
the options in plain terms until I could choose. Each choice I made went into
`docs/DECISIONS.md` with the reasoning and what I turned down.

**It built one milestone at a time.** After each one the agent stopped, I
tested in the browser myself, and I made the commit. It did not move on until
I said so.

**How the output was checked:**

- Unit tests on small made-up inputs where the right answer can be worked out
  by hand: 57 on the frontend and 24 on the backend.
- Typecheck, lint and a production build after every change.
- For the detection maths, the agent ran the same TypeScript modules in Node
  on the two sample frames and drew the masks over the pictures, so alignment
  could be checked by eye before the browser was involved.
- Manual testing in the browser after each milestone. That is how I found
  that hiding the smaller people left them selected, which was then fixed.
- I asked for a walkthrough of the code after milestone 2 and had it keep
  [docs/QUESTIONS.md](docs/QUESTIONS.md), a list of questions a reviewer might
  ask with pointers into the code.

**Where I had to steer it:**

- It began scaffolding before I had asked it to start. I stopped it, and from
  then on it waited for a go-ahead.
- I asked it to separate the decisions I made from the choices it made while
  building. Its choices are marked "implementation choice" in the two design
  docs, each with a reason, so I could review them.
- Some of its predictions were wrong and were corrected by running the code.
  It expected about thirty detections in the boxing frame and the model found
  seven.
- I reversed some of its recommendations and my own earlier answers, such as
  dropping a Docker storage emulator for a local folder so the project runs
  with `npm install` alone.

## Layout

```
frontend/   Vite, React, TypeScript, Tailwind, onnxruntime-web
backend/    Node, Fastify, TypeScript, sharp
assets/     sample videos and frames
docs/       the brief, planning, decisions, design notes, reviewer questions
```
