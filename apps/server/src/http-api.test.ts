import test from "node:test";
import assert from "node:assert/strict";
import type { IncomingHttpHeaders } from "node:http";
import { createGameApplication } from "./game-application.js";
import { createGameHttpServer } from "./http-api.js";

const validAuthenticator = async (headers: IncomingHttpHeaders) =>
  headers.authorization === "Bearer player-1" ? { playerId: "player-1" } : undefined;

test("game interaction discovery requires an authenticated actor", async () => {
  const server = createGameHttpServer({
    application: createGameApplication(),
    authenticate: validAuthenticator,
  });
  try {
    const denied = await server.inject({
      method: "GET",
      url: "/v1/world/targets/node.oak-01/interactions",
    });
    assert.equal(denied.statusCode, 401);
    assert.deepEqual(denied.json(), { error: { code: "UNAUTHENTICATED" } });

    const allowed = await server.inject({
      method: "GET",
      url: "/v1/world/targets/node.oak-01/interactions",
      headers: { authorization: "Bearer player-1" },
    });
    assert.equal(allowed.statusCode, 200);
    assert.deepEqual(allowed.json().map((item: { id: string }) => item.id), ["interaction.gather-wood"]);
  } finally {
    await server.close();
  }
});

test("authenticated command uses the actor from authentication, not request data", async () => {
  const application = createGameApplication();
  const server = createGameHttpServer({ application, authenticate: validAuthenticator });
  try {
    const response = await server.inject({
      method: "POST",
      url: "/v1/interactions/interaction.gather-wood/execute",
      headers: { authorization: "Bearer player-1" },
      payload: {
        targetId: "node.oak-01",
        expectedTargetVersion: 1,
        idempotencyKey: "api-gather-001",
      },
    });
    assert.equal(response.statusCode, 200);
    const result = response.json();
    assert.equal(result.current.node.remaining, 1);
    assert.equal(result.current.inventory.items["item.wood"], 1);

    const state = await application.readWorld();
    assert.equal(state.inventories["player-1"]?.items["item.wood"], 1);
    assert.equal(state.inventories["player-2"], undefined);

    const forgedActor = await server.inject({
      method: "POST",
      url: "/v1/interactions/interaction.gather-wood/execute",
      headers: { authorization: "Bearer player-1" },
      payload: {
        targetId: "node.oak-01",
        expectedTargetVersion: 2,
        idempotencyKey: "forged-actor",
        playerId: "player-2",
      },
    });
    assert.equal(forgedActor.statusCode, 400);
    assert.deepEqual(forgedActor.json(), { error: { code: "INVALID_REQUEST" } });
  } finally {
    await server.close();
  }
});

test("request schemas reject unknown capability fields and unsafe versions", async () => {
  const server = createGameHttpServer({
    application: createGameApplication(),
    authenticate: validAuthenticator,
  });
  try {
    const forgedCapability = await server.inject({
      method: "POST",
      url: "/v1/interactions/interaction.gather-wood/execute",
      headers: { authorization: "Bearer player-1" },
      payload: {
        targetId: "node.oak-01",
        expectedTargetVersion: 1,
        idempotencyKey: "forged-capability",
        capabilityId: "world.admin",
      },
    });
    assert.equal(forgedCapability.statusCode, 400);

    const unsafeVersion = await server.inject({
      method: "POST",
      url: "/v1/interactions/interaction.gather-wood/execute",
      headers: { authorization: "Bearer player-1" },
      payload: {
        targetId: "node.oak-01",
        expectedTargetVersion: 9007199254740992,
        idempotencyKey: "unsafe-version",
      },
    });
    assert.equal(unsafeVersion.statusCode, 400);
  } finally {
    await server.close();
  }
});

