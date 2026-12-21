import type { IncomingHttpHeaders } from "node:http";
import Fastify, { type FastifyInstance } from "fastify";
import { z } from "zod";
import type { createGameApplication } from "./game-application.js";

export type AuthenticatedGameActor = Readonly<{ accountId?: string; playerId?: string }>;
export type AuthenticateGameRequest = (
  headers: IncomingHttpHeaders,
) => Promise<AuthenticatedGameActor | undefined>;

export type GameAuthHttpRequest = Readonly<{
  method: string;
  url: string;
  headers: IncomingHttpHeaders;
  body: unknown;
}>;

export type GameAuthHttpHandler = (request: GameAuthHttpRequest) => Promise<Response>;

type CharacterAccess = Readonly<{
  listSlots(accountId: string): Promise<readonly unknown[]>;
  createCharacter(accountId: string, displayName: string): Promise<unknown>;
}>;

type GameApplication = Pick<
  ReturnType<typeof createGameApplication>,
  "discoverInteractions" | "executeInteraction"
>;

const targetParamsSchema = z.object({
  targetId: z.string().trim().min(1).max(128),
}).strict();

const interactionParamsSchema = z.object({
  interactionId: z.string().trim().min(1).max(128),
}).strict();

const createCharacterBodySchema = z.object({ displayName: z.string().trim().min(1).max(32) }).strict();

const executeBodySchema = z.object({
  targetId: z.string().trim().min(1).max(128),
  expectedTargetVersion: z.number().int().safe().min(1),
  idempotencyKey: z.string().trim().min(1).max(128),
}).strict();

const statusByCode: Readonly<Record<string, number>> = Object.freeze({
  UNAUTHENTICATED: 401,
  CHARACTER_REQUIRED: 409,
  CHARACTER_LIMIT_REACHED: 409,
  CHARACTER_SLOT_LOCKED: 409,
  INVALID_REQUEST: 400,
  INVALID_COMMAND: 400,
  INVALID_GATHER_COMMIT: 400,
  INTERACTION_NOT_PUBLISHED: 404,
  RESOURCE_UNAVAILABLE: 409,
  TARGET_NOT_SUPPORTED: 409,
  STALE_TARGET_VERSION: 409,
  WORLD_CONFLICT: 409,
  IDEMPOTENCY_KEY_REUSED: 409,
  WORLD_VERSION_EXHAUSTED: 409,
  INVENTORY_VERSION_EXHAUSTED: 409,
  INVENTORY_QUANTITY_EXHAUSTED: 409,
});

function knownErrorCode(error: unknown): string | undefined {
  if (!(error instanceof Error)) return undefined;
  return statusByCode[error.message] ? error.message : undefined;
}

function fastifyStatusCode(error: unknown): number | undefined {
  if (typeof error !== "object" || error === null || !("statusCode" in error)) return undefined;
  const statusCode = (error as { statusCode?: unknown }).statusCode;
  return typeof statusCode === "number" ? statusCode : undefined;
}

