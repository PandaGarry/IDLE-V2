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
  resourceKind: "wood" | "berries";
  targetId: string;
  expectedWorldVersion: number;
  idempotencyKey: string;
}>;

export type GatherReceipt = Readonly<{
  gathered: Readonly<{ itemId: string; amount: number }>;
  committedWorldVersion: number;
}>;

export type GatherResult = Readonly<{
  world: WorldState;
  gathered: GatherReceipt["gathered"];
  replayed: boolean;
}>;

export type RepositoryCommitResult = "committed" | "duplicate" | "conflict";

export interface WorldRepository {
  read(): WorldState;
  /**
   * Atomically compare the world version, write the new world state and persist
   * the idempotency receipt. Implementations must enforce a unique receipt key.
   */
  commit(
    expectedVersion: number,
    next: WorldState,
    idempotencyKey: string,
    receipt: GatherReceipt,
  ): RepositoryCommitResult;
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

  commit(
    expectedVersion: number,
    next: WorldState,
    idempotencyKey: string,
    receipt: GatherReceipt,
  ): RepositoryCommitResult {
    if (this.#receipts.has(idempotencyKey)) return "duplicate";
    if (this.#state.version !== expectedVersion) return "conflict";
    // State transition and receipt are one atomic repository operation.
    this.#state = structuredClone(next);
    this.#receipts.set(idempotencyKey, structuredClone(receipt));
    return "committed";
  }

  getReceipt(idempotencyKey: string): GatherReceipt | undefined {
    const result = this.#receipts.get(idempotencyKey);
    return result ? structuredClone(result) : undefined;
  }
}

function replay(repository: WorldRepository, receipt: GatherReceipt): GatherResult {
  // Return the latest snapshot, never an old world snapshot stored in a receipt.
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

  const prior = repository.getReceipt(command.idempotencyKey);
  if (prior) return replay(repository, prior);

  const current = repository.read();
  if (current.version !== command.expectedWorldVersion) throw new Error("STALE_WORLD_VERSION");

  const node = current.nodes[command.targetId];
  if (!node || node.remaining < 1) throw new Error("RESOURCE_UNAVAILABLE");

  const expectedKind = command.resourceKind === "wood"
    ? "tree"
    : command.resourceKind === "berries"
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
  const gathered = Object.freeze({ itemId, amount });
  const receipt: GatherReceipt = Object.freeze({
    gathered,
    committedWorldVersion: next.version,
  });

  const outcome = repository.commit(current.version, next, command.idempotencyKey, receipt);
  if (outcome === "committed") {
    return Object.freeze({ world: next, gathered, replayed: false });
  }

  // A concurrent identical request may have won after our initial receipt read.
  const concurrentReceipt = repository.getReceipt(command.idempotencyKey);
  if (concurrentReceipt) return replay(repository, concurrentReceipt);
  throw new Error(outcome === "duplicate" ? "IDEMPOTENCY_RECEIPT_MISSING" : "WORLD_CONFLICT");
}
