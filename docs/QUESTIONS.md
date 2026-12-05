# Questions a reviewer might ask

A running list of questions someone reading this project could ask, with short
answers and where to look in the code. It is updated as each milestone is
built. Decision numbers refer to [DECISIONS.md](DECISIONS.md).

## The model and the detection steps

### Why did you write the post-processing yourself?

Decision 15. The reference repo's helpers are plain JavaScript tied to its own
page, and the steps are small enough to own: reading the candidates, removing
duplicates and building masks come to a few short files. Writing them in
TypeScript means they are typed, unit tested, and can be reused on the backend
for whole videos in stage 2. It also means I can open
`frontend/src/lib/segmentation/masks.ts` and explain each line.

### What does the model return?

Two blocks of numbers. `output0` is 116 by 8400: 8400 candidate detections,
each with 4 box numbers, 80 class scores and 32 mask coefficients. `output1` is
32 small pattern images, each 160 by 160. The 8400 comes from three grids laid
over the picture (80 by 80, 40 by 40 and 20 by 20), one guess per cell. See the
comment above `decodeCandidates` in `decode.ts`.

### The model knows 80 kinds of object. How do you get only people?

`decodeCandidates` keeps a candidate only when its person score is at least
0.25 and person is its highest score of the 80. The second check stops
something the model thinks is mostly a chair from being listed as a weak
person.

### Why is the picture padded with grey bars before it goes to the model?

The model only accepts 640 by 640. Stretching a wide picture into a square
would distort people, and the model was trained on pictures that were fitted
and padded, so the app does the same. The grey value (114) is the one used in
training. See `computeLetterbox` in `letterbox.ts`.

### How do you map the model's coordinates back to the image?

`computeLetterbox` returns the scale and padding it used. `buildMask` in
`masks.ts` uses those same numbers in reverse (helper `sourceToSmall`) to find
which spot in the model's output matches each pixel of the real picture. For a
1920 by 1080 frame the scale is one third and the padding is 140 pixels above
and below.

### Why does one person not show up many times?

They do at first: neighbouring grid cells all report the same person.
`removeDuplicates` in `nms.ts` keeps the most confident candidate and drops any
other whose box overlaps it by more than 45%, then repeats with what is left.

### How is a person's mask made?

The model does not draw a mask per person. It draws 32 shared patterns and
gives each person 32 numbers saying how much of each pattern to use. `buildMask`
multiplies and adds them, enlarges the result from 160 by 160 to the picture's
real size by blending neighbouring values, and stores each pixel as 0 to 255.
128 and above counts as part of the person.

### What limits the mask quality?

The 160 by 160 patterns. Everything finer is blending between those values, so
hair, fingers and people standing close together are approximate. On the boxing
sample the referee's mask spills onto a boxer. A larger model or a dedicated
matting model would do better (next step).

### Where do the 0.25 and 0.45 thresholds come from?

They are the usual defaults for this model family: 0.25 minimum confidence and
0.45 overlap for duplicate removal. They live in `DEFAULT_OPTIONS` in
`postprocess.ts` and were checked against both sample files.

### Why does the page pause during detection?

The model runs on the page's main thread in `detector.ts`, so the page cannot
respond for a moment while it works (about 40 ms of model time in the Node
check; slower in a browser). Moving it into a web worker would fix that and is
listed as a next step.

### Why is the runtime set to one thread?

Multi-threaded WebAssembly needs special security headers on the page
(cross-origin isolation). One thread works everywhere with no server setup, and
this model is small enough for that to be fine.

## Uploads and the picture

### How do images and videos share the same code?

Both become a `SourceImage` (`frontend/src/lib/source.ts`): decoded pixels plus
a width and height. An image is decoded directly and a video contributes the
frame the user picked. Everything after that point works on a `SourceImage` and
does not know which kind of file it came from.

### Why does a video go through "pick a frame" instead of being processed whole?

Decision 9. Stage 1 covers the three milestones on a single frame. Whole-video
processing is stage 2 and runs on the backend, because doing it in the browser
would mean running the model on every frame on the user's machine.

### Why a 10 MB limit, and why check it in two places?

Decision 13. The browser check (`checkUpload` in `uploads.ts`) gives an instant
message. The backend check is the one that protects the server, since a
request does not have to come from this page.

### What about photos taken sideways on a phone?

`loadImage` asks the browser to apply the rotation stored in the photo, so the
picture and the masks are upright. The backend applies the same rotation
before it compares sizes with the masks (`readPicture` in
`cutout.service.ts`), and a test covers it.

## Selecting people

### Why are some people hidden behind "Show smaller people"?

