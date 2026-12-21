export type ResourceNode = Readonly<{
  id: string;
  kind: "tree" | "berry-bush";
  remaining: number;
}>;

export type WorldState = Readonly<{
  version: number;
  nodes: Readonly<Record<string, ResourceNode>>;
  inventory: Readonly<Record<string, number>>;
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
  commit(expectedVersion: number, next: WorldState, idempotencyKey: string): boolean;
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

  commit(expectedVersion: number, next: WorldState, idempotencyKey: string): boolean {
    if (this.#receipts.has(idempotencyKey) || this.#state.version !== expectedVersion) return false;
    this.#state = structuredClone(next);
    return true;
  }

  saveReceipt(idempotencyKey: string, result: GatherResult): void {
    this.#receipts.set(idempotencyKey, structuredClone(result));
  }

  getReceipt(idempotencyKey: string): GatherResult | undefined {
    const result = this.#receipts.get(idempotencyKey);
    return result ? structuredClone(result) : undefined;
  }
}

export function gatherResource(
  repository: InMemoryWorldRepository,
  command: GatherCommand,
): GatherResult {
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
  const next: WorldState = Object.freeze({
    version: current.version + 1,
    nodes: Object.freeze({
      ...current.nodes,
      [node.id]: Object.freeze({ ...node, remaining: node.remaining - amount }),
    }),
    inventory: Object.freeze({
      ...current.inventory,
      [itemId]: (current.inventory[itemId] ?? 0) + amount,
    }),
  });

  if (!repository.commit(current.version, next, command.idempotencyKey)) {
    throw new Error("WORLD_CONFLICT");
  }
  const result: GatherResult = Object.freeze({
    world: repository.read(),
    gathered: Object.freeze({ itemId, amount }),
    replayed: false,
  });
  repository.saveReceipt(command.idempotencyKey, result);
  return result;
}
