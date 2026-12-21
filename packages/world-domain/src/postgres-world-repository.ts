import type { Pool, PoolClient } from "pg";
import {
  assertValidWorldState,
  type GatherCommit,
  type GatherReceipt,
  type PlayerInventory,
  type RepositoryCommitResult,
  type ResourceNode,
  type WorldRepository,
  type WorldState,
} from "./world.js";

type DbRow = Record<string, unknown>;

function safeInteger(value: unknown, field: string): number {
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 0) throw new Error(`INVALID_DATABASE_VALUE:${field}`);
  return parsed;
}

function mapResourceNode(row: DbRow): ResourceNode {
  return Object.freeze({
    id: String(row.id),
    kind: row.kind as ResourceNode["kind"],
    remaining: safeInteger(row.remaining, "node.remaining"),
    version: safeInteger(row.version, "node.version"),
  });
}

function mapReceipt(row: DbRow): GatherReceipt {
  return Object.freeze({
    request: Object.freeze({
      playerId: String(row.player_id),
      targetId: String(row.target_id),
      resourceKind: row.resource_kind as "wood" | "berries",
    }),
    gathered: Object.freeze({ itemId: String(row.item_id), amount: safeInteger(row.amount, "receipt.amount") }),
    committedTargetVersion: safeInteger(row.committed_target_version, "receipt.version"),
  });
}

async function findReceipt(client: Pool | PoolClient, key: string): Promise<GatherReceipt | undefined> {
  const result = await client.query(
    `SELECT player_id, target_id, resource_kind, item_id, amount, committed_target_version
       FROM world_idempotency_receipt WHERE idempotency_key = $1`,
    [key],
  );
  return result.rows[0] ? mapReceipt(result.rows[0] as DbRow) : undefined;
}

export class PostgresWorldRepository implements WorldRepository {
  constructor(private readonly pool: Pool) {}

  async read(): Promise<WorldState> {
    const client = await this.pool.connect();
    let transactionOpen = false;
    try {
      await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
      transactionOpen = true;
      const nodesResult = await client.query(
        "SELECT id, kind, remaining, version FROM world_resource_node ORDER BY id",
      );
      const inventoriesResult = await client.query(
        "SELECT player_id, version FROM player_inventory ORDER BY player_id",
      );
      const itemsResult = await client.query(
        "SELECT player_id, item_id, quantity FROM player_inventory_item ORDER BY player_id, item_id",
      );
      const nodes: Record<string, ResourceNode> = {};
      const inventories: Record<string, { version: number; items: Record<string, number> }> = {};
      for (const raw of nodesResult.rows as DbRow[]) {
        const id = String(raw.id);
        nodes[id] = mapResourceNode(raw);
      }
      for (const raw of inventoriesResult.rows as DbRow[]) {
        const playerId = String(raw.player_id);
        inventories[playerId] = {
          version: safeInteger(raw.version, "inventory.version"),
          items: {},
        };
      }
      for (const raw of itemsResult.rows as DbRow[]) {
        const playerId = String(raw.player_id);
        const inventory = inventories[playerId];
        if (!inventory) throw new Error("ORPHANED_INVENTORY_ITEM");
        inventory.items[String(raw.item_id)] = safeInteger(raw.quantity, "item.quantity");
      }
      const state: WorldState = { nodes, inventories };
      assertValidWorldState(state);
      await client.query("COMMIT");
      transactionOpen = false;
      return structuredClone(state);
    } catch (error) {
      if (transactionOpen) {
        try {
          await client.query("ROLLBACK");
        } catch {
          // Preserve the original read failure.
        }
      }
      throw error;
    } finally {
      client.release();
    }
  }

  async readResourceNode(targetId: string): Promise<ResourceNode | undefined> {
    const result = await this.pool.query(
      "SELECT id, kind, remaining, version FROM world_resource_node WHERE id = $1",
      [targetId],
    );
    return result.rows[0] ? mapResourceNode(result.rows[0] as DbRow) : undefined;
  }