Decision 19. In the boxing sample the model finds 7 people, and 4 are small
figures in the crowd. People whose mask area is under a fifth of the largest
person's are tucked behind the toggle (`splitBySize` in `people.ts`). Hiding
them also deselects them, so nobody is selected while out of sight.

### Why filter by size and not by confidence?

The referee in the boxing sample scores 0.31, lower than some people in the
crowd. A confidence cut-off would have hidden someone the user plainly wants.

### What happens when I click where two people overlap?

The smaller person wins (`personAt` in `people.ts`). The larger person still
has plenty of other area to click, and the smaller one might otherwise be
impossible to pick.

### How do the picture and the list stay in sync?

Neither owns the selection. `SelectStage.tsx` holds `selected`, `hovered` and
`showAll` and passes them to both `PeopleCanvas` and `PeoplePanel`.

### Why is each mask stored cropped to the person's box?

Memory. A full-size mask for a 1920 by 1080 picture is about 2 MB per person.
Cropped to the box it is a fraction of that, and it also makes drawing and
click detection faster.

## The backend

### What do you send to the backend, and why?

One multipart form (`requestCutouts` in `frontend/src/api/client.ts`) with
three kinds of part:

- `image`: the picture. An uploaded image goes as the original file. A video
  frame goes as a PNG, or a high quality JPEG if the PNG is over 10 MB
  (decision 21).
- `mask`, repeated: one PNG per selected person, the size of the whole
  picture, white where the person is and black elsewhere, with grey along the
  outline (decisions 6 and 8).
- `edges`: "soft" or "hard" (decision 7).

One mask per person keeps the people separate, which is what lets the backend
return a cutout per person as well as a combined one (decision 20). PNG is
exact and a mostly black picture compresses to very little. The masks always
carry soft values and the backend sharpens them when hard edges are chosen, so
the choice can change without running detection again.

### What does the backend do with it?

`createCutouts` in `backend/src/services/cutout.service.ts`: decode the
picture, turn it upright if it is a sideways phone photo, check every mask is
the same size as the picture, round mask values to 0 or 255 if edges are hard,
combine the masks by taking the larger value at each pixel, and write each
mask in as the picture's transparency. It returns one PNG with everyone and
one PNG per person.

### How does the backend know which cutout is which person?

By order. The reply's `people` list is in the same order the masks were sent,
and the frontend remembers which person each mask belonged to
(`makeCutouts` in `frontend/src/lib/cutouts.ts`). The backend never needs
person numbers.

### Why does the reply come back as JSON with base64 text?

The reply holds several pictures, and JSON is the simplest way to return a
list. Base64 makes each picture about a third larger, which is acceptable at
this size (about 3 MB for a 1920 by 1080 frame with two people). A production
service would store the files and return links.

### Why are removed pixels blanked and not only made transparent?

A transparent pixel can still carry its original colour, and an image editor
can bring it back. Blanking them means the removed background is really gone
from the file. It also makes the PNG much smaller.

### What does the backend reject?

A missing image, an image that is not PNG or JPEG, no masks, more than 20
masks, a mask whose size does not match the picture, an unknown edge style, a
file that cannot be decoded, and any file over 10 MB. Each gets a plain
message that the frontend shows. See `backend/test/cutout.test.ts`.

### What if the picture already has transparent areas?

They stay transparent. Each pixel's final transparency is its original value
multiplied by the mask value.

### Why Node and Fastify?

Decision 5. One language across both halves means the detection code can be
shared with the backend in stage 2, and `sharp` handles the image work.

### Why are routes, handlers and services in separate files?

Decision 18. Routes say which address maps to which function, handlers read
the request and shape the reply, and services do the work without knowing
about HTTP. That makes the services testable alone.

### Why is there no build step for the backend?

It runs TypeScript directly through `tsx`. For a take-home that keeps the setup
to one command. A production service would compile first.

## Testing and process

### How do you know the detection maths is right?

Three checks. Unit tests on small made-up inputs
(`frontend/src/lib/segmentation/segmentation.test.ts`). A Node script that ran
the same modules on both sample frames and wrote the masks over the pictures
for inspection: 7 people in the boxing frame and 2 in the other, with masks
lined up. Then manual testing in the browser after each milestone.

### How is the backend tested?

The cutout service is tested as a plain function on tiny pictures (2 by 2
pixels) where every expected value can be written out by hand: soft and hard
edges, overlapping masks, a sideways photo, a JPEG, and each rejection. The
endpoint is tested by sending real multipart requests to the app in memory,
without opening a port.

### What is not tested automatically?

The React components and the browser model run. They were checked by hand. The
logic was kept out of components where possible so most of it sits in tested
modules.

### Is there anything to know about licensing?

The reference repo's code is MIT. The YOLOv8 weights are published by
Ultralytics under AGPL-3.0, which matters for commercial use and is noted in
the write-up.
