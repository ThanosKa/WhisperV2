# Research: STT relay, keep or replace

Ticket: [03-stt-relay-options](../issues/03-stt-relay-options.md). Researched 2026-11-22.

This file sets out the facts and trade-offs. It does not pick an option. The owner decides.

Words used below:

- **Relay**: the small server in `../websocket` that sits between the desktop app and Soniox.
- **Stream**: one live audio feed to Soniox. The app sends two: `me` (microphone) and `them` (system audio).
- **Listening-hour**: one hour of a live session with both streams running. It is 2 Soniox stream-hours, and it uses 7,200 seconds of the user's daily quota (the relay counts both streams).
- **Temporary key**: a short-lived Soniox key that WhisperAPP would create and hand to the desktop, so the real key never leaves the server.
- **Durable Object (DO)**: a Cloudflare object that holds state and open WebSockets in one place.
- **Lease**: a temporary key that allows only a fixed number of minutes of streaming. WhisperAPP charges those minutes to the user when it hands the key out.

## 1. How it works today

### Desktop (WhisperV2)

- The relay URL is a Railway host hard-coded as the default: `wss://websocket-production-395f.up.railway.app` (`src/features/listen/stt/sttService.js:13`, `src/features/common/config/config.js:15`). Builds that are already installed keep calling this host, so no option can take it down until old builds stop being used.
- One WebSocket carries both streams. It sends the header `X-Session-UUID` (`sttService.js:365-377`), then `OPEN` with `streams: ['me','them']` (`sttService.js:380-386`), then base64 PCM 16 kHz `AUDIO` messages tagged by stream (`sttService.js:519-538`). Audio goes out in 0.1 s chunks, so 10 messages per second per stream (`src/ui/listen/audioCore/listenCapture.js:30-31`, `sttService.js:632-636`).
- Close code `4429` means the quota is used up. The app reads `resetAt` from the close reason (`sttService.js:483-492`).
- **No reconnect during a session.** If the socket closes, the app clears its state and shows "Relay disconnected" (`sttService.js:494-500`). Retries happen only at start and at resume: 10 tries, 300 ms apart (`src/features/listen/listenService.js:347-365`, `:717-730`).
- The app auto-updates through `electron-updater` (`src/index.js:204-207`), but nothing forces old builds to update.

### Relay (`../websocket`, about 1,420 lines)

