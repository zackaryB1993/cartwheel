# Decisions

A running log of the decisions made on this project, with the reasoning and
the options that were turned down. Newest entries go at the bottom. Open
questions live in `PLANNING.md` and move here once they are settled.

## 1. Scope: milestones 1 to 3

Date: 2026-12-02

Build the three milestones from the brief: upload and view, find and select
people, send the selection to a backend. The optional extensions are left for
later, apart from video upload (see decision 2).

## 2. Support both images and videos

Date: 2026-12-03

Accept PNG, JPEG, and MP4. Other formats can be added later, so the accepted
types are kept in one list.

For a video, the user scrubs to a frame in the browser and that frame is
captured and treated as an image from then on. The backend never receives
video.

Amended by decision 9: this describes stage 1. In stage 2 the backend does
receive the video.

Why: the sample files supplied with the brief are videos, and picking a frame
keeps the rest of the flow identical for both kinds of upload.

## 3. Repository layout

Date: 2026-12-03

`frontend/` and `backend/` sit side by side in this repo, which is its own git
repository with the remote on GitHub.

## 4. Frontend: Vite, React, TypeScript

Date: 2026-12-03

The model runs in the browser with onnxruntime-web.

Turned down: forking the Hyuto reference repo as it stands. It is built on
Create React App, which is deprecated, and it depends on OpenCV.js for a few
resize operations that a canvas can do.

## 5. Backend: Node with Fastify

Date: 2026-12-03

Node, Fastify, and TypeScript, with sharp for image work.

Why: Node is the language I know best, and the brief says to make choices that
play to your strengths. The backend's job is small (decode an image and some
masks, combine the masks, write an alpha channel), and sharp covers it. Using
one language across the repo also means one toolchain and shared types.

Turned down: Python with FastAPI, Pillow, and NumPy. Array maths is more
convenient there and the ML ecosystem is far larger, but that only pays off if
inference or video processing moves to the server, which is not planned.

Fastify over Express: request validation is built in, and
`@fastify/multipart` handles file uploads.

## 6. One mask per selected person

Date: 2026-12-03

The frontend sends a separate mask for each person the user selects, and the
backend combines them.

Why: the backend still knows which pixels belong to which person, so the user
can be given choices later, such as one cutout per person as well as a combined
one.

Turned down: merging the selected people into a single mask in the browser.
It is slightly simpler, but the backend can no longer tell people apart.

## 7. The user chooses hard or soft edges

Date: 2026-12-03

The interface offers a choice between hard edges (every pixel fully kept or
fully removed) and soft edges (pixels on the boundary are partly transparent).

How: masks are always sent with their soft values, along with the user's
choice. For hard edges the backend thresholds the mask at the midpoint. Soft
can be turned into hard but not the other way round, so sending soft keeps both
options available from one upload.

Why: the model's masks are small (160 by 160) and get enlarged to the image
size, so soft edges can leave a faint halo of background while hard edges can
look slightly jagged. Which looks better depends on the image.

## 8. Masks are sent as PNG pictures

Date: 2026-12-03

Each mask travels as a PNG the same size as the source image, with its soft
edge values left in.

Why: the browser already holds the mask as pixels for the on-screen overlay,
sharp reads PNGs directly, and it is the only format considered that can carry
soft edges, which decision 7 needs. A mask is a few KB next to an image of
hundreds of KB, so the size cost is not noticeable.

Turned down: polygons and run-length encoding, both sent as JSON. They are
smaller, and polygons can be stored, rescaled, and edited easily, but both are
limited to hard edges and need extra code on each side. Their size advantage
matters when thousands of masks are sent, and decision 9 avoids that case.

## 9. Two stages: single frame first, then whole video

Date: 2026-12-03

Stage 1 is the single-frame flow: upload an image or pick a frame from a
video, select people, get one cutout image back. It covers milestones 1 to 3
and is a complete submission by itself.

Stage 2 processes the whole video. The browser sends the video, the time of
the chosen frame, and the masks of the selected people in that frame. The
backend runs the model on every frame, follows the selected people from frame
to frame, and builds the output video.

Why two stages: whole-video processing goes well beyond the brief and its
three hour budget, so the milestones are finished first. Stage 1 is not thrown
away, because stage 2 reuses its selection step and mask format.