test("domain conflicts map to stable HTTP status and error codes", async () => {
  const server = createGameHttpServer({
    application: createGameApplication(),
    authenticate: validAuthenticator,
  });
  try {
    const stale = await server.inject({
      method: "POST",
      url: "/v1/interactions/interaction.gather-wood/execute",
      headers: { authorization: "Bearer player-1" },
      payload: {
        targetId: "node.oak-01",
        expectedTargetVersion: 2,
        idempotencyKey: "stale-api-command",
      },
    });
    assert.equal(stale.statusCode, 409);
    assert.deepEqual(stale.json(), { error: { code: "STALE_TARGET_VERSION" } });

    const missingInteraction = await server.inject({
      method: "POST",
      url: "/v1/interactions/not-published/execute",
      headers: { authorization: "Bearer player-1" },
      payload: {
        targetId: "node.oak-01",
        expectedTargetVersion: 1,
        idempotencyKey: "unknown-interaction",
      },
    });
    assert.equal(missingInteraction.statusCode, 404);
    assert.deepEqual(missingInteraction.json(), { error: { code: "INTERACTION_NOT_PUBLISHED" } });
  } finally {
    await server.close();
  }
});

test("reusing an idempotency key for another interaction maps to conflict", async () => {
  const server = createGameHttpServer({
    application: createGameApplication(),
    authenticate: validAuthenticator,
  });
  try {
    const first = await server.inject({
      method: "POST",
      url: "/v1/interactions/interaction.gather-wood/execute",
      headers: { authorization: "Bearer player-1" },
      payload: {
        targetId: "node.oak-01",
        expectedTargetVersion: 1,
        idempotencyKey: "reused-api-key",
      },
    });
    assert.equal(first.statusCode, 200);

    const second = await server.inject({
      method: "POST",
      url: "/v1/interactions/interaction.gather-berries/execute",
      headers: { authorization: "Bearer player-1" },
      payload: {
        targetId: "node.berry-01",
        expectedTargetVersion: 1,
        idempotencyKey: "reused-api-key",
      },
    });
    assert.equal(second.statusCode, 409);
    assert.deepEqual(second.json(), { error: { code: "IDEMPOTENCY_KEY_REUSED" } });
  } finally {
    await server.close();
  }
});

test("authenticated player identifiers are normalized and bounded", async () => {
  const application = createGameApplication();
  const server = createGameHttpServer({
    application,
    authenticate: async (headers) => {
      if (headers.authorization === "Bearer padded") return { playerId: "  player-1  " };
      if (headers.authorization === "Bearer oversized") return { playerId: "x".repeat(129) };
      return undefined;
    },
  });
  try {
    const accepted = await server.inject({
      method: "POST",
      url: "/v1/interactions/interaction.gather-wood/execute",
      headers: { authorization: "Bearer padded" },
      payload: {
        targetId: "node.oak-01",
        expectedTargetVersion: 1,
        idempotencyKey: "normalized-actor",
      },
    });
    assert.equal(accepted.statusCode, 200);
    assert.equal(accepted.json().current.inventory.items["item.wood"], 1);
    assert.equal((await application.readWorld()).inventories["player-1"]?.items["item.wood"], 1);

    const rejected = await server.inject({
      method: "GET",
      url: "/v1/world/targets/node.oak-01/interactions",
      headers: { authorization: "Bearer oversized" },
    });
    assert.equal(rejected.statusCode, 401);
  } finally {
    await server.close();
  }
});

test("malformed JSON and unknown routes use stable sanitized error envelopes", async () => {
  const server = createGameHttpServer({
    application: createGameApplication(),
    authenticate: validAuthenticator,
  });
  try {
    const malformed = await server.inject({
      method: "POST",
      url: "/v1/interactions/interaction.gather-wood/execute",
      headers: {
        authorization: "Bearer player-1",
        "content-type": "application/json",
      },
      payload: "{",
    });
    assert.equal(malformed.statusCode, 400);
    assert.deepEqual(malformed.json(), { error: { code: "INVALID_REQUEST" } });

    const missing = await server.inject({
      method: "GET",
      url: "/v1/not-a-route",
      headers: { authorization: "Bearer player-1" },
    });
    assert.equal(missing.statusCode, 404);
    assert.deepEqual(missing.json(), { error: { code: "NOT_FOUND" } });

  } finally {
    await server.close();
  }
});

