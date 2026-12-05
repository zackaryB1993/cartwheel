# Backend design

This covers the code in `backend/src/`: how a request travels through it and
how a cutout is made. It describes stage 1. The whole-video work in stage 2 is
planned in [PLANNING.md](PLANNING.md) and is not built yet.

Wherever the design involved a choice, a "Why" note gives the reason. A note
that cites a decision number refers to a decision recorded in
[DECISIONS.md](DECISIONS.md). A note marked "implementation choice" was made
while building and is recorded only here. [QUESTIONS.md](QUESTIONS.md) has
short answers to likely reviewer questions.

## Design rules

1. The code is layered, and dependencies point one way: routes use handlers,
   handlers use services.

   Why: decision 18.

2. A service never imports Fastify and never sees a request or a reply. It
   takes plain values (bytes, strings) and returns plain values.

   Why: decision 18. A service can be tested as an ordinary function, and the
   stage 2 video job can call the cutout service for every frame without
   pretending to be a web request.

3. Errors become HTTP replies in one place, the error handler in `app.ts`.
   Services throw named errors that carry a status code, and every error reply
   has the same shape: `{ "error": "message" }`.

   Why (implementation choice): the frontend needs only one way to read an
   error, and no handler has to build error replies itself.

4. `app.ts` builds the app and `server.ts` starts it.

   Why (implementation choice): tests build the app and send requests to it in
   memory, without opening a port.

5. Limits and settings are in `config.ts`.

   Why (implementation choice): the upload limit is read by the upload plugin,
   the handler's error message and the tests, and they should never disagree.

## Module map

| File | Layer | Job |
| --- | --- | --- |
| `server.ts` | Start | Listen on the configured host and port |
| `app.ts` | Start | Build the app: error handler, upload plugin, routes |
| `config.ts` | Settings | Host, port, 10 MB upload limit, 20 mask limit |
| `errors.ts` | Shared | `AppError`, `ValidationError` (400), `TooLargeError` (413) |
| `routes/health.routes.ts` | Route | `GET /api/health` |
| `routes/cutout.routes.ts` | Route | `POST /api/cutout` |
| `handlers/health.handler.ts` | Handler | Reply that the backend is running |
| `handlers/cutout.handler.ts` | Handler | Read the form, check its parts, call the service, shape the reply |
| `services/cutout.service.ts` | Service | `createCutouts`: the image work |

There is no `repositories/` folder yet.

Why: decision 18 notes that stage 1 stores nothing. The folder arrives with
stage 2, which saves videos and job records.

### How a cutout request travels

```mermaid
sequenceDiagram
    participant B as Browser
    participant R as cutout.routes.ts
    participant H as cutout.handler.ts
    participant S as cutout.service.ts
    participant E as Error handler (app.ts)

    B->>R: POST /api/cutout (multipart form)
    R->>H: postCutout(request)
    H->>H: read image, masks, edges<br/>check type, count, size limit
    H->>S: createCutouts({ image, masks, edges })
    S->>S: decode, rotate, check sizes,<br/>sharpen if hard, combine, apply
    S-->>H: { width, height, combined, people }
    H-->>B: 200 JSON, pictures as base64

    Note over H,E: Any thrown error goes to the error handler
    S--xE: ValidationError
    E-->>B: 400 { "error": "..." }
```

## The API

### `GET /api/health`

Replies `{ "status": "ok" }`. The frontend calls it on load to show whether the
backend is reachable.

### `POST /api/cutout`

The request is a multipart form.

| Part | Kind | Contents |
| --- | --- | --- |
| `image` | file | The picture, PNG or JPEG |
| `mask` | file, repeated | One PNG per selected person, the same size as the picture. White is the person, black is not, grey is the soft outline |
| `edges` | text | `soft` or `hard` |

Why a multipart form (implementation choice): it is the standard way for a
browser to send files, and the files travel as raw bytes with no size
overhead.

Why one mask per person, as PNG: decisions 6 and 8. Why `edges` is sent with
soft masks: decision 7.

The reply is JSON.

```json
{
  "width": 1920,
  "height": 1080,
  "combined": "<base64 PNG with every selected person>",
  "people": ["<base64 PNG for the first mask>", "<base64 PNG for the second>"]
}
```

Why both a combined cutout and one per person: decision 20.

Why JSON with base64 (implementation choice): the reply holds several
pictures, and a JSON list is the simplest thing for the frontend to read.
Base64 makes each picture about a third larger. A 1920 by 1080 frame with two
people came to about 3 MB, which is acceptable here. A production service
would store the files and return links.

Why `people` is matched by order (implementation choice): the frontend already
knows which person each mask was for, so the backend does not need person
numbers, and there is nothing extra to send or validate.

Why per-person cutouts are the full picture size (implementation choice): each
person stays in their original position, so the cutouts can be layered back
together in an editor. Trimming to the person is a possible later option.

Errors use the status and message below, always as `{ "error": "..." }`.

| Status | When |
| --- | --- |
| 400 | Not a multipart form, image missing, image not PNG or JPEG, no masks, more than 20 masks, mask size does not match, unknown `edges`, a file that cannot be decoded |
| 413 | Any file over 10 MB |
| 500 | Anything unexpected. The details are logged and the reply is a general message |

Why 10 MB: decision 13.

