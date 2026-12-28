import { expect, test } from "@playwright/test";
import { WebSocket } from "ws";
import {
  FAKE_LEASE_ID,
  FAKE_LEASE_KEYS,
  FAKE_SESSION_UUID,
  FAKE_TRANSCRIPT,
  startFakeServer,
  type FakeServer,
} from "./fake-server";

let fakeServer: FakeServer;

test.beforeEach(async () => {
  fakeServer = await startFakeServer();
});

test.afterEach(async () => {
  await fakeServer.close();
});

const openSoniox = async ({
  key,
}: {
  key: string;
}): Promise<{ socket: WebSocket; replies: unknown[] }> => {
  const socket = new WebSocket(fakeServer.sonioxUrl, {
    headers: { Authorization: `Bearer ${key}` },
  });
  const replies: unknown[] = [];
  socket.on("message", (raw: Buffer) =>
    replies.push(JSON.parse(raw.toString())),
  );
  await new Promise<void>((resolve, reject) => {
    socket.once("open", () => resolve());
    socket.once("error", reject);
  });
  return { socket, replies };
};

test("an unknown HTTP request is recorded and answered 404", async () => {
  const response = await fetch(`${fakeServer.url}/api/unknown?x=1`, {
    method: "POST",
  });

  expect(response.status).toBe(404);
  expect(fakeServer.unknownRequests).toEqual([
    { kind: "http", method: "POST", url: "/api/unknown?x=1" },
  ]);
});

test("the lease route answers a lease with a key per stream and records the request", async () => {
  const response = await fetch(`${fakeServer.url}/api/stt/lease`, {
    method: "POST",
    headers: { "X-Session-UUID": FAKE_SESSION_UUID },
    body: "{}",
  });

  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({
    ok: true,
    leaseId: FAKE_LEASE_ID,
    leaseSeconds: 300,
    keys: FAKE_LEASE_KEYS,
  });
  expect(fakeServer.leaseRequests).toHaveLength(1);
});

test("the lease route answers 404 NOT_FOUND to a request without the fake session", async () => {
  const response = await fetch(`${fakeServer.url}/api/stt/lease`, {
    method: "POST",
  });

  expect(response.status).toBe(404);
  expect(await response.json()).toEqual({
    ok: false,
    code: "NOT_FOUND",
    message: "Session not found",
  });
});

test("ending a lease is recorded with the desktop's seconds", async () => {
  const response = await fetch(
    `${fakeServer.url}/api/stt/lease/${FAKE_LEASE_ID}/end`,
    {
      method: "POST",
      headers: { "X-Session-UUID": FAKE_SESSION_UUID },
      body: JSON.stringify({ seconds: { me: 3, them: 3 } }),
    },
  );

  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ ok: true, givenBackSeconds: 0 });
  expect(fakeServer.leaseEnds).toEqual([
    { leaseId: FAKE_LEASE_ID, body: { seconds: { me: 3, them: 3 } } },
  ]);
  expect(fakeServer.unknownRequests).toEqual([]);
});

test("a Soniox connection without a lease key is recorded and refused", async () => {
  const socket = new WebSocket(fakeServer.sonioxUrl);
  await new Promise((resolve) => socket.once("error", resolve));

  expect(fakeServer.unknownRequests).toEqual([
    { kind: "websocket", url: "/soniox" },
  ]);
});

test("Soniox sends the transcript on the first microphone audio and finishes on the end frame", async () => {
  const me = await openSoniox({ key: FAKE_LEASE_KEYS.me });
  const them = await openSoniox({ key: FAKE_LEASE_KEYS.them });

  me.socket.send(JSON.stringify({ model: "stt-rt-v6" }));
  them.socket.send(JSON.stringify({ model: "stt-rt-v6" }));
  them.socket.send(Buffer.alloc(3200));
  me.socket.send(Buffer.alloc(3200));
  me.socket.send(Buffer.alloc(3200));
  me.socket.send(JSON.stringify({ type: "keepalive" }));
  me.socket.send("");
  them.socket.send("");

  await expect.poll(() => me.replies.length).toBe(2);
  expect(me.replies).toEqual([
    {
      tokens: [
        { text: FAKE_TRANSCRIPT, is_final: true },
        { text: "<end>", is_final: true },
      ],
    },
    { tokens: [], finished: true },
  ]);
  await expect.poll(() => them.replies.length).toBe(1);
  expect(them.replies).toEqual([{ tokens: [], finished: true }]);
  expect(fakeServer.sonioxAudio).toEqual({ me: 2, them: 1 });
  expect(fakeServer.micChunks).toEqual([{ bytes: 3200 }, { bytes: 3200 }]);
  expect(fakeServer.unknownRequests).toEqual([]);
});

test("a Soniox message the fake does not know is recorded", async () => {
  const { socket } = await openSoniox({ key: FAKE_LEASE_KEYS.me });

  socket.send(JSON.stringify({ type: "PING" }));
  socket.send("not json");

  await expect.poll(() => fakeServer.unknownRequests.length).toBe(2);
  expect(fakeServer.unknownRequests).toEqual([
    { kind: "soniox", message: '{"type":"PING"}' },
    { kind: "soniox", message: "not json" },
  ]);
  socket.close();
});