- **Session check**: on `OPEN`, it POSTs to `WhisperAPP /api/internal/session/validate` with `X-Session-UUID` and `X-Internal-API-Key` (`src/session/sessionValidation.ts:87-119`). A 429 closes with `4429`, other failures close with `4401` (`src/index.ts:372-424`).
- **Streams**: one upstream Soniox WebSocket per stream (`src/index.ts:425-448`, `src/providers/soniox.ts:74-77`). The Soniox key is sent in the `Authorization` header (`soniox.ts:73-77`). That already meets the Soniox rule that, from 15 January 2027, refuses keys sent only in the config message ([Soniox WebSocket API](https://docs.soniox.com/stt/api-reference/websocket-api)).
- **Metering**: it counts the bytes of every `AUDIO` message as seconds (`bytes / 32000`) for both streams (`src/index.ts:530-534`), and flushes to `/api/internal/stt/usage` when 5 or more seconds are pending, or 5 seconds after the last flush (`src/index.ts:95-100`, `src/session/sttUsage.ts:39-77`). Two streams add 2 seconds of quota per wall-clock second, so in practice it flushes about every 2.5 s, roughly 1,440 POSTs per listening-hour.
- **Enforcement**: WhisperAPP is the authority. `/api/internal/stt/usage` adds the seconds (rounded up), then returns 429 once the user is over the limit (`WhisperAPP/src/app/api/internal/stt/usage/route.ts:98-153`). The relay then closes with `4429` (`src/index.ts:130-147`). The relay's own check compares this connection's seconds with the whole daily limit, not with what remains (`src/index.ts:537`, limit set at `:379`), so in practice only the 429 from WhisperAPP stops a session.
- Plan limits are 180 / 1,200 / 5,400 / 18,000 seconds per day (`WhisperAPP/src/lib/plans.ts:17-34`). A desktop session stays valid for 7 days (`WhisperAPP/src/lib/auth/session.utils.ts:6-11`).

### Weak spots in today's design (true for option (c), and worth fixing in any option that keeps a relay)

1. **Small metering leak.** Seconds still pending when the socket closes are never reported: only an explicit `CLOSE` message flushes them (`src/index.ts:613-618`), while a socket close does not (`:642-653`). A modified client that reconnects every few seconds could stream for free. Each reconnect costs a session check and two new Soniox streams, so the attack is noisy, but it is possible.
2. **Metering fails open.** If the usage POST fails with anything but 429 (for example WhisperAPP is down), the relay logs a warning and keeps streaming (`src/index.ts:149-152`). The seconds were already taken off the pending count (`:107`), so they are lost.
3. **Users are charged for dropped audio.** If Soniox closes a stream, the relay only sends `CLOSED` to the client (`src/index.ts:312-318`) and never reopens it. Later audio is still counted (`:530-534`) but silently dropped (`soniox.ts:243-245`).
4. **Deploys cut sessions.** The relay handles `SIGINT` only (`src/index.ts:664-667`). Railway stops the old deployment with `SIGTERM`, then `SIGKILL` ([Railway: deployment teardown](https://docs.railway.com/deployments/deployment-teardown)). Every redeploy drops live sessions, and the desktop does not reconnect.
5. **Outdated model.** The relay pins `stt-rt-v3` (`soniox.ts:7`). Soniox's changelog said v3 would be removed on 28 February 2026, with requests sent on to v4. v4 is now an alias for v5, and v5 is marked "Will be removed Dec 15, 2026" ([Soniox models](https://docs.soniox.com/stt/models)). Whichever part talks to Soniox should move to `stt-rt-v6` soon, whichever option is chosen.
6. **Unused Soniox features.** Soniox now supports resuming a stream on a new connection (`enable_reconnect`, `reconnect_token`, `last_seq`) ([Soniox WebSocket API](https://docs.soniox.com/stt/api-reference/websocket-api)). The relay does not use it.
7. **A 100 ms delay on every live result.** The relay holds each partial result for 100 ms before sending it on (`src/index.ts:254-266`).

## 2. Facts that hold for all options

- **Soniox price**: $0.12 per stream-hour for real-time STT (model `stt-rt-v6`), billed on tokens, about 30,000 input audio tokens per hour ([Soniox pricing](https://soniox.com/pricing)). That is **$0.24 per listening-hour** in every option. It is by far the largest cost.
- **Soniox limits** ([Soniox real-time limits](https://docs.soniox.com/stt/rt/limits-and-quotas)): 100 requests per minute and **10 concurrent streams** by default (both can be raised in the Console), and a fixed cap of 300 minutes per stream. With two streams per user, the default allows **5 users listening at once**, whatever the option. Check the real limit for this project in the Soniox Console.
- **Soniox location**: the default real-time host `stt-rt.soniox.com` is the US region. EU and Japan hosts need a project created in that region, after contacting Soniox ([Soniox data residency](https://soniox.com/docs/data-residency)).
- **Old desktop builds**: they keep calling the Railway host (section 1). Options (a) and (b) both need a desktop release, plus a period while Railway keeps running until old builds are gone. The host is a `*.up.railway.app` name, so it cannot be pointed at Cloudflare.

## 3. The options

### (a) Desktop connects straight to Soniox with temporary keys from WhisperAPP

**What Soniox offers** ([Create temporary API key](https://docs.soniox.com/stt/api-reference/auth/create_temporary_api_key), [Temporary API keys guide](https://docs.soniox.com/guides/temporary-api-keys), [Direct stream guide](https://docs.soniox.com/stt/guides/direct-stream)):

- `POST https://api.soniox.com/v1/auth/temporary-api-key` with `usage_type: "transcribe_websocket"` (yes, it works for real-time WebSocket STT).
- `expires_in_seconds`: 1 to 3,600. It only limits when the key can **open** a stream. It "does not terminate streams that are already open".
- `max_session_duration_seconds`: 1 to 18,000 (5 hours). It caps how long one stream opened with the key may run. When reached, STT gets the error `temp_api_key_session_expired` and the connection closes.
- `single_use`: the key can open only one stream.
- `client_reference_id` (up to 256 characters) is set by the server, cannot be changed by the client, and is written into Soniox usage logs.
- Soniox has no endpoint to revoke a temporary key. Creating keys counts toward the 100 requests per minute limit.
- Soniox usage logs (`GET /v1/usage-logs`) record duration and cost for each request, with `client_reference_id`, but "only successfully completed requests are logged" ([Soniox usage logs](https://docs.soniox.com/guides/usage-logs)). The docs do not say how quickly entries appear. They show what happened afterwards; they cannot stop a stream while it runs.

**Session check**: a new WhisperAPP route (for example `POST /api/stt/token`) checks `X-Session-UUID` with `checkDesktopSession()` (`WhisperAPP/src/lib/auth/desktopSession.ts:20-41`) and the STT quota with `readUsage()`. These are the same checks `/api/internal/session/validate` makes (`validate/route.ts:24-67`). Only then does it create the key.

**Metering for quotas**: WhisperAPP no longer sees the audio, so it must meter by what it hands out. Only one way keeps quotas server-controlled:

- **Leases.** Each key is `single_use`, and `max_session_duration_seconds` is set to a short lease (for example 5 minutes, never more than the remaining quota divided by 2). WhisperAPP charges the lease to the user when it creates the key. Before a lease ends, the desktop asks for a new key and switches to a new stream.
  - A user cannot go over quota: Soniox itself stops each stream at the lease length, and every lease is paid for in advance.
  - Honest users pay for unused lease time at the end of a session (up to one lease per stream), unless WhisperAPP later gives seconds back based on Soniox usage logs. Seconds given back based on what the desktop reports could be abused, because a modified client could report 0.
  - Switching streams every lease interval can split a sentence at the switch. The desktop has to open the new stream before closing the old one, and stitch the transcript.
- If the client reports its own usage instead (the way the relay reports it today), **a modified client can skip the quota**. Soniox would keep transcribing until the key's duration cap.

**Other bypass risks**: a user can copy the key and use it in another tool, for at most one lease that is already paid. A user could ask for many keys at once and use up the shared Soniox concurrency (10 streams), so the route needs a per-user limit on active leases.

**Cost**: no relay to host. WhisperAPP handles about 2 key requests per lease per user, instead of about 1,440 usage POSTs per listening-hour. Soniox is unchanged ($0.24 per listening-hour), plus the unused lease time charged to users (a quota cost, not a dollar cost).

**Latency**: the shortest path (desktop to Soniox US). It removes the relay hop and its 100 ms partial delay. Audio can go as raw binary instead of base64 JSON, which is about 25% fewer bytes.

**Two streams**: two direct Soniox sockets, one key each (`single_use`), or one key without `single_use`.

**Drops and reconnects**: a drop only involves the desktop and Soniox. Soniox's `enable_reconnect` resumes "using the same API key" within the idle timeout (up to 20 s). **The docs do not say whether that works with a `single_use` or expired temporary key**, or whether the 300-minute and lease clocks keep running ("doesn't reset the stream duration clock" is stated for reconnects in general). This needs a test before choosing (a). Quota-exhausted would come from Soniox as `temp_api_key_session_expired`, or from WhisperAPP refusing a new lease. The desktop would map these to today's quota screen.

**Code changes (rough)**:

- WhisperV2: replace the relay client in `sttService.js` (about lines 333-570) with a Soniox client: build the text from tokens and detect the end of an utterance (port `soniox.ts`, about 280 lines), keepalive, ask for leases and switch streams, handle quota errors. **Roughly 400-600 lines**, the largest change in any option, in a JavaScript file that ticket 04 plans to move to TypeScript.
- WhisperAPP: one new route plus tests, the `SONIOX_API_KEY` secret added to `cloudflare.config.ts` (env list, lines 24-51), and a way to charge leases through `recordUsage()`. Optionally a scheduled job that reads Soniox usage logs to give seconds back. **Roughly 150-300 lines.** The model and language settings can stay on the server if the route returns them with the key.
- websocket: no change. Keep it running for old builds, then delete the repo.

### (b) Move the relay to Cloudflare (Worker + Durable Object), next to WhisperAPP

**What Cloudflare offers**:

- A DO can be a WebSocket server and can open outbound WebSockets. "Hibernation is only supported when a Durable Object acts as a WebSocket server", and "Outgoing WebSockets do not hibernate" ([DO WebSockets](https://developers.cloudflare.com/durable-objects/best-practices/websockets/)). Since 19 June 2026, an open outbound WebSocket keeps the DO alive for up to 15 minutes without incoming traffic ([changelog](https://developers.cloudflare.com/changelog/post/2026-06-19-outbound-connections-keep-dos-alive/)). The desktop sends audio 20 times per second, so the DO is busy the whole session. **Hibernation saves nothing during a session.**
- CPU: 30 s by default for each incoming request or WebSocket message, and each message resets the timer. Received messages can be up to 32 MiB ([DO limits](https://developers.cloudflare.com/durable-objects/platform/limits/)). No wall-clock limit for connected clients ([Workers limits](https://developers.cloudflare.com/workers/platform/limits/)). A plain Worker without a DO gets only 10 ms CPU per invocation on the Free plan, and the docs do not say how a long WebSocket's CPU is counted. A DO is the safe choice.
- Outbound: `fetch(url, { headers: { Upgrade: "websocket" } })` then `resp.webSocket.accept()` ([Workers WebSockets](https://developers.cloudflare.com/workers/runtime-apis/websockets/)). The Soniox key can go in a fetch header or in the protocols list, both accepted by Soniox.
- Placement: a DO is created "close to where the initial `get()` request is made". A `locationHint` such as `enam` can put it near Soniox US. A DO does not move after it is created ([DO data location](https://developers.cloudflare.com/durable-objects/reference/data-location/)).
- Deploys: by default an active DO keeps its old code for up to 300 s, then "resets and adopts the new code" ([DO code updates](https://developers.cloudflare.com/durable-objects/deployments/durable-objects-code-updates/)). Cloudflare runtime updates give open WebSockets up to 20 minutes, then close them ([Workers limits](https://developers.cloudflare.com/workers/platform/limits/)). **Sessions still drop on deploys**, just as on Railway, so the desktop still needs to reconnect.

**Pricing** ([DO pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/), [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/)):

- Workers Paid costs at least $5 a month per account. It includes 1M DO requests, then $0.15 per million, and 400,000 GB-s, then $12.50 per million GB-s. Duration is billed on a fixed 128 MB. Incoming WebSocket messages are billed 20:1, outgoing messages are free, and there is no egress charge.
- Workers Free allows SQLite-backed DOs with 100,000 requests per day and 13,000 GB-s per day.
- Per listening-hour: 3,600 s × 0.125 GB = **450 GB-s**. 72,000 client messages ÷ 20 = **3,600 billed requests**. If messages coming back from Soniox also count as incoming (the docs do not say), it is up to about 7,200.
- Free plan ceiling: about **14-28 listening-hours per day** across all users.
- WhisperAPP looks like it runs on Workers Free: `WhisperAPP/vite.config.ts:49-50` mentions "the free plan's 10 ms". If so, the 1,440 usage POSTs per listening-hour that the relay sends today already count toward WhisperAPP's 100,000 Worker requests per day, about 69 listening-hours per day before anything else. This is true in options (b) and (c) alike. A DO could send its updates less often to lower it, but then it would stop users less quickly.

**Session check and metering**: the same as today. The DO calls the same two internal routes with `X-Internal-API-Key`, so WhisperAPP does not change. Optionally use a service binding, which keeps the traffic inside Cloudflare. No new bypass. The weak spots in section 1 move along unless they are fixed during the port (flush when the socket closes, stop counting once a stream is closed).

**Latency**: about the same as today if the DO is placed near Soniox, or one shorter leg if it is near the user. The 100 ms partial delay stays unless it is removed.

**Two streams**: one DO per desktop session, holding one client socket and two outbound Soniox sockets. Same protocol as today.

**Code changes (rough)**:

- websocket: port it to the Workers runtime. Replace the `ws` server and client with DO WebSockets and fetch-upgrade, and change the timers and `Buffer` use. Most of the logic in `index.ts` maps onto a DO class. **Roughly 400-700 lines touched**, plus Wrangler config and new tests.
- Where it lives: most simply as its own Worker in the same account. Putting it inside the WhisperAPP Worker means adding a DO export and WebSocket upgrade routing to the vinext entry (`cloudflare.config.ts:5-6` uses `vinext/server/fetch-handler`). vinext supports DO bindings, but a custom entry for upgrades has not been checked.
- WhisperV2: a one-line URL change if the protocol stays the same (`config.js:15`, `sttService.js:13`). Adding the missing reconnect is more work, but needed for deploys.
- WhisperAPP: none (optional service binding).
- Railway keeps running until old builds are gone.

### (c) Keep Railway as is

**Pricing** ([Railway pricing](https://railway.com/pricing)): the Hobby plan costs $5 a month and includes $5 of usage. Memory costs about $10 per GB-month, CPU about $20 per vCPU-month, egress $0.05 per GB. The plan this project uses, and its real memory and CPU use, are not in the repo. Check the Railway dashboard.

- Egress per listening-hour: the relay sends raw PCM to Soniox at 32,000 B/s per stream, so 64 KB/s, about 230 MB per hour, which is **about $0.0115 per listening-hour**. Transcripts and usage POSTs add little.
- An always-on Node process at about 150 MB and a small CPU share adds about $2-3 a month (an assumption to check).

**Railway limits** ([Railway specs and limits](https://docs.railway.com/networking/public-networking/specs-and-limits)): WebSockets over HTTP/1.1 "can stay open indefinitely, even while idle". No duration cap.

**Session check, metering, bypass**: as in section 1, including the small leak and failing open.

**Latency**: desktop to the Railway region (not recorded in the repo) to Soniox US, plus the 100 ms partial delay.

**Code changes**: none required. The weak spots in section 1 (model, `SIGTERM`, flush on close, counting dropped audio, desktop reconnect) are each small fixes of about 10-60 lines in `websocket`, plus a desktop reconnect in `sttService.js`.

## 4. Side by side

Rough monthly cost of the relay alone, without Soniox. Soniox is $24 / $240 / $2,400 at 100 / 1,000 / 10,000 listening-hours in every option.

| | (a) Direct with temporary keys | (b) Cloudflare DO | (c) Railway |
| --- | --- | --- | --- |
| 100 listening-h/month | about $0 | $5 (Paid minimum), or $0 on Free under the daily ceiling | about $5 (Hobby minimum) |
| 1,000 listening-h/month | about $0 | about $6-7 | about $14 |
| 10,000 listening-h/month | about $0 | about $61-67 | about $120+ |
| Who meters | WhisperAPP, by lease handed out | relay (DO), by bytes, as today | relay, by bytes |
| Can a modified client skip the quota? | No with leases (at most one paid lease). Yes if it reports its own usage | Same as today (small reconnect leak unless fixed) | Small reconnect leak today |
| Honest users pay for unused time | Up to one lease per stream per session, unless given back | No | No |
| Latency | Lowest: no hop, no 100 ms delay | About the same as today | Today's baseline |
| Two streams | Two direct sockets | One DO, two outbound sockets | As today |
| Drops and deploys | No relay deploys. Soniox reconnect with temporary keys not documented | Sessions drop on deploys (after up to 5 min). Desktop needs reconnect | Sessions drop on every redeploy (`SIGTERM` not handled). Desktop needs reconnect |
| Platforms to run | Soniox + Cloudflare | Soniox + Cloudflare | Soniox + Cloudflare + Railway |
| Change: WhisperV2 | Large (400-600 lines) | 1 line + reconnect | Reconnect only (optional) |
| Change: WhisperAPP | Medium (150-300 lines, new secret) | None | None |
| Change: websocket | None, then delete | Port (400-700 lines) | Small fixes (optional) |
| Railway still needed for old builds | Yes, for a while | Yes, for a while | Yes |

## 5. What would tip the choice

1. **Does Soniox reconnect work with temporary keys** (a `single_use` key, or one past `expires_in_seconds`), and can stream switches at lease boundaries be made seamless? If not, (a) means a split transcript every lease, or long leases that charge honest users more. Test it against Soniox, or ask support@soniox.com.
2. **How strict the quota must be.** If any bypass is unacceptable and charging unused time is also unacceptable, a relay ((b) or (c)) is the only fit. If "at most one 5-minute lease too much" is fine, (a) works.
3. **Usage volume.** Relay hosting is under $15 a month below about 1,000 listening-hours. Soniox costs 15-40 times more than any relay. Cost alone does not decide this unless volume grows a lot.
4. **The Cloudflare plan.** If the account stays on Workers Free, a DO relay stops at about 14-28 listening-hours per day. If WhisperAPP is on Free, today's usage POSTs already cap it near 69 listening-hours per day. Moving to Paid ($5 a month) removes both.
5. **The Soniox concurrency limit** (10 streams, so 5 users, by default). Every option hits it. Raise it in the Console before growth, whatever is chosen.
6. **Fewer platforms vs. less change.** (a) and (b) remove the Railway account once old builds are gone. (c) changes nothing but keeps three platforms.
7. **Where users are, and the Railway region.** Users far from both Railway and the US gain the most from (a). Find the region in the Railway dashboard.
8. **Timing with ticket 04.** The large (a) change lands in `sttService.js`, which the TypeScript move also rewrites. Doing them together, or one after the other, affects the effort.

## 6. Open questions this research could not answer

- Soniox reconnect behavior with temporary keys (above).
- Whether messages that Soniox sends back to a DO's outbound socket count as billed incoming messages.
- How quickly Soniox usage-log entries appear after a stream ends, and whether `GET /v1/usage-logs` can filter by `client_reference_id` (its reference page returned 404 at research time).
- The Railway plan, region, and real memory and CPU use of the relay.
- Whether the Cloudflare account is on Workers Free or Paid. The comment in `vite.config.ts:49-50` suggests Free.

## Sources

- Soniox: [Create temporary API key](https://docs.soniox.com/stt/api-reference/auth/create_temporary_api_key), [Temporary API keys guide](https://docs.soniox.com/guides/temporary-api-keys), [Direct stream guide](https://docs.soniox.com/stt/guides/direct-stream), [WebSocket API](https://docs.soniox.com/stt/api-reference/websocket-api), [Real-time limits and quotas](https://docs.soniox.com/stt/rt/limits-and-quotas), [Usage logs](https://docs.soniox.com/guides/usage-logs), [API reference index](https://docs.soniox.com/stt/api-reference), [Models](https://docs.soniox.com/stt/models), [Pricing](https://soniox.com/pricing), [Data residency](https://soniox.com/docs/data-residency)
- Cloudflare: [DO WebSockets](https://developers.cloudflare.com/durable-objects/best-practices/websockets/), [DO pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/), [DO limits](https://developers.cloudflare.com/durable-objects/platform/limits/), [DO code updates](https://developers.cloudflare.com/durable-objects/deployments/durable-objects-code-updates/), [DO data location](https://developers.cloudflare.com/durable-objects/reference/data-location/), [Outbound connections keep DOs alive (changelog)](https://developers.cloudflare.com/changelog/post/2026-06-19-outbound-connections-keep-dos-alive/), [Workers limits](https://developers.cloudflare.com/workers/platform/limits/), [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/), [Workers WebSockets](https://developers.cloudflare.com/workers/runtime-apis/websockets/)
- Railway: [Pricing](https://railway.com/pricing), [Specs and limits](https://docs.railway.com/networking/public-networking/specs-and-limits), [Deployment teardown](https://docs.railway.com/deployments/deployment-teardown)
- Code: WhisperV2 at branch `main` (`9ec6cd6`); `../websocket` at `2802950`; `../WhisperAPP` at `6c10175`.