test("request size and media type limits return stable error codes", async () => {
  const server = createGameHttpServer({
    application: createGameApplication(),
    authenticate: validAuthenticator,
  });
  try {
    const unauthenticatedOversized = await server.inject({
      method: "POST",
      url: "/v1/interactions/interaction.gather-wood/execute",
      headers: { "content-type": "application/json" },
      payload: JSON.stringify({ padding: "x".repeat(17_000) }),
    });
    assert.equal(unauthenticatedOversized.statusCode, 401);
    assert.deepEqual(unauthenticatedOversized.json(), { error: { code: "UNAUTHENTICATED" } });

    const oversized = await server.inject({
      method: "POST",
      url: "/v1/interactions/interaction.gather-wood/execute",
      headers: {
        authorization: "Bearer player-1",
        "content-type": "application/json",
      },
      payload: JSON.stringify({
        targetId: "node.oak-01",
        expectedTargetVersion: 1,
        idempotencyKey: "oversized-body",
        padding: "x".repeat(17_000),
      }),
    });
    assert.equal(oversized.statusCode, 413);
    assert.deepEqual(oversized.json(), { error: { code: "REQUEST_TOO_LARGE" } });

    const unsupported = await server.inject({
      method: "POST",
      url: "/v1/interactions/interaction.gather-wood/execute",
      headers: {
        authorization: "Bearer player-1",
        "content-type": "application/xml",
      },
      payload: "not-json",
    });
    assert.equal(unsupported.statusCode, 415);
    assert.deepEqual(unsupported.json(), { error: { code: "UNSUPPORTED_MEDIA_TYPE" } });
  } finally {
    await server.close();
  }
});

test("unexpected authentication failures return a sanitized server error", async () => {
  const server = createGameHttpServer({
    application: createGameApplication(),
    authenticate: async () => { throw new Error("private authentication backend detail"); },
  });
  try {
    const response = await server.inject({
      method: "GET",
      url: "/v1/world/targets/node.oak-01/interactions",
      headers: { authorization: "Bearer invalid" },
    });
    assert.equal(response.statusCode, 500);
    assert.deepEqual(response.json(), { error: { code: "INTERNAL_ERROR" } });
    assert.equal(response.body.includes("private authentication backend detail"), false);
  } finally {
    await server.close();
  }
});

test("cookie-authenticated commands enforce trusted origins but allow non-browser clients", async () => {
  const application = createGameApplication();
  const server = createGameHttpServer({
    application,
    authenticate: validAuthenticator,
    isTrustedOrigin: (origin) => origin === "https://game.example",
  });

  try {
    const command = {
      targetId: "node.oak-01",
      expectedTargetVersion: 1,
      idempotencyKey: "origin-check-001",
    };
    const untrusted = await server.inject({
      method: "POST",
      url: "/v1/interactions/interaction.gather-wood/execute",
      headers: {
        authorization: "Bearer player-1",
        origin: "https://evil.example",
      },
      payload: command,
    });
    assert.equal(untrusted.statusCode, 403);
    assert.deepEqual(untrusted.json(), { error: { code: "UNTRUSTED_ORIGIN" } });

    const malformed = await server.inject({
      method: "POST",
      url: "/v1/interactions/interaction.gather-wood/execute",
      headers: {
        authorization: "Bearer player-1",
        origin: "null",
      },
      payload: command,
    });
    assert.equal(malformed.statusCode, 403);

    const trusted = await server.inject({
      method: "POST",
      url: "/v1/interactions/interaction.gather-wood/execute",
      headers: {
        authorization: "Bearer player-1",
        origin: "https://game.example",
      },
      payload: command,
    });
    assert.equal(trusted.statusCode, 200);

    const nonBrowser = await server.inject({
      method: "POST",
      url: "/v1/interactions/interaction.gather-wood/execute",
      headers: { authorization: "Bearer player-1" },
      payload: {
        targetId: "node.oak-01",
        expectedTargetVersion: 2,
        idempotencyKey: "origin-check-002",
      },
    });
    assert.equal(nonBrowser.statusCode, 200);
  } finally {
    await server.close();
  }
});
