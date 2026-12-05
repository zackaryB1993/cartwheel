# Frontend design: the core library

This covers the logic in `frontend/src/lib/`, which is where a picture becomes
a list of selectable people. It leaves out the React components and the screen
flow.

Wherever the design involved a choice, a "Why" note gives the reason. A note
that cites a decision number refers to a decision recorded in
[DECISIONS.md](DECISIONS.md). A note marked "implementation choice" was made
while building and is recorded only here. [QUESTIONS.md](QUESTIONS.md) has
short answers to likely reviewer questions.

## Design rules

1. The logic is plain TypeScript with no React in it. Components call it and
   draw the results.

   Why (implementation choice): logic outside components can be unit tested
   without a browser, and it mirrors the backend's separation of handlers from
   services (decision 18).

2. Only `segmentation/detector.ts` touches the ONNX runtime and the browser
   canvas. Every other file in `segmentation/` takes arrays and numbers and
   returns arrays and numbers.

   Why (implementation choice): the same code then runs in a browser, in a
   unit test and in Node. Stage 2 runs the model on the backend (decision 9)
   and can reuse these files unchanged.

3. Each step of the pipeline is one small file with one job.

   Why (implementation choice): each step can be tested alone on a tiny
   made-up input, and each file is short enough to read and explain, which is
   the reason the post-processing was written by hand (decision 15).

4. Numbers that could change (thresholds, sizes, accepted file types) are
   named constants in one place.

   Why: decision 2 asks for formats to be easy to add later. The same idea was
   applied to the other numbers (implementation choice).

## Module map

| File | Job |
| --- | --- |
| `uploads.ts` | The accepted file types and the 10 MB limit, and `checkUpload` |
| `source.ts` | `SourceImage`, the one picture type the rest of the app uses |
| `format.ts` | Text formatting for sizes and timestamps |
| `segmentation/types.ts` | `Box`, `Mask`, `Person`, `MASK_THRESHOLD` |
| `segmentation/letterbox.ts` | Fit a picture into the model's square, and lay out pixels for the model |
| `segmentation/decode.ts` | Read the model's candidates and keep the people |
| `segmentation/nms.ts` | Remove duplicate candidates |
| `segmentation/masks.ts` | Build one person's mask at the picture's real size |
| `segmentation/postprocess.ts` | `findPeople`: run decode, duplicates and masks in order |
| `segmentation/detector.ts` | Load the model, run it, call `findPeople` |
| `segmentation/people.ts` | Split by size, find the person under a click, pick colours |
| `segmentation/overlay.ts` | Turn a mask into coloured pixels for display |
| `segmentation/maskImage.ts` | Lay a mask out as a full-size picture for sending |
| `encode.ts` | Save pixels as PNG, and choose PNG or JPEG for a video frame |
| `cutouts.ts` | `makeCutouts`: prepare the files, call the backend, name the results |

### Which file uses which

An arrow means "imports". The shaded box is the only file tied to the browser
and the ONNX runtime. Everything inside "Pure logic" also runs in Node.

```mermaid
flowchart TD
    subgraph UI["React (outside this document)"]
        hook["hooks/useDetection.ts"]
        components["components/"]
    end

    subgraph Browser["Browser only"]
        detector["detector.ts<br/>loads and runs the model"]
        source["source.ts<br/>SourceImage"]
    end

    subgraph Pure["Pure logic (browser, tests, Node)"]
        letterbox["letterbox.ts"]
        postprocess["postprocess.ts<br/>findPeople"]
        decode["decode.ts"]
        nms["nms.ts"]
        masks["masks.ts"]
        people["people.ts"]
        overlay["overlay.ts"]
        types["types.ts<br/>Box, Mask, Person"]
    end

    hook --> detector
    components --> people
    components --> overlay
    components --> source

    detector --> source
    detector --> letterbox
    detector --> postprocess

    postprocess --> decode
    postprocess --> nms
    postprocess --> masks

    masks --> types
    people --> types
    overlay --> types
    postprocess --> types

    style detector fill:#ecf4ff,stroke:#166adc
    style source fill:#ecf4ff,stroke:#166adc
```

## Uploads

`ACCEPTED_TYPES` in `uploads.ts` lists PNG, JPEG and MP4. The file picker, the
check and the on-screen hint all read from it. `checkUpload` rejects other
types and anything over 10 MB.

Why these formats: decision 2. Why 10 MB: decision 13, which also has the
backend enforce the same limit.

Why one list (implementation choice): adding a format becomes a one line
change, and the picker, the check and the hint cannot disagree.

`checkUpload` reads the type the browser reports and does not inspect the
file's contents.

Why (implementation choice): it is instant and needs no file reading. A file
that lies about its type fails later when the browser cannot decode it, and
the user sees an error then.

## Data types

`SourceImage` holds decoded pixels (`ImageBitmap`), a width, a height, the
original file, and a `frameTime` when the picture came from a video. An
uploaded image and a captured video frame both become one of these.

Why: decision 2 has a video contribute one chosen frame that is "treated as an
image from then on". One shared type is how that is carried out, so detection
and selection are written once.

