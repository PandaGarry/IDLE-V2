export type ResourceNode = Readonly<{
  id: string;
  kind: "tree" | "berry-bush";
  remaining: number;
}>;

export type WorldState = Readonly<{
  version: number;
  nodes: Readonly<Record<string, ResourceNode>>;
  inventories: Readonly<Record<string, Readonly<Record<string, number>>>>;
}>;

export type GatherCommand = Readonly<{
  playerId: string;
  capabilityId: string;
  targetId: string;
  expectedWorldVersion: number;
  idempotencyKey: string;
}>;

export type GatherResult = Readonly<{
  world: WorldState;
  gathered: Readonly<{ itemId: string; amount: number }>;
  replayed: boolean;
}>;

export interface WorldRepository {
  read(): WorldState;
  commit(expectedVersion: number, next: WorldState, idempotencyKey: string, receipt: GatherResult): boolean;
  getReceipt(idempotencyKey: string): GatherResult | undefined;
}

export class InMemoryWorldRepository implements WorldRepository {
  #state: WorldState;
  readonly #receipts = new Map<string, GatherResult>();

  constructor(initial: WorldState) {
    this.#state = structuredClone(initial);
  }

  read(): WorldState {
    return structuredClone(this.#state);
  }

  commit(expectedVersion: number, next: WorldState, idempotencyKey: string, receipt: GatherResult): boolean {
    if (this.#receipts.has(idempotencyKey) || this.#state.version !== expectedVersion) return false;
    // World depletion, player inventory and the idempotency receipt commit together.
    this.#state = structuredClone(next);
    this.#receipts.set(idempotencyKey, structuredClone(receipt));
    return true;
  }

  getReceipt(idempotencyKey: string): GatherResult | undefined {
    const result = this.#receipts.get(idempotencyKey);
    return result ? structuredClone(result) : undefined;
  }
}

export function gatherResource(repository: WorldRepository, command: GatherCommand): GatherResult {
  const prior = repository.getReceipt(command.idempotencyKey);
  if (prior) return Object.freeze({ ...prior, replayed: true });
  if (!command.playerId.trim() || !command.idempotencyKey.trim()) throw new Error("Invalid player or idempotency key");
  const current = repository.read();
  if (current.version !== command.expectedWorldVersion) throw new Error("STALE_WORLD_VERSION");

  const node = current.nodes[command.targetId];
  if (!node || node.remaining < 1) throw new Error("RESOURCE_UNAVAILABLE");

  const expectedKind = command.capabilityId === "world.gather-wood"
    ? "tree"
    : command.capabilityId === "world.gather-berries"
      ? "berry-bush"
      : undefined;
  if (!expectedKind || node.kind !== expectedKind) throw new Error("TARGET_NOT_SUPPORTED");

  const itemId = expectedKind === "tree" ? "item.wood" : "item.berries";
  const amount = 1;
  const playerInventory = current.inventories[command.playerId] ?? {};
  const next: WorldState = Object.freeze({
    version: current.version + 1,
    nodes: Object.freeze({
      ...current.nodes,
      [node.id]: Object.freeze({ ...node, remaining: node.remaining - amount }),
    }),
    inventories: Object.freeze({
      ...current.inventories,
      [command.playerId]: Object.freeze({
        ...playerInventory,
        [itemId]: (playerInventory[itemId] ?? 0) + amount,
      }),
    }),
  });
  const receipt: GatherResult = Object.freeze({
    world: next,
    gathered: Object.freeze({ itemId, amount }),
    replayed: false,
  });

  if (!repository.commit(current.version, next, command.idempotencyKey, receipt)) {
    throw new Error("WORLD_CONFLICT");
  }
  return receipt;
}
