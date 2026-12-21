export type ResourceNode = Readonly<{
  id: string;
  kind: "tree" | "berry-bush";
  remaining: number;
  version: number;
}>;

export type PlayerInventory = Readonly<{
  version: number;
  items: Readonly<Record<string, number>>;
}>;

export type WorldState = Readonly<{
  nodes: Readonly<Record<string, ResourceNode>>;
  inventories: Readonly<Record<string, PlayerInventory>>;
}>;

export type GatherCommand = Readonly<{
  playerId: string;
  resourceKind: "wood" | "berries";
  targetId: string;
  expectedTargetVersion: number;
  idempotencyKey: string;
}>;

export type GatherReceipt = Readonly<{
  gathered: Readonly<{ itemId: string; amount: number }>;
  committedTargetVersion: number;
}>;

export type GatherResult = Readonly<{
  world: WorldState;
  gathered: GatherReceipt["gathered"];
  replayed: boolean;
}>;

export type GatherCommit = Readonly<{
  targetId: string;
  expectedTargetVersion: number;
  playerId: string;
  itemId: string;
  amount: number;
  idempotencyKey: string;
  receipt: GatherReceipt;
}>;

export type RepositoryCommitResult = "committed" | "duplicate" | "conflict";

export interface WorldRepository {
  read(): WorldState;
  /**
   * Atomically compare-and-update one resource node, increment one player's
   * inventory item, and persist the idempotency receipt. Unrelated nodes do
   * not share a global version and must not conflict with this operation.
   */
  commitGather(command: GatherCommit): RepositoryCommitResult;
  getReceipt(idempotencyKey: string): GatherReceipt | undefined;
}

export class InMemoryWorldRepository implements WorldRepository {
  #state: WorldState;
  readonly #receipts = new Map<string, GatherReceipt>();

  constructor(initial: WorldState) {
    this.#state = structuredClone(initial);
  }

  read(): WorldState {
    return structuredClone(this.#state);
  }

  commitGather(command: GatherCommit): RepositoryCommitResult {
    if (this.#receipts.has(command.idempotencyKey)) return "duplicate";

    const node = this.#state.nodes[command.targetId];
    if (!node || node.version !== command.expectedTargetVersion || node.remaining < command.amount) {
      return "conflict";
    }

    const inventory = this.#state.inventories[command.playerId] ?? { version: 0, items: {} };
    const nextNode: ResourceNode = Object.freeze({
      ...node,
      remaining: node.remaining - command.amount,
      version: node.version + 1,
    });
    const nextInventory: PlayerInventory = Object.freeze({
      version: inventory.version + 1,
      items: Object.freeze({
        ...inventory.items,
        [command.itemId]: (inventory.items[command.itemId] ?? 0) + command.amount,
      }),
    });

    // Resource depletion, inventory increment and receipt are one atomic operation.
    this.#state = Object.freeze({
      nodes: Object.freeze({ ...this.#state.nodes, [command.targetId]: nextNode }),
      inventories: Object.freeze({ ...this.#state.inventories, [command.playerId]: nextInventory }),
    });
    this.#receipts.set(command.idempotencyKey, structuredClone(command.receipt));
    return "committed";
  }

  getReceipt(idempotencyKey: string): GatherReceipt | undefined {
    const result = this.#receipts.get(idempotencyKey);
    return result ? structuredClone(result) : undefined;
  }
}

function replay(repository: WorldRepository, receipt: GatherReceipt): GatherResult {
  return Object.freeze({
    world: repository.read(),
    gathered: receipt.gathered,
    replayed: true,
  });
}

export function gatherResource(repository: WorldRepository, command: GatherCommand): GatherResult {
  if (!command.playerId.trim() || !command.idempotencyKey.trim()) {
    throw new Error("Invalid player or idempotency key");
  }
  if (!Number.isInteger(command.expectedTargetVersion) || command.expectedTargetVersion < 1) {
    throw new Error("Invalid expected target version");
  }

  const prior = repository.getReceipt(command.idempotencyKey);
  if (prior) return replay(repository, prior);

  const current = repository.read();
  const node = current.nodes[command.targetId];
  if (!node || node.remaining < 1) throw new Error("RESOURCE_UNAVAILABLE");
  if (node.version !== command.expectedTargetVersion) throw new Error("STALE_TARGET_VERSION");

  const expectedKind = command.resourceKind === "wood"
    ? "tree"
    : command.resourceKind === "berries"
      ? "berry-bush"
      : undefined;
  if (!expectedKind || node.kind !== expectedKind) throw new Error("TARGET_NOT_SUPPORTED");

  const itemId = expectedKind === "tree" ? "item.wood" : "item.berries";
  const amount = 1;
  const receipt: GatherReceipt = Object.freeze({
    gathered: Object.freeze({ itemId, amount }),
    committedTargetVersion: node.version + 1,
  });
  const outcome = repository.commitGather({
    targetId: node.id,
    expectedTargetVersion: node.version,
    playerId: command.playerId,
    itemId,
    amount,
    idempotencyKey: command.idempotencyKey,
    receipt,
  });

  if (outcome === "committed") {
    return Object.freeze({ world: repository.read(), gathered: receipt.gathered, replayed: false });
  }
  const concurrentReceipt = repository.getReceipt(command.idempotencyKey);
  if (concurrentReceipt) return replay(repository, concurrentReceipt);
  throw new Error(outcome === "duplicate" ? "IDEMPOTENCY_RECEIPT_MISSING" : "WORLD_CONFLICT");
}