`loadImage` asks the browser to apply the rotation stored in a photo.

Why (implementation choice): phone photos are often stored sideways with a
note saying how to turn them. Without this the masks would be built for the
sideways picture.

`Mask` is a box (`x`, `y`, `width`, `height`) plus one byte per pixel inside
that box. 0 means "not the person" and 255 means "the person". `MASK_THRESHOLD`
(128) is the cut used whenever a yes or no is needed.

Why the in-between values are kept: decision 7. The user chooses hard or soft
edges, and soft can be turned into hard but not the reverse.

Why the mask covers only the box (implementation choice): a full-size mask for
a 1920 by 1080 picture is about 2 MB per person. Cropping saves most of that
and makes drawing and click detection faster.

`Person` is an `id`, the model's `score`, a `box`, a `mask`, and an `area`
(the count of mask pixels at or above 128).

Why each person has their own mask: decision 6, one mask per selected person.

## The pipeline

`detectPeople` in `detector.ts` runs these steps in order.

```
SourceImage
   │  computeLetterbox      scale, padding
   │  drawLetterboxed       640 x 640 RGBA pixels on grey
   │  rgbaToTensorData      Float32Array, reds then greens then blues, 0 to 1
   ▼
model.run
   │  output0  [1, 116, 8400]      candidates
   │  output1  [1, 32, 160, 160]   pattern images
   ▼
findPeople
   │  decodeCandidates      people above 0.25 confidence
   │  removeDuplicates      one box per person (overlap above 0.45 dropped)
   │  buildMask             a mask per person at the picture's real size
   │  sort by area, number from 1
   ▼
Person[]
```

Why these steps are written in TypeScript and not taken from the reference
repo's helper files: decision 15.

### The three sizes a picture passes through

Most of the arithmetic in the pipeline is converting positions between these
three grids. The numbers are for a 1920 by 1080 picture.

```mermaid
flowchart LR
    picture["The picture<br/>1920 x 1080<br/>what the user sees"]
    square["The model's square<br/>640 x 640<br/>picture is 640 x 360,<br/>grey bars of 140 above and below"]
    grid["The pattern grid<br/>160 x 160<br/>one cell per 4 square pixels"]

    picture -- "letterbox: multiply by 1/3,<br/>add padding" --> square
    square -- "model: divide by 4" --> grid
    grid -- "buildMask: blend back up<br/>in one step (sourceToSmall)" --> picture
```

Boxes come back from the model in the square's coordinates. Masks come back in
the pattern grid's coordinates. `buildMask` returns both to the picture's
coordinates, which is the only grid the rest of the app uses.

### Running the model

The model and the runtime's WebAssembly file are served by the app itself. The
runtime uses WebAssembly on one thread. The loaded model is created once and
shared, and a failed load is forgotten.

Why the model runs in the browser: the brief requires it (decision 4).

Why self-hosted (implementation choice): the app works without reaching
another site, and the versions cannot change underneath it.

Why WebAssembly on one thread (implementation choice): it works in every
current browser with no server setup. More threads need special security
headers on the page, and WebGPU is not available everywhere. Both would be
faster and neither was tried.

Why the load is shared and a failure forgotten (implementation choice): the
14 MB model is downloaded once per visit, and "Try again" can start a fresh
attempt.

### Letterbox

`computeLetterbox(width, height, 640)` picks the scale that fits the longer
side, rounds the scaled size, and centres it. It returns the scale and padding
so later steps can convert positions back. A 1920 by 1080 picture gets scale
1/3, size 640 by 360, and padding of 140 above and below. The bars are grey
(114).

Why: the 640 square is fixed by the model. Fitting with grey bars at 114 is
how the model was trained, so it is what the model handles best. Stretching
would distort people.

The picture is resized by the browser's canvas at its high quality setting.

Why (implementation choice): it needs no extra library. The reference repo
uses OpenCV.js for this, which decision 4 turned down. The resize may differ
slightly from the one used in training, with no visible effect on the samples.

### Decode

`output0` has one column per candidate and one row per property: rows 0 to 3
are the box (centre x, centre y, width, height), rows 4 to 83 are scores for
80 kinds of object, and rows 84 to 115 are 32 mask coefficients. Property `row`
of candidate `i` is at `row * 8400 + i`. A candidate is kept when its person
score is at least 0.25 and no other class scores higher.

Why: the layout is fixed by the model. 0.25 is the usual default for this
model family and the value the reference repo uses.

Why "no other class scores higher" (implementation choice): it matches how the
model is normally read, where each candidate belongs to its best class. It
stops an object that is mostly something else from appearing as a weak person.

### Duplicates

`removeDuplicates` sorts by score, keeps the best, drops everything that
overlaps a kept box by more than 0.45 (intersection over union), and repeats.

Why: this is the standard technique (NMS) and 0.45 is the usual default.

Only people reach this step, because other objects were filtered out in
decode.

Why (implementation choice): a person overlapping a chair can never be dropped
in the chair's favour, and there is less to compare.

### Masks

`buildMask` does three things for one person.

1. It converts the box from the model's square back to the picture, using the
   letterbox numbers, and clips it to the picture's edges.
