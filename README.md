# Response Dispatch · Connected demo

This package adds a three-role entry point and shared dispatch APIs while preserving the existing Dispatcher screen in `site/dispatcher.html`.

## Quick overview

- `site/index.html` opens the **Log in as** role chooser.
- **Dispatcher** opens the existing dispatch dashboard, with a separate floating team communications panel.
- **Patient** opens a red-tinted request, map, message, call and timeline view.
- **Ambulance crew member** opens a blue-tinted assignment, map, message, call and timeline view.
- Incident updates, messages, call signaling, active presence and opt-in device location are stored through a Netlify Function and Netlify Blobs when the backend is deployed.
- The client refreshes shared call and presence state about once a second. WebRTC offers are sent immediately and ICE candidates are relayed as they arrive.

## Netlify Drop preview

To publish a static preview, extract the ZIP and drag the included `site` folder to Netlify Drop. The three portals and sample interactions open without a build step. In this static mode, shared data uses the same browser's local storage; it is not shared with other devices and the Netlify API is not deployed.

## Deploy the shared backend

Netlify Drop is only the static preview path. To publish the Function and persistent shared data, use Netlify CLI from this project root with Node.js 22.12 or later:

```sh
npm install
npx netlify login
npx netlify link
npx netlify deploy --prod
```

When prompted, link the existing site you want to update. The supplied live site is not changed by this ZIP. The deploy must include both `site/` and `netlify/functions/`; deploying only the `site` folder leaves cross-device collaboration unavailable.

For a local shared-backend preview, run `npm install` and `npx netlify dev`, then open the local address shown by the CLI.

## Shared API routes

- `GET /api/state` returns incidents and ambulance records, including recent opted-in positions.
- `GET /api/collaboration?userId=...&role=...` returns active demo participants, messages, call records and recent timeline events.
- `POST /api/incidents` creates an incident; the existing Dispatcher form also uses this route.
- `POST /api/incidents/:id/assign` and `PATCH /api/incidents/:id/status` update dispatch and crew actions.
- `POST /api/messages` stores role-to-role or group messages.
- `POST /api/calls`, `GET /api/calls/:id` and `PATCH /api/calls/:id` store voice-call offers, answers and status.
- `POST /api/presence` records an active demo session. `POST /api/locations` stores device coordinates after the user starts GPS sharing.
- `GET /api/health` reports whether the Function is responding.

## Location, maps, ETA and voice

- Location sharing is off by default. A Patient or Crew member must choose the location button and grant browser permission. Updates are sent while the page is open, then appear on the Dispatcher map and relevant portal maps. Browser location requires HTTPS and permission; accuracy depends on the device and its location providers.
- The map uses OpenStreetMap tiles with Bengaluru sample facilities. The dotted line and ETA are approximate estimates based on straight-line distance and a fixed speed/buffer. They do not use a verified road route, live traffic, a cellular network API or an ambulance tracking device.
- Voice calls use browser WebRTC audio and the API as a signaling relay. Users must be logged into the same deployed app and allow microphone access. The included STUN configuration is only suitable for a demo; some networks require an authorized TURN relay for a reliable connection. This is not a telephone service and cannot call a phone number.
- Emergency sounds are behind an **Enable alerts** control because browsers may block sound until a user interacts with the page. A call alarm appears in the receiving portal when its page is open.

## Demo and safety limits

The role picker is a **demo role selector, not identity verification**. It has no password, authorization or account provisioning. The API does not authenticate callers, so its records and location data must be treated as public demo data. Sample names, incident records and positions are fictional. Do not enter real patient details or use this prototype for emergency response.

Before any real use, the project needs an identity provider, role-based access controls, private data authorization, audit and retention rules, verified map/routing provider, authorized STUN/TURN service, secured call setup, privacy/security review and operational validation. Do not expose long-lived TURN credentials in static JavaScript.

## Added helpful extras

- Call and incident timelines in all three roles.
- Alert-sound opt-in and visible incoming-call / incident banners.
- Crew assignment acceptance and sequential En route → On scene → Resolved updates.
- Map controls that distinguish live, opted-in GPS from sample positions, plus device-location sharing controls.
- A local same-browser fallback for a quick role walkthrough before the shared backend is deployed.
- Patient and Crew views include a floating Calls & messages button that opens a larger communication panel.

## Troubleshooting backend storage

- Open `https://YOUR-SITE.netlify.app/api/health`. It should return JSON with `"ok":true` and `"storage":"reachable"`.
- If a call says no dispatcher is logged in while the Dispatcher page is open, check the Dispatcher communication panel's connection status. A failed presence write means its online record was not saved.
- If the API reports `Netlify Blobs authentication expired`, open the Netlify project environment variables and remove `NETLIFY_BLOBS_CONTEXT` only if someone manually added an old value. This project uses the `@netlify/blobs` Function integration, where Netlify provides the store credentials automatically. Redeploy the full project after correcting any manually overridden value.
- Calls now use trickle ICE and shorter polling. Microphone permission, network restrictions and the absence of a TURN relay can still affect connection time.
