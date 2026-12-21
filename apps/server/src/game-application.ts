import { CapabilityRegistry } from "../../../packages/game-core/src/capability-registry.js";
import { compileContent, type AuthoredWorldContent } from "../../../packages/game-content/src/compiler.js";
import { gatherResource, InMemoryWorldRepository, type GatherCommand, type GatherResult, type WorldRepository, type WorldState } from "../../../packages/world-domain/src/world.js";

type GatherInput = Readonly<{ targetId: string; expectedTargetVersion: number; idempotencyKey: string }>;
type AuthenticatedActor = Readonly<{ playerId: string }>;
type PlayerCommand = Omit<GatherInput, "capabilityId">;

const isGatherInput = (value: unknown): value is GatherInput =>
  typeof value === "object" && value !== null &&
  typeof (value as Record<string, unknown>).targetId === "string" &&
  Number.isInteger((value as Record<string, unknown>).expectedTargetVersion) &&
  typeof (value as Record<string, unknown>).idempotencyKey === "string";

export const fixtureContent: AuthoredWorldContent = Object.freeze({
  schemaVersion: 1,
  contentVersion: "proof-001",
  interactions: Object.freeze([
    { id: "interaction.gather-wood", capabilityId: "world.gather-wood", capabilityVersion: 1, title: "Собрать древесину", targetKind: "tree" },
    { id: "interaction.gather-berries", capabilityId: "world.gather-berries", capabilityVersion: 1, title: "Собрать ягоды", targetKind: "berry-bush" },
  ]),
});

const defaultWorld: WorldState = Object.freeze({
  nodes: Object.freeze({
    "node.oak-01": Object.freeze({ id: "node.oak-01", kind: "tree" as const, remaining: 2, version: 1 }),
    "node.berry-01": Object.freeze({ id: "node.berry-01", kind: "berry-bush" as const, remaining: 2, version: 1 }),
  }),
  inventories: Object.freeze({}),
});

export function createGameApplication(options: { initialState?: WorldState; repository?: WorldRepository } = {}) {
  const repository = options.repository ?? new InMemoryWorldRepository(options.initialState ?? defaultWorld);
  const registry = new CapabilityRegistry();
  const registerGather = (id: string, title: string, resourceKind: "wood" | "berries") => registry.register<GatherInput>({
    descriptor: {
      id, version: 1, domain: "world.resources", title,
      inputGuard: isGatherInput,
      interaction: { id: `${id}.interaction`, label: title },
    },
    execute: async (input, context) => {
      const command: GatherCommand = {
        ...input, resourceKind, playerId: context.actorId,
        idempotencyKey: JSON.stringify([context.actorId, input.idempotencyKey]),
      };
      return gatherResource(repository, command);
    },
  });
  registerGather("world.gather-wood", "Gather wood", "wood");
  registerGather("world.gather-berries", "Gather berries", "berries");
  const bundle = compileContent(fixtureContent, registry);

  return Object.freeze({
    bundle,
    async discoverInteractions(targetId: string) {
      const world = await repository.read();
      const node = world.nodes[targetId];
      if (!node || node.remaining < 1) return Object.freeze([]);
      return Object.freeze(bundle.interactions
        .filter((item) => item.targetKind === node.kind)
        .map((item) => Object.freeze({
          id: item.id, title: item.title, capabilityId: item.capabilityId,
          targetId, targetVersion: node.version,
        })));
    },
    async executeInteraction(interactionId: string, actor: AuthenticatedActor, command: PlayerCommand) {
      if (!actor.playerId.trim()) throw new Error("UNAUTHENTICATED");
      const definition = bundle.interactions.find((item) => item.id === interactionId);
      if (!definition) throw new Error("INTERACTION_NOT_PUBLISHED");
      const node = (await repository.read()).nodes[command.targetId];
      if (!node || definition.targetKind !== node.kind) throw new Error("TARGET_NOT_SUPPORTED");
      const capability = registry.get(definition.capabilityId);
      const input: GatherInput = command;
      if (!capability || !capability.descriptor.inputGuard(input)) throw new Error("INVALID_COMMAND");
      return await capability.execute(input, { actorId: actor.playerId }) as GatherResult;
    },
    readWorld: () => repository.read(),
    registeredCapabilities: () => registry.list(),
  });
}
