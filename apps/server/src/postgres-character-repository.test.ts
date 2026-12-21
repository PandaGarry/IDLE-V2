import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { Pool } from "pg";
import { applyMigrations } from "../../../packages/world-domain/src/migrations.js";
import { PostgresCharacterRepository } from "../../../packages/world-domain/src/postgres-character-repository.js";

const databaseUrl = process.env.DATABASE_URL;

test("PostgreSQL character ownership enforces one current character and keeps three-slot expansion possible", { skip: !databaseUrl }, async () => {
  const schemaName = `character_test_${randomUUID().replaceAll("-", "")}`;
  const adminPool = new Pool({ connectionString: databaseUrl as string, max: 1 });
  await adminPool.query(`CREATE SCHEMA "${schemaName}"`);
  const pool = new Pool({
    connectionString: databaseUrl as string,
    max: 4,
    options: `-c search_path=${schemaName}`
  });
  const migration = readFileSync(new URL("../../../../packages/world-domain/migrations/0002_account_characters.sql", import.meta.url), "utf8");
  const repository = new PostgresCharacterRepository(pool);
  const accountId = `account-${randomUUID()}`;
  const otherAccountId = `account-${randomUUID()}`;

  try {
    await applyMigrations(pool, [{ id: "0002_account_characters", sql: migration }]);
    const initialSlots = await repository.listSlots(accountId);
    assert.deepEqual(initialSlots.map((slot) => slot.status), ["available", "locked", "locked"]);

    const concurrent = await Promise.all(Array.from({ length: 8 }, (_, index) =>
      repository.createCharacter(accountId, `Hero ${index + 1}`)));
    const ids = new Set(concurrent.map((result) => result.character.id));
    assert.equal(ids.size, 1);
    assert.equal(concurrent.filter((result) => result.created).length, 1);
    assert.equal(concurrent.filter((result) => !result.created).length, 7);
    assert.equal(new Set(concurrent.map((result) => result.character.slotIndex)).size, 1);
    assert.equal(concurrent[0]?.character.slotIndex, 1);

    const currentSlots = await repository.listSlots(accountId);
    assert.deepEqual(currentSlots.map((slot) => slot.status), ["occupied", "locked", "locked"]);
    assert.equal(await repository.resolvePlayerId(accountId), concurrent[0]?.character.id);
    assert.equal(await repository.resolvePlayerId(otherAccountId), undefined);
    const otherCharacter = await repository.createCharacter(otherAccountId, "Independent Hero");
    assert.notEqual(otherCharacter.character.id, concurrent[0]?.character.id);

    await assert.rejects(
      pool.query(
        "INSERT INTO player_character (id, owner_account_id, slot_index, display_name) VALUES ($1, $2, 2, $3)",
        [`bypass-${randomUUID()}`, accountId, "Bypass"],
      ),
      /CHARACTER_SLOT_LOCKED|CHARACTER_LIMIT_REACHED/
    );

    // Simulate a future, separately approved policy change without changing the current default.
    await pool.query("UPDATE game_account SET character_limit = 3 WHERE account_id = $1", [accountId]);
    const secondCharacter = await repository.createCharacter(accountId, "Future Hero");
    assert.equal(secondCharacter.created, true);
    assert.equal(secondCharacter.character.slotIndex, 2);
    const expandedSlots = await repository.listSlots(accountId);
    assert.deepEqual(expandedSlots.map((slot) => slot.status), ["occupied", "occupied", "available"]);
  } finally {
    await pool.end();
    await adminPool.query(`DROP SCHEMA IF EXISTS "${schemaName}" CASCADE`);
    await adminPool.end();
  }
});

test("character repository rejects invalid account IDs and display names before database access", async () => {
  const repository = new PostgresCharacterRepository({} as Pool);
  await assert.rejects(repository.createCharacter(" ", "Hero"), /INVALID_ACCOUNT_ID/);
  await assert.rejects(repository.createCharacter("account", "  "), /INVALID_CHARACTER_NAME/);
  await assert.rejects(repository.createCharacter("account", "x".repeat(33)), /INVALID_CHARACTER_NAME/);
});
