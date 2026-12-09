# Person Select

A small web app for cutting people out of a picture. Upload an image or a
video, a segmentation model finds the people in your browser, you choose who
to keep, and a backend returns PNGs with everything else transparent.

## Features

- Upload a PNG, JPEG or MP4 (up to 10 MB). For a video, scrub to a frame and
  use it as the picture.
- People are found in the browser with the YOLOv8n-seg model. Each person gets
  an outline and a number.
- Select one or more people by clicking them in the picture or in the list.
- Choose soft or hard edges for the cutout.
- Get one cutout with everyone selected and one cutout per person, each
  downloadable as a PNG with a transparent background.

## Tech stack

| Part | Built with |
| --- | --- |
| `frontend/` | Vite, React, TypeScript, Tailwind CSS, onnxruntime-web |
| `backend/` | Node, Fastify, TypeScript, sharp |

## Requirements

- Node 26 (the current LTS release)
- npm, which comes with Node

With nvm, run `nvm use` in this folder to pick up the version from `.nvmrc`.

## Install

From the top of the repo:

```
npm run install:all
```

This installs the dependencies for both `backend/` and `frontend/`.

## Run

Start each half in its own terminal:

```
npm run dev:backend
```

```
npm run dev:frontend
```

The backend listens on `http://127.0.0.1:3001`. The frontend prints its
address when it starts, normally `http://localhost:5173`. Open that address in
a browser. The frontend forwards `/api` requests to the backend, so both need
to be running.

Sample files to try are in `assets/`.

## Test

```
npm test
npm run typecheck
```

`npm test` runs the unit tests for both halves. The frontend also has
`npm run lint` and `npm run build`, run from inside `frontend/`.

## Project layout

```
frontend/
  src/
    components/          screens and controls
    hooks/               React hooks
    api/                 the one module that calls the backend
    lib/                 upload checks, encoding, and the detection pipeline
      segmentation/      letterbox, decode, duplicate removal, masks
  public/model/          the YOLOv8n-seg model file
backend/
  src/
    routes/              addresses and methods
    handlers/            read the request, shape the reply
    services/            the image work, with no HTTP in it
  test/
assets/                  sample videos and frames
```

## API

`GET /api/health` replies `{ "status": "ok" }`.

`POST /api/cutout` takes a multipart form:

| Part | Contents |
| --- | --- |
| `image` | The picture, PNG or JPEG |
| `mask` (repeated) | One PNG per selected person, the same size as the picture |
| `edges` | `soft` or `hard` |

It replies with JSON holding the cutouts as base64 PNGs: `combined`, and
`people` in the order the masks were sent.

## Model and licence note

The model file comes from the
[yolov8-seg-onnxruntime-web](https://github.com/Hyuto/yolov8-seg-onnxruntime-web)
project. The YOLOv8 weights are published by Ultralytics under AGPL-3.0.
