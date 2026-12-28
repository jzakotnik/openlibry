# Docker installation test

Installs OpenLibry with Docker the way a user does and tests it with a real
browser over the machine's network address, not `localhost`. It looks for
problems with volumes, networking and configuration. The app's features are
covered by the Cypress suite in `cypress/`.

This folder is not part of the app. It has its own `package.json` and is left
out of the Docker image.

## Run it

Needs Node 22 or newer, Docker with the compose plugin, and `openssl`.

```bash
cd scripts/docker-test
npm ci
npx playwright install --with-deps chromium
npm test                          # the published :latest image
docker build -t openlibry:test ../..
IMAGE=openlibry:test npm test     # your own build
npm test -- guide https           # only some scenarios
```

Each scenario gets its own temporary folder and compose project, so an
existing installation on the same machine is not touched. It needs ports 3300
and 3443 (`PORT`, `HTTPS_PORT`). Set `HOST` if the wrong network address is
picked.

It also runs on a 64-bit Raspberry Pi with Raspberry Pi OS.

## Scenarios

| Name           | What it checks                                                        |
| -------------- | --------------------------------------------------------------------- |
| `compose-only` | The repository's `docker-compose.yml` alone: permission hint, styles  |
| `guide`        | The container guide step by step; data survives removing the container |
| `custom-files` | Own files in `database/custom` are used                               |
| `https`        | Behind the nginx config of the SSL guide, with a 9 MB upload          |
| `update`       | Data survives the step from `:release` to the image under test        |
| `wrong-url`    | `NEXTAUTH_URL` left at `localhost`, opened by IP                      |

The compose file and the nginx config are read from the guides, so a guide
that no longer works fails the test. CI runs on Linux only. Docker Desktop
(Windows, macOS) shares folders differently, so run it there by hand before a
release.

## Check a running installation

Read-only, from any computer that can reach it:

```bash
node check.mjs http://raspberrypi:3000
OPENLIBRY_USER=me OPENLIBRY_PASSWORD=secret node check.mjs https://library.example.org
```