  async readGatherState(
    targetId: string,
    playerId: string,
  ): Promise<{ node: ResourceNode | undefined; inventory: PlayerInventory | undefined }> {
    const client = await this.pool.connect();
    let transactionOpen = false;
    try {
      await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
      transactionOpen = true;
      const nodeResult = await client.query(
        "SELECT id, kind, remaining, version FROM world_resource_node WHERE id = $1",
        [targetId],
      );
      const inventoryResult = await client.query(
        `SELECT inventory.version, item.item_id, item.quantity
           FROM player_inventory AS inventory
           LEFT JOIN player_inventory_item AS item ON item.player_id = inventory.player_id
          WHERE inventory.player_id = $1
          ORDER BY item.item_id`,
        [playerId],
      );

      let inventory: PlayerInventory | undefined;
      if (inventoryResult.rows.length > 0) {
        const items: Record<string, number> = {};
        for (const raw of inventoryResult.rows as DbRow[]) {
          if (raw.item_id !== null) {
            items[String(raw.item_id)] = safeInteger(raw.quantity, "item.quantity");
          }
        }
        inventory = Object.freeze({
          version: safeInteger((inventoryResult.rows[0] as DbRow).version, "inventory.version"),
          items: Object.freeze(items),
        });
      }

      await client.query("COMMIT");
      transactionOpen = false;
      return Object.freeze({
        node: nodeResult.rows[0] ? mapResourceNode(nodeResult.rows[0] as DbRow) : undefined,
        inventory,
      });
    } catch (error) {
      if (transactionOpen) {
        try {
          await client.query("ROLLBACK");
        } catch {
          // Preserve the original read failure.
        }
      }
      throw error;
    } finally {
      client.release();
    }
  }

  async getReceipt(idempotencyKey: string): Promise<GatherReceipt | undefined> {
    return findReceipt(this.pool, idempotencyKey);
  }

  async commitGather(command: GatherCommit): Promise<RepositoryCommitResult> {
    if (!command.idempotencyKey.trim() || !command.playerId.trim() || !command.targetId.trim() ||
        !command.itemId.trim() || !Number.isSafeInteger(command.amount) || command.amount < 1 ||
        !Number.isSafeInteger(command.expectedTargetVersion) || command.expectedTargetVersion < 1 ||
        command.expectedTargetVersion >= Number.MAX_SAFE_INTEGER ||
        command.receipt.request.playerId !== command.playerId ||
        command.receipt.request.targetId !== command.targetId ||
        command.receipt.gathered.itemId !== command.itemId ||
        command.receipt.gathered.amount !== command.amount ||
        command.receipt.committedTargetVersion !== command.expectedTargetVersion + 1) {
      throw new Error("INVALID_GATHER_COMMIT");
    }

    const client = await this.pool.connect();
    let transactionOpen = false;
    try {
      await client.query("BEGIN");
      transactionOpen = true;

      const prior = await findReceipt(client, command.idempotencyKey);
      if (prior) {
        await client.query("COMMIT");
        transactionOpen = false;
        return "duplicate";
      }

      const nodeUpdate = await client.query(
        `UPDATE world_resource_node
            SET remaining = remaining - $1, version = version + 1
          WHERE id = $2 AND version = $3 AND remaining >= $1
          RETURNING version`,
        [command.amount, command.targetId, command.expectedTargetVersion],
      );
      if (nodeUpdate.rowCount !== 1) {
        const concurrentReceipt = await findReceipt(client, command.idempotencyKey);
        await client.query("ROLLBACK");
        transactionOpen = false;
        return concurrentReceipt ? "duplicate" : "conflict";
      }

      const inventoryUpdate = await client.query(
        `INSERT INTO player_inventory (player_id, version) VALUES ($1, 1)
         ON CONFLICT (player_id) DO UPDATE
           SET version = player_inventory.version + 1
         WHERE player_inventory.version < 9007199254740991
         RETURNING version`,
        [command.playerId],
      );
      if (inventoryUpdate.rowCount !== 1) throw new Error("INVENTORY_VERSION_EXHAUSTED");

      const itemUpdate = await client.query(
        `INSERT INTO player_inventory_item (player_id, item_id, quantity)
         VALUES ($1, $2, $3)
         ON CONFLICT (player_id, item_id)
         DO UPDATE
           SET quantity = player_inventory_item.quantity + EXCLUDED.quantity
         WHERE player_inventory_item.quantity <= 9007199254740991 - EXCLUDED.quantity
         RETURNING quantity`,
        [command.playerId, command.itemId, command.amount],
      );
      if (itemUpdate.rowCount !== 1) throw new Error("INVENTORY_QUANTITY_EXHAUSTED");
      const receiptInsert = await client.query(
        `INSERT INTO world_idempotency_receipt
          (idempotency_key, player_id, target_id, resource_kind, item_id, amount, committed_target_version)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (idempotency_key) DO NOTHING
         RETURNING idempotency_key`,
        [
          command.idempotencyKey,
          command.playerId,
          command.targetId,
          command.receipt.request.resourceKind,
          command.itemId,
          command.amount,
          command.receipt.committedTargetVersion,
        ],
      );
      if (receiptInsert.rowCount !== 1) {
        await client.query("ROLLBACK");
        transactionOpen = false;
        return "duplicate";
      }

      await client.query("COMMIT");
      transactionOpen = false;
      return "committed";
    } catch (error) {
      if (transactionOpen) {
        try {
          await client.query("ROLLBACK");
        } catch {
          // Preserve the original transaction failure; the connection is released below.
        }
      }
      throw error;
    } finally {
      client.release();
    }
  }
}
