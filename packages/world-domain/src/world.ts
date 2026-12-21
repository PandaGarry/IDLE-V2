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
  request: Readonly<{ playerId: string; targetId: string; resourceKind: "wood" | "berries" }>;
  gathered: Readonly<{ itemId: string; amount: number }>;
  committedTargetVersion: number;
}>;

export type GatherReadModel = Readonly<{
  node: ResourceNode | undefined;
  inventory: PlayerInventory | undefined;
}>;

export type GatherResult = Readonly<{
  current: GatherReadModel;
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
  /** Full snapshot for diagnostics/admin proofs; never use on a hot gameplay path. */
  read(): Promise<WorldState>;
  readResourceNode(targetId: string): Promise<ResourceNode | undefined>;
  /** Read the affected node and player inventory from one consistent snapshot. */
  readGatherState(targetId: string, playerId: string): Promise<GatherReadModel>;
  /** Atomically compare-and-update one node, one inventory and its receipt. */
  commitGather(command: GatherCommit): Promise<RepositoryCommitResult>;
  getReceipt(idempotencyKey: string): Promise<GatherReceipt | undefined>;
}

export function assertValidWorldState(value: unknown): asserts value is WorldState {
  if (typeof value !== "object" || value === null) throw new Error("INVALID_WORLD_STATE");
  const candidate = value as Record<string, unknown>;
  if (typeof candidate.nodes !== "object" || candidate.nodes === null ||
      typeof candidate.inventories !== "object" || candidate.inventories === null) {
    throw new Error("INVALID_WORLD_STATE");
  }
  for (const [id, rawNode] of Object.entries(candidate.nodes)) {
    if (typeof rawNode !== "object" || rawNode === null) throw new Error("INVALID_WORLD_NODE");
    const node = rawNode as Record<string, unknown>;
    if (node.id !== id || (node.kind !== "tree" && node.kind !== "berry-bush") ||
        !Number.isSafeInteger(node.remaining) || (node.remaining as number) < 0 ||
        !Number.isSafeInteger(node.version) || (node.version as number) < 1) {
      throw new Error("INVALID_WORLD_NODE");
    }
  }
  for (const [playerId, rawInventory] of Object.entries(candidate.inventories)) {
    if (!playerId.trim() || typeof rawInventory !== "object" || rawInventory === null) {
      throw new Error("INVALID_PLAYER_INVENTORY");
    }
    const inventory = rawInventory as Record<string, unknown>;
    if (!Number.isSafeInteger(inventory.version) || (inventory.version as number) < 0 ||
        typeof inventory.items !== "object" || inventory.items === null || Array.isArray(inventory.items)) {
      throw new Error("INVALID_PLAYER_INVENTORY");
    }
    for (const [itemId, amount] of Object.entries(inventory.items as Record<string, unknown>)) {
      if (!itemId.trim() || !Number.isSafeInteger(amount) || (amount as number) < 0) {
        throw new Error("INVALID_PLAYER_INVENTORY");
      }
    }
  }
}

export class InMemoryWorldRepository implements WorldRepository {
  #state: WorldState;
  readonly #receipts = new Map<string, GatherReceipt>();

  constructor(initial: WorldState) {
    assertValidWorldState(initial);
    this.#state = structuredClone(initial);
  }

