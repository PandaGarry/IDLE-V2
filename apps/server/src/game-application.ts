import { CapabilityRegistry } from "../../../packages/game-core/src/capability-registry.js";
import { compileContent, type AuthoredWorldContent } from "../../../packages/game-content/src/compiler.js";
import { gatherResource, InMemoryWorldRepository, type GatherCommand, type WorldState } from "../../../packages/world-domain/src/world.js";

type GatherInput = Readonly<{ playerId: string; targetId: string; expectedWorldVersion: number; idempotencyKey: string }>;

const isGatherInput = (value: unknown): value is GatherInput =>
  typeof value === "object" && value !== null &&
  typeof (value as Record<string, unknown>).playerId === "string" &&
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
  const registry = new CapabilityRegistry();
  const registerGather = (id: string, title: string, kind: "tree" | "berry-bush") => registry.register({
    descriptor: {
      id, version: 1, domain: "world.resources", title,
      inputGuard: isGatherInput,
      interaction: { id: `${id}.interaction`, label: title },
    },
    execute: () => undefined,
  });
  registerGather("world.gather-wood", "Gather wood", "tree");
  registerGather("world.gather-berries", "Gather berries", "berry-bush");

  const bundle = compileContent(fixtureContent, registry);
  const initial: WorldState = initialState ?? {
    version: 1,
    nodes: {
      "node.oak-01": { id: "node.oak-01", kind: "tree", remaining: 2 },
      "node.berry-01": { id: "node.berry-01", kind: "berry-bush", remaining: 2 },
    },
    inventory: {},
  };
  const repository = new InMemoryWorldRepository(initial);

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
    executeInteraction(interactionId: string, command: GatherCommand) {
      const definition = bundle.interactions.find((item) => item.id === interactionId);
      if (!definition) throw new Error("INTERACTION_NOT_PUBLISHED");
      if (definition.capabilityId !== command.capabilityId) throw new Error("CAPABILITY_MISMATCH");
      if (definition.targetKind !== repository.read().nodes[command.targetId]?.kind) throw new Error("TARGET_NOT_SUPPORTED");
      const capability = registry.get(definition.capabilityId);
      if (!capability || !capability.descriptor.inputGuard(command)) throw new Error("INVALID_COMMAND");
      return gatherResource(repository, command);
    },
    readWorld: () => repository.read(),
    registeredCapabilities: () => registry.list(),
  });
}