Why a limit of 20 masks (implementation choice): each mask is decoded to a
full-size picture in memory, so an unlimited count would let one request use
unlimited memory. Twenty is far more people than the samples contain.

Why unexpected errors get a general message (implementation choice): internal
error text can reveal file paths or library details, so it stays in the log.

## The handler

`postCutout` in `cutout.handler.ts` reads the form one part at a time. It
keeps the `image` file, collects every `mask` file, and reads the `edges`
text. It then checks that the image is present and `edges` is a known value,
calls the service, and turns the returned PNG bytes into base64.

It checks the image's declared type (PNG or JPEG) and leaves the real check to
the service, which fails cleanly if the bytes are not an image.

Why (implementation choice): the declared type is a quick first filter, but a
sender can declare anything, so decoding is the check that counts.

It reads every file part fully, including ones with unknown names.

Why (implementation choice): an upload is a stream, and a part that is never
read stalls the request.

It translates the upload plugin's "file too large" and "too many files" errors
into the project's own messages.

Why (implementation choice): the plugin's wording is terse ("request file too
large"), and the frontend shows these messages to the user as they are.

## The service

`createCutouts` in `cutout.service.ts` does the image work with `sharp`.

Why sharp: decision 5.

1. **Reject an empty selection.** No masks is a `ValidationError`.

2. **Decode the picture** to red, green, blue and alpha values for each pixel
   (`readPicture`). A sideways phone photo is turned upright first.

   Why turn it (implementation choice): the browser turns such photos before
   it builds the masks. Without the same turn here, the mask sizes would not
   match the picture, or would land sideways.

   Why keep an alpha value (implementation choice): a PNG that already has
   see-through areas should keep them.

3. **Decode each mask** to one value per pixel (`readMask`) and check that its
   width and height equal the picture's.

   Why only the first colour channel is read (implementation choice): a
   browser canvas saves a grey picture as full colour, with the same value in
   red, green and blue. Reading one channel handles that and a true greyscale
   PNG alike.

   Why a size mismatch is an error and the mask is not resized
   (implementation choice): a mismatch means something went wrong upstream,
   such as a rotation applied on one side only. Resizing would hide the bug
   and produce a cutout in the wrong place.

4. **Sharpen if edges are hard.** Every mask value becomes 255 if it is 128 or
   more, and 0 otherwise.

   Why here and not in the browser: decision 7. The browser always sends soft
   values, so one upload can produce either result.

5. **Combine the masks.** For each pixel the combined mask takes the largest
   value among the people.

   Why the largest value (implementation choice): where two people overlap, a
   pixel belongs in the result if either person covers it. Adding the values
   would overshoot, and averaging would fade people where they do not overlap.

6. **Apply each mask** (`applyMask`). A pixel's new alpha is the mask value
   multiplied by the picture's own alpha. Pixels whose alpha is zero are left
   completely blank. The result is saved as a PNG. This runs once for the
   combined mask and once per person.

   Why PNG: it is the common picture format that stores transparency exactly.

   Why removed pixels are blanked (implementation choice): a transparent pixel
   can still hold its original colour, and an image editor can bring it back.
   Blanking means the removed background is really gone. It also makes the
   file much smaller.

All the cutouts are saved at the same time.

Why (implementation choice): saving a PNG is the slow step, and `sharp` does
it off the main thread, so several can run side by side.

## Errors

`errors.ts` defines `AppError`, which carries a status code, and two kinds of
it: `ValidationError` (400) and `TooLargeError` (413). The error handler in
`app.ts` sends an `AppError` with its own status and message, sends Fastify's
own 4xx errors the same way, and turns everything else into a 500 with a
general message.

## Running it

The backend runs TypeScript directly with `tsx`, and `npm run dev` restarts it
when a file changes. It listens on `127.0.0.1:3001`, and the frontend's dev
server forwards `/api` requests to it.

Why no build step (implementation choice): one command starts it, which suits
a project reviewers have to run. A production service would compile first.

Why `127.0.0.1` (implementation choice): the backend is reachable from this
machine only, which is the safe default for development.

Why a forwarding proxy and no CORS setup (implementation choice): the browser
sees one address for both halves, so no cross-site permissions are needed.

## Testing

`test/cutout.service.test.ts` calls `createCutouts` directly on tiny pictures
(mostly 2 by 2 pixels) made in the test, where every expected value can be
written out by hand. It covers soft and hard edges, overlapping masks, order
of the per-person results, a JPEG, a mask saved as a colour picture, a
sideways photo, a picture that was already transparent, and each rejection.

`test/cutout.test.ts` sends real multipart requests to the app in memory and
checks the status codes and messages, including the 10 MB and 20 mask limits.

`test/health.test.ts` covers the health check and unknown addresses.

## What was decided and what was chosen while building

Recorded decisions that shape the backend: 5, 6, 7, 8, 13, 18 and 20.

Everything marked "implementation choice" above was decided while building.

## Known limits

- The whole request and every decoded picture are held in memory. A 1920 by
  1080 picture is about 8 MB decoded, plus about 2 MB per mask. That is fine
  for one user and would need streaming or a queue under real load.
- The 10 MB limit is per file. A request with 20 masks could carry far more
  than 10 MB in total.
- There is no limit on how many requests one sender can make.
- There is no login. Anyone who can reach the server can use it.
- Nothing is stored, so a result cannot be fetched again later.