export function createGameHttpServer(options: {
  application: GameApplication;
  authenticate: AuthenticateGameRequest;
  characters?: CharacterAccess;
  authHandler?: GameAuthHttpHandler;
  isTrustedOrigin?: (origin: string) => Promise<boolean> | boolean;
  healthCheck?: () => Promise<boolean>;
  logger?: boolean;
}): FastifyInstance {
  const server = Fastify({
    logger: options.logger ?? false,
    bodyLimit: 16 * 1024,
  });

  server.setNotFoundHandler((_request, reply) =>
    reply.code(404).send({ error: { code: "NOT_FOUND" } }));

  server.setErrorHandler((error, request, reply) => {
    const code = knownErrorCode(error);
    if (code) return reply.code(statusByCode[code]!).send({ error: { code } });

    const statusCode = fastifyStatusCode(error);
    if (statusCode === 400) return reply.code(400).send({ error: { code: "INVALID_REQUEST" } });
    if (statusCode === 413) return reply.code(413).send({ error: { code: "REQUEST_TOO_LARGE" } });
    if (statusCode === 415) return reply.code(415).send({ error: { code: "UNSUPPORTED_MEDIA_TYPE" } });

    request.log.error({ err: error }, "Unhandled game API error");
    return reply.code(500).send({ error: { code: "INTERNAL_ERROR" } });
  });

  const authenticate = async (
    headers: IncomingHttpHeaders,
  ): Promise<AuthenticatedGameActor | undefined> => {
    const actor = await options.authenticate(headers);
    if (!actor) return undefined;
    const accountId = typeof actor.accountId === "string" ? actor.accountId.trim() : undefined;
    const playerId = typeof actor.playerId === "string" ? actor.playerId.trim() : undefined;
    if (accountId !== undefined && (!accountId || accountId.length > 128)) return undefined;
    if (playerId !== undefined && (!playerId || playerId.length > 128)) return undefined;
    if (accountId === undefined && playerId === undefined) return undefined;
    return Object.freeze({ ...(accountId === undefined ? {} : { accountId }), ...(playerId === undefined ? {} : { playerId }) });
  };

  const actors = new WeakMap<object, AuthenticatedGameActor>();
  server.get("/healthz", async (_request, reply) => {
    try {
      if (options.healthCheck && !(await options.healthCheck())) {
        return reply.code(503).send({ status: "unavailable" });
      }
      return { status: "ok" };
    } catch {
      return reply.code(503).send({ status: "unavailable" });
    }
  });

  if (options.authHandler) {
    server.route({
      method: ["GET", "POST"],
      url: "/api/auth/*",
      async handler(request, reply) {
        const response = await options.authHandler!({
          method: request.method,
          url: request.url,
          headers: request.headers,
          body: request.body,
        });
        reply.status(response.status);
        response.headers.forEach((value, key) => {
          const normalized = key.toLowerCase();
          if (normalized !== "set-cookie" && normalized !== "content-length" &&
              normalized !== "transfer-encoding" && normalized !== "connection") {
            reply.header(key, value);
          }
        });
        const cookies = response.headers.getSetCookie();
        if (cookies.length > 0) reply.header("set-cookie", cookies);
        const responseBody = await response.text();
        return reply.send(responseBody.length > 0 ? responseBody : null);
      },
    });
  }

  server.addHook("onRequest", async (request, reply) => {
    const routePath = request.url.split("?")[0] ?? "";
    if (routePath === "/healthz" || routePath.startsWith("/api/auth/")) return;
    const actor = await authenticate(request.headers);
    if (!actor) return reply.code(401).send({ error: { code: "UNAUTHENTICATED" } });
    actors.set(request, actor);
  });

  server.get("/v1/account/characters", async (request, reply) => {
    const actor = actors.get(request);
    if (!actor?.accountId) return reply.code(401).send({ error: { code: "UNAUTHENTICATED" } });
    if (!options.characters) return reply.code(503).send({ error: { code: "CHARACTER_SERVICE_UNAVAILABLE" } });
    return { slots: await options.characters.listSlots(actor.accountId) };
  });

  server.post("/v1/account/characters", async (request, reply) => {
    const actor = actors.get(request);
    if (!actor?.accountId) return reply.code(401).send({ error: { code: "UNAUTHENTICATED" } });
    if (!options.characters) return reply.code(503).send({ error: { code: "CHARACTER_SERVICE_UNAVAILABLE" } });
    const body = createCharacterBodySchema.safeParse(request.body);
    if (!body.success) return reply.code(400).send({ error: { code: "INVALID_REQUEST" } });
    return options.characters.createCharacter(actor.accountId, body.data.displayName);
  });

  server.get("/v1/world/targets/:targetId/interactions", async (request, reply) => {
    const actor = actors.get(request);
    if (!actor) return reply.code(401).send({ error: { code: "UNAUTHENTICATED" } });
    if (!actor.playerId) return reply.code(409).send({ error: { code: "CHARACTER_REQUIRED" } });
    const params = targetParamsSchema.safeParse(request.params);
    if (!params.success) return reply.code(400).send({ error: { code: "INVALID_REQUEST" } });
    return options.application.discoverInteractions(params.data.targetId);
  });

  server.post("/v1/interactions/:interactionId/execute", async (request, reply) => {
    const actor = actors.get(request);
    if (!actor) return reply.code(401).send({ error: { code: "UNAUTHENTICATED" } });
    if (!actor.playerId) return reply.code(409).send({ error: { code: "CHARACTER_REQUIRED" } });

    const originHeader = request.headers.origin;
    const refererHeader = request.headers.referer;
    let requestOrigin: string | undefined;
    if (originHeader !== undefined) {
      if (typeof originHeader !== "string") {
        return reply.code(403).send({ error: { code: "UNTRUSTED_ORIGIN" } });
      }
      try {
        const parsedOrigin = new URL(originHeader);
        if (parsedOrigin.origin !== originHeader) {
          return reply.code(403).send({ error: { code: "UNTRUSTED_ORIGIN" } });
        }
        requestOrigin = parsedOrigin.origin;
      } catch {
        return reply.code(403).send({ error: { code: "UNTRUSTED_ORIGIN" } });
      }
    } else if (refererHeader !== undefined) {
      if (typeof refererHeader !== "string") {
        return reply.code(403).send({ error: { code: "UNTRUSTED_ORIGIN" } });
      }
      try {
        requestOrigin = new URL(refererHeader).origin;
      } catch {
        return reply.code(403).send({ error: { code: "UNTRUSTED_ORIGIN" } });
      }
    }
    if (requestOrigin && options.isTrustedOrigin && !(await options.isTrustedOrigin(requestOrigin))) {
      return reply.code(403).send({ error: { code: "UNTRUSTED_ORIGIN" } });
    }

    const contentType = request.headers["content-type"]?.split(";")[0]?.trim().toLowerCase();
    if (contentType !== "application/json") {
      return reply.code(415).send({ error: { code: "UNSUPPORTED_MEDIA_TYPE" } });
    }
    const params = interactionParamsSchema.safeParse(request.params);
    const body = executeBodySchema.safeParse(request.body);
    if (!params.success || !body.success) {
      return reply.code(400).send({ error: { code: "INVALID_REQUEST" } });
    }
    return options.application.executeInteraction(params.data.interactionId, { playerId: actor.playerId }, body.data);
  });

  return server;
}