Why the backend does the per-frame work: the alternative is the browser
running the model on every frame and uploading a mask for each one. That keeps
the user waiting on their own machine, sends hundreds or thousands of masks,
and would force a hard-edge-only format to keep the upload small.

Known hard parts of stage 2: following the same person between frames when
people cross or block each other, producing video with transparency (MP4
cannot store it), and processing time.

## 10. Video jobs run in the background

Date: 2026-12-03

Applies to stage 2. The backend accepts the video, replies straight away with
a job ID, and processes the video in the background. The browser polls the job
for progress and fetches the result when it is done.

The queue is kept in memory inside the one server process.

Why: processing a video takes too long to hold a request open, and this is the
standard pattern. A production deployment would use a durable queue with
separate workers (BullMQ on Redis is the usual choice in Node) so that jobs
survive a restart and can be retried. That is more than this project needs.

## 11. Tracking: detect on every frame, then match

Date: 2026-12-03

Applies to stage 2. The backend runs YOLOv8n-seg on each frame and matches the
people it finds to the people in the previous frame, mainly by how much their
boxes overlap. The user's selection in the chosen frame is carried forward and
backward through the video this way.

Why: it reuses the model already in the project and runs at a reasonable speed
on a CPU.

Turned down: mask propagation with SAM 2. It follows outlines more accurately,
but it is a much heavier model and needs a GPU to be practical.

Known limit: matching by overlap can swap people when they cross or when one
blocks another.

## 12. Transparent video is returned as WebM

Date: 2026-12-03

Applies to stage 2. The output is WebM with the VP9 codec and an alpha
channel.

Why: MP4 cannot store transparency, and WebM with VP9 is the web format that
can. Chrome and Firefox play it with transparency.

Known limit: Safari did not show the transparency as of a 2024 write-up. To be
checked against current Safari before it goes in the write-up.

## 13. Uploads are limited to 10 MB

Date: 2026-12-03

The frontend checks the file size before uploading, and the backend enforces
the same limit and rejects anything larger.

Why: it bounds processing time and memory, and both sample videos fit (5.1 MB
and 6.0 MB).

## 14. Videos are stored in a local folder, behind a storage module

Date: 2026-12-03

Applies to stage 2. The backend saves uploaded and output videos to a folder
on disk. All file reads and writes go through one small storage module (save,
read, delete), so moving to S3 later means writing a second version of that
module and changing nothing else.

Why: the project runs with `npm install` and nothing more, which matters
because the reviewers have to run it. It also leaves more time for tracking,
the harder part of stage 2.

Turned down: an S3-compatible emulator in Docker with presigned uploads. This
was chosen first and reversed the same day. It would exercise the real
direct-to-storage flow, but it requires Docker, and the two usual emulators
are no longer good fits: MinIO's community edition was archived in April 2026,
and LocalStack has required an account and auth token since March 2026.
SeaweedFS, RustFS, and Garage are the maintained alternatives if this is
revisited.

Known limit: the browser uploads through the backend, so the server handles
the video bytes. With the 10 MB limit that is acceptable. In production the
browser would upload straight to object storage with a presigned URL.

## 15. Post-processing is written in TypeScript

Date: 2026-12-03

The two steps that follow the model (removing duplicate detections, known as
NMS, and building each person's mask from the model's pattern images) are
written in TypeScript in this project. Only the main model file,
`yolov8n-seg.onnx`, is taken from the Hyuto reference repo.

Why: the code can be read, tested, and explained. It also produces a separate
mask per person, which decision 6 needs.

Turned down: the reference repo's two helper ONNX files. They are binary files
that cannot be read or unit tested, and the mask helper paints every person
into one shared picture.

## 16. Visual theme: light workbench, in Cartwheel's colours

Date: 2026-12-04

The interface uses a light theme: white and light grey surfaces, blue as the
main accent, rounded pill buttons, and a three step indicator across the top
(Upload, Select people, Result). The image sits on the left with a panel on
the right for the list of people, the edge control, and the main action.

Colours come from the stylesheet on getcartwheel.com: black, white, greys,
blue `#1478ff` (with `#166adc` behind white text, for contrast), green
`#0fd23a`, violet `#5900f5`, yellow `#efff00`, and red `#ff3f56`.

