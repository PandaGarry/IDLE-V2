import { CapabilityRegistry } from "../../../packages/game-core/src/capability-registry.js";
import { compileContent, type AuthoredWorldContent } from "../../../packages/game-content/src/compiler.js";
import { gatherResource, InMemoryWorldRepository, type GatherCommand, type WorldState } from "../../../packages/world-domain/src/world.js";

type GatherInput = Readonly<{
  capabilityId: string;
  targetId: string;
  expectedWorldVersion: number;
  idempotencyKey: string;
}>;
type AuthenticatedActor = Readonly<{ playerId: string }>;
type PlayerCommand = Omit<GatherInput, "capabilityId">;

const isGatherInput = (value: unknown): value is GatherInput =>
  typeof value === "object" && value !== null &&
  typeof (value as Record<string, unknown>).capabilityId === "string" &&
  typeof (value as Record<string, unknown>).targetId === "string" &&
  Number.isInteger((value as Record<string, unknown>).expectedWorldVersion) &&
  typeof (value as Record<string, unknown>).idempotencyKey === "string";

export const fixtureContent: AuthoredWorldContent = Object.freeze({
  schemaVersion: 1,
  contentVersion: "proof-001",
  interactions: Object.freeze([
    { id: "interaction.gather-wood", capabilityId: "world.gather-wood", capabilityVersion: 1, title: "Собрать древесину", targetKind: "tree" },
    { id: "interaction.gather-berries", capabilityId: "world.gather-berries", capabilityVersion: 1, title: "Собрать ягоды", targetKind: "berry-bush" },
  ]),
});

export function createGameApplication(initialState?: WorldState) {
  const initial: WorldState = initialState ?? {
    version: 1,
    nodes: {
      "node.oak-01": { id: "node.oak-01", kind: "tree", remaining: 2 },
      "node.berry-01": { id: "node.berry-01", kind: "berry-bush", remaining: 2 },
    },
    inventory: {},
  };
  const repository = new InMemoryWorldRepository(initial);
  const registry = new CapabilityRegistry();

  const registerGather = (id: string, title: string) => registry.register<GatherInput>({
    descriptor: {
      id, version: 1, domain: "world.resources", title,
      inputGuard: isGatherInput,
      interaction: { id: `${id}.interaction`, label: title },
    },
    execute: (input, context) => {
      const command: GatherCommand = { ...input, playerId: context.actorId };
      return gatherResource(repository, command);
    },
  });
  registerGather("world.gather-wood", "Gather wood");
  registerGather("world.gather-berries", "Gather berries");

  const bundle = compileContent(fixtureContent, registry);

  return Object.freeze({
    bundle,
    discoverInteractions(targetId: string) {
      const world = repository.read();
      const node = world.nodes[targetId];
      if (!node || node.remaining < 1) return Object.freeze([]);
      return Object.freeze(bundle.interactions
        .filter((item) => item.targetKind === node.kind)
        .map((item) => Object.freeze({ id: item.id, title: item.title, capabilityId: item.capabilityId, targetId, worldVersion: world.version })));
    },
    executeInteraction(interactionId: string, actor: AuthenticatedActor, command: PlayerCommand) {
      if (!actor.playerId.trim()) throw new Error("UNAUTHENTICATED");
      const definition = bundle.interactions.find((item) => item.id === interactionId);
      if (!definition) throw new Error("INTERACTION_NOT_PUBLISHED");
      const node = repository.read().nodes[command.targetId];
      if (!node || definition.targetKind !== node.kind) throw new Error("TARGET_NOT_SUPPORTED");
      const capability = registry.get(definition.capabilityId);
      const input: GatherInput = { ...command, capabilityId: definition.capabilityId };
      if (!capability || !capability.descriptor.inputGuard(input)) throw new Error("INVALID_COMMAND");
      return capability.execute(input, { actorId: actor.playerId }) as ReturnType<typeof gatherResource>;
    },
    readWorld: () => repository.read(),
    registeredCapabilities: () => registry.list(),
  });
}
