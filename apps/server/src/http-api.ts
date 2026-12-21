import Fastify, { type FastifyInstance } from "fastify";
import { z } from "zod";
import type { createGameApplication } from "./game-application.js";

export type AuthenticatedGameActor = Readonly<{ playerId: string }>;
export type AuthenticateGameRequest = (
  authorizationHeader: string | undefined,
) => Promise<AuthenticatedGameActor | undefined>;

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

const executeBodySchema = z.object({
  targetId: z.string().trim().min(1).max(128),
  expectedTargetVersion: z.number().int().safe().min(1),
  idempotencyKey: z.string().trim().min(1).max(128),
}).strict();

const statusByCode: Readonly<Record<string, number>> = Object.freeze({
  UNAUTHENTICATED: 401,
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

export function createGameHttpServer(options: {
  application: GameApplication;
  authenticate: AuthenticateGameRequest;
  logger?: boolean;
}): FastifyInstance {
  const server = Fastify({
    logger: options.logger ?? false,
    bodyLimit: 16 * 1024,
  });

  server.setErrorHandler((error, request, reply) => {
    const code = knownErrorCode(error);
    if (!code) {
      request.log.error({ err: error }, "Unhandled game API error");
      return reply.code(500).send({ error: { code: "INTERNAL_ERROR" } });
    }
    return reply.code(statusByCode[code]!).send({ error: { code } });
  });

  const authenticate = async (
    authorizationHeader: string | undefined,
    reply: Parameters<Parameters<FastifyInstance["get"]>[1]>[1],
  ): Promise<AuthenticatedGameActor | undefined> => {
    const actor = await options.authenticate(authorizationHeader);
    if (!actor || typeof actor.playerId !== "string" || !actor.playerId.trim()) {
      reply.code(401).send({ error: { code: "UNAUTHENTICATED" } });
      return undefined;
    }
    return actor;
  };

  server.get("/v1/world/targets/:targetId/interactions", async (request, reply) => {
    const actor = await authenticate(request.headers.authorization, reply);
    if (!actor) return reply;
    const params = targetParamsSchema.safeParse(request.params);
    if (!params.success) return reply.code(400).send({ error: { code: "INVALID_REQUEST" } });
    return options.application.discoverInteractions(params.data.targetId);
  });

  server.post("/v1/interactions/:interactionId/execute", async (request, reply) => {
    const actor = await authenticate(request.headers.authorization, reply);
    if (!actor) return reply;
    const params = interactionParamsSchema.safeParse(request.params);
    const body = executeBodySchema.safeParse(request.body);
    if (!params.success || !body.success) {
      return reply.code(400).send({ error: { code: "INVALID_REQUEST" } });
    }
    return options.application.executeInteraction(params.data.interactionId, actor, body.data);
  });

  return server;
}