Fonts: Cartwheel's typefaces (ABC Ginto Nord and ABC Diatype) are commercially
licensed, so the app uses free look-alikes, Archivo in its wide style for
headings and Inter for body text.

The Cartwheel logo is not used, and the app has its own name.

Turned down: a dark studio theme with a yellow accent, and a side by side
layout with heavy black outlines. Mockups of all three are at
https://claude.ai/artifact/VwXwVuh8txFghLXMV36vcJ (private link).

## 17. Styling: Tailwind CSS alone

Date: 2026-12-04

The frontend is styled with Tailwind CSS. The theme's colours, fonts, and
corner sizes are defined once and used everywhere. Controls are standard HTML
elements (buttons, a file input, radio inputs).

Why: defining the palette and spacing once keeps the interface consistent,
which is most of what makes it look professional. Cartwheel's own site is
built with Tailwind, so the reviewers will recognise it.

Turned down: adding Radix UI for the interactive parts. Radix supplies
behaviour for widgets browsers do not provide well (dialogs, dropdown menus,
tooltips, sliders), and the design has none of those. It can be added for a
single component later if one is needed.

Turned down: Material Design. It brings its own colours and shapes and would
pull the app away from the chosen theme.

## 18. Backend is layered: routes, handlers, services, repositories

Date: 2026-12-04

```
backend/src/
  server.ts          starts the server on a port
  app.ts             builds the app and registers routes
  config.ts          port, upload limit, storage folder, thresholds
  errors.ts          named error types, mapped to HTTP status codes in one place
  routes/            endpoints: URL, method, what input is allowed
  handlers/          read the request, call a service, shape the reply
  services/          business logic, with no knowledge of HTTP
  repositories/      data access (file storage, job records)
```

Routes and handlers are kept in separate files.

Dependencies point one way: routes use handlers, handlers use services,
services use repositories. A service never imports Fastify and never touches a
request or response object.

Why: services can be tested as plain functions without starting a server. The
stage 2 video job can reuse the cutout service on every frame, because it is
not tied to a request. Swapping local file storage for S3 means replacing one
repository file (decision 14).

Turned down: merging each route with its handler in one file per feature,
which is common in Fastify. Separate files are a more widely recognised
pattern.

Note: stage 1 has no repositories, because the cutout endpoint stores nothing.
The folder is created in stage 2.

## 19. The people list is sorted by size, with small detections tucked away

Date: 2026-12-04

The list of detected people is sorted so the largest come first. Very small or
low confidence detections are hidden behind a "show all" control. Nothing is
discarded: the hidden people can still be shown and selected.

Why: the sample boxing video has two boxers and a referee in the ring and
roughly thirty spectators around it. The model detects many of the spectators,
so an unsorted, unfiltered list would bury the people the user most likely
wants under a long run of small figures.

Amended 2026-12-05: hiding the smaller people also deselects them, so nobody
stays selected while out of sight.

How the cut-off works, and why it uses size alone and not confidence, is an
implementation detail recorded in `FRONTEND-DESIGN.md` under "After
detection".

## 20. The result is a combined cutout and one cutout per person

Date: 2026-12-05

The backend returns one cutout with every selected person in it, and a
separate cutout for each selected person. The result screen shows all of them
and each can be downloaded.

Why: decision 6 kept the masks separate so the user could be given options.
Returning both uses that, at the cost of a larger reply.

Turned down: the combined cutout alone, and per-person cutouts alone.

## 21. Captured video frames are sent as PNG, falling back to JPEG

Date: 2026-12-05

A frame captured from a video is sent to the backend as a PNG. If the PNG is
over the 10 MB limit, it is sent as a high quality JPEG instead. An uploaded
image is always sent as the original file.

Why: PNG keeps the frame's pixels exact, and it fits for the sample videos
(about 2.4 MB at 1920 by 1080). A frame from a higher resolution video can
exceed 10 MB even though the video was accepted, and the user would have no
way to fix that. The frame came from an MP4, which is already compressed with
some loss, so a high quality JPEG of it looks the same.

Turned down: PNG with an error when the frame is too large (chosen first, then
changed the same day), because it leaves the user at a dead end. Always
sending JPEG, because it gives up exact pixels when the PNG would have fit.