  async read(): Promise<WorldState> {
    return structuredClone(this.#state);
  }

  async readResourceNode(targetId: string): Promise<ResourceNode | undefined> {
    const node = this.#state.nodes[targetId];
    return node ? structuredClone(node) : undefined;
  }

  async readGatherState(targetId: string, playerId: string): Promise<GatherReadModel> {
    return structuredClone({
      node: this.#state.nodes[targetId],
      inventory: this.#state.inventories[playerId],
    });
  }

  async commitGather(command: GatherCommit): Promise<RepositoryCommitResult> {
    if (this.#receipts.has(command.idempotencyKey)) return "duplicate";
    if (!command.playerId.trim() || !command.itemId.trim() || !Number.isSafeInteger(command.amount) ||
        command.amount < 1 || !Number.isSafeInteger(command.expectedTargetVersion) ||
        command.expectedTargetVersion < 1 || command.expectedTargetVersion >= Number.MAX_SAFE_INTEGER ||
        command.receipt.committedTargetVersion !== command.expectedTargetVersion + 1 ||
        command.receipt.request.playerId !== command.playerId ||
        command.receipt.request.targetId !== command.targetId ||
        command.receipt.gathered.itemId !== command.itemId ||
        command.receipt.gathered.amount !== command.amount) {
      throw new Error("INVALID_GATHER_COMMIT");
    }
    const node = this.#state.nodes[command.targetId];
    if (!node || node.version !== command.expectedTargetVersion || node.remaining < command.amount) return "conflict";
    if (node.version >= Number.MAX_SAFE_INTEGER) throw new Error("WORLD_VERSION_EXHAUSTED");
    const inventory = this.#state.inventories[command.playerId] ?? { version: 0, items: {} };
    if (inventory.version >= Number.MAX_SAFE_INTEGER) throw new Error("INVENTORY_VERSION_EXHAUSTED");
    const currentItemQuantity = inventory.items[command.itemId] ?? 0;
    if (currentItemQuantity > Number.MAX_SAFE_INTEGER - command.amount) {
      throw new Error("INVENTORY_QUANTITY_EXHAUSTED");
    }
    const nextNode: ResourceNode = Object.freeze({
      ...node, remaining: node.remaining - command.amount, version: node.version + 1,
    });
    const nextInventory: PlayerInventory = Object.freeze({
      version: inventory.version + 1,
      items: Object.freeze({ ...inventory.items, [command.itemId]: (inventory.items[command.itemId] ?? 0) + command.amount }),
    });
    this.#state = Object.freeze({
      nodes: Object.freeze({ ...this.#state.nodes, [command.targetId]: nextNode }),
      inventories: Object.freeze({ ...this.#state.inventories, [command.playerId]: nextInventory }),
    });
    this.#receipts.set(command.idempotencyKey, structuredClone(command.receipt));
    return "committed";
  }

  async getReceipt(idempotencyKey: string): Promise<GatherReceipt | undefined> {
    const result = this.#receipts.get(idempotencyKey);
    return result ? structuredClone(result) : undefined;
  }
}

async function replay(repository: WorldRepository, receipt: GatherReceipt): Promise<GatherResult> {
  return Object.freeze({
    current: await repository.readGatherState(receipt.request.targetId, receipt.request.playerId),
    gathered: receipt.gathered,
    replayed: true,
  });
}

export async function gatherResource(repository: WorldRepository, command: GatherCommand): Promise<GatherResult> {
  if (!command.playerId.trim() || !command.idempotencyKey.trim()) throw new Error("Invalid player or idempotency key");
  if (!Number.isSafeInteger(command.expectedTargetVersion) || command.expectedTargetVersion < 1) {
    throw new Error("Invalid expected target version");
  }
  const prior = await repository.getReceipt(command.idempotencyKey);
  if (prior) {
    if (prior.request.playerId !== command.playerId || prior.request.targetId !== command.targetId ||
        prior.request.resourceKind !== command.resourceKind) throw new Error("IDEMPOTENCY_KEY_REUSED");
    return replay(repository, prior);
  }
  const node = await repository.readResourceNode(command.targetId);
  if (!node || node.remaining < 1) throw new Error("RESOURCE_UNAVAILABLE");
  if (node.version !== command.expectedTargetVersion) throw new Error("STALE_TARGET_VERSION");
  if (node.version >= Number.MAX_SAFE_INTEGER) throw new Error("WORLD_VERSION_EXHAUSTED");
  const expectedKind = command.resourceKind === "wood" ? "tree" :
    command.resourceKind === "berries" ? "berry-bush" : undefined;
  if (!expectedKind || node.kind !== expectedKind) throw new Error("TARGET_NOT_SUPPORTED");
  const itemId = expectedKind === "tree" ? "item.wood" : "item.berries";
  const amount = 1;
  const receipt: GatherReceipt = Object.freeze({
    request: Object.freeze({ playerId: command.playerId, targetId: command.targetId, resourceKind: command.resourceKind }),
    gathered: Object.freeze({ itemId, amount }),
    committedTargetVersion: node.version + 1,
  });
  const outcome = await repository.commitGather({
    targetId: node.id, expectedTargetVersion: node.version, playerId: command.playerId,
    itemId, amount, idempotencyKey: command.idempotencyKey, receipt,
  });
  if (outcome === "committed") {
    return Object.freeze({
      current: await repository.readGatherState(command.targetId, command.playerId),
      gathered: receipt.gathered,
      replayed: false,
    });
  }
  const concurrentReceipt = await repository.getReceipt(command.idempotencyKey);
  if (concurrentReceipt) {
    if (concurrentReceipt.request.playerId !== command.playerId ||
        concurrentReceipt.request.targetId !== command.targetId ||
        concurrentReceipt.request.resourceKind !== command.resourceKind) throw new Error("IDEMPOTENCY_KEY_REUSED");
    return replay(repository, concurrentReceipt);
  }
  throw new Error(outcome === "duplicate" ? "IDEMPOTENCY_RECEIPT_MISSING" : "WORLD_CONFLICT");
}