2. It mixes the 32 patterns in the amounts the coefficients give, only for the
   part of the 160 by 160 grid that the box covers plus a one pixel margin.
3. For each picture pixel inside the box it finds the matching position in
   that small grid, blends the four nearest values, applies the sigmoid, and
   stores the result as 0 to 255.

Why: mixing patterns by coefficients and applying a sigmoid is fixed by the
model. Limiting the mask to the box is the usual convention, since the mixed
patterns can light up elsewhere in the picture.

Why enlarge straight to the picture's size (implementation choice): the
reference approach enlarges to 640 by 640 first, and the result would then
need a second resize to reach 1920 by 1080. Each resize adds blur, and the
backend needs masks at the picture's size anyway (decision 8).

Why the sigmoid comes after blending (implementation choice): blending the raw
values and squeezing them afterwards gives a smoother outline than blending
values already close to 0 or 255.

Why the half pixel shifts in `sourceToSmall` (implementation choice): they
line up pixel centres between the two grids. Without them the mask sits
slightly up and to the left of the person.

Why the one pixel margin (implementation choice): blending at the edge of the
box needs neighbouring values to read.

### Ordering

`findPeople` drops any person whose mask has no pixels at or above 128, sorts
the rest largest first, and numbers them from 1.

Why sorted by size: decision 19.

Why empty masks are dropped (implementation choice): there would be nothing to
see or click.

There is no cap on how many people are returned.

Why (implementation choice): the samples produce at most 7, and the "smaller
people" toggle keeps a long list manageable.

## After detection

`splitBySize` in `people.ts` separates people whose area is under 20% of the
largest person's (`BACKGROUND_FRACTION`). The interface shows the rest by
default and tucks these behind "Show smaller people".

Why tuck people away: decision 19.

Why 20%, and why size alone (implementation choice): decision 19 as first
written said "very small or low confidence". Confidence was left out because
on the sample boxing frame the referee scores 0.31, below some spectators, so
a confidence cut would have hidden someone the user may well want. The 20%
figure was picked by looking at that frame, where it separates the three
people in the ring from the four in the crowd. It has not been tuned on other
pictures.

`personAt` returns the person whose mask covers a point. Where masks overlap,
the smaller person wins.

Why (implementation choice): the larger person has plenty of other area to
click, and the smaller one could otherwise be impossible to pick.

`paintMask` in `overlay.ts` produces a tint and outline in three styles: a
strong tint and coloured outline when selected, a light tint when hovered, and
a white outline alone when idle. Outline thickness scales with the picture's
width.

Why (implementation choice): the idle style shows who can be clicked without
covering the picture in colour, and the scaling keeps the outline looking the
same on small and large pictures.

`PERSON_COLOURS` is blue, green, violet and red from the Cartwheel palette,
plus orange and teal.

Why the Cartwheel colours: decision 16. Why two extra (implementation choice):
the palette's yellow is hard to see over a photo, and six colours let six
people be told apart before any repeats.

## Sending the selection

`makeCutouts` in `cutouts.ts` runs when the user presses "Cut out". It gets
the picture as a file (`sourceToFile`), turns each selected person's mask into
a full-size PNG (`maskToPixels`, then `pixelsToPng`), and calls
`requestCutouts` in `api/client.ts`. It labels and names what comes back.

Why one mask per person as a full-size PNG: decisions 6 and 8.

`maskToPixels` places the cropped mask at its position on a black picture the
size of the source.

Why (implementation choice): the backend can then line the mask up with the
image by size alone, with no box coordinates to send or validate.

`sourceToFile` returns the original file for an uploaded image. For a video
frame it calls `encodeFrame`, which tries PNG and falls back to JPEG at
quality 0.92 when the PNG is over the limit.

Why: decision 21.

Why the original file is sent for images (implementation choice): re-saving it
in the browser would be slower and, for a JPEG, would lose quality a second
time.

Masks are prepared one after another.

Why (implementation choice): a full-size mask is about 8 MB of pixels while it
is being saved, so doing several at once could use a lot of memory for no real
gain in speed.

When one person is selected, `makeCutouts` returns one cutout. With more, it
returns the combined cutout first and then one per person.

Why both: decision 20. Why one for a single person (implementation choice):
the combined and per-person pictures would be identical.

## What is fixed, conventional, and chosen

A short index of the notes above.

Fixed by the model file: the 640 square input and its pixel layout, the two
outputs and their layouts, person being class 0 of 80, and a mask being 32
patterns mixed by 32 coefficients followed by a sigmoid.

The usual convention for this model family: grey bars at 114, the 0.25 and
0.45 thresholds, duplicate removal by keeping the most confident box, and
limiting each mask to its box.

Recorded decisions that shape this library: 2, 4, 6, 7, 8, 9, 13, 15, 16, 18,
19, 20 and 21.

Everything marked "implementation choice" above was decided while building.

## Known limits

- Detection runs on the page's main thread, so the page pauses briefly. A web
  worker would fix this.
- Mask detail is limited by the 160 by 160 patterns.
- `checkUpload` trusts the file type the browser reports.
- The 20% cut-off for smaller people is based on one sample frame.
