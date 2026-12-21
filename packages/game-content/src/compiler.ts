import { createHash } from "node:crypto";
import type { CapabilityRegistry } from "../../game-core/src/capability-registry.js";

export type AuthoredInteraction = Readonly<{
  id: string;
  capabilityId: string;
  capabilityVersion: number;
  title: string;
  targetKind: string;
}>;

export type AuthoredWorldContent = Readonly<{
  schemaVersion: 1;
  contentVersion: string;
  interactions: readonly AuthoredInteraction[];
}>;

export type PublishedBundle = Readonly<{
  schemaVersion: 1;
  contentVersion: string;
  contentHash: string;
  interactions: readonly AuthoredInteraction[];
}>;

const CONTENT_ID = /^[a-z][a-z0-9]*(?:[.-][a-z0-9]+)*$/;
const TARGET_KIND = /^[a-z][a-z0-9-]{0,63}$/;
const CONTENT_VERSION = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f]/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasExactKeys(value: Record<string, unknown>, expected: readonly string[]): boolean {
  const actual = Object.keys(value).sort();
  const keys = [...expected].sort();
  return actual.length === keys.length && actual.every((key, index) => key === keys[index]);
}

function assertAuthoredContent(value: unknown): asserts value is AuthoredWorldContent {
  if (!isRecord(value) || !hasExactKeys(value, ["schemaVersion", "contentVersion", "interactions"])) {
    throw new Error("INVALID_CONTENT_SHAPE");
  }
  if (value.schemaVersion !== 1) throw new Error("UNSUPPORTED_CONTENT_SCHEMA");
  if (typeof value.contentVersion !== "string" || !CONTENT_VERSION.test(value.contentVersion)) {
    throw new Error("INVALID_CONTENT_VERSION");
  }
  if (!Array.isArray(value.interactions) || value.interactions.length > 10_000) {
    throw new Error("INVALID_CONTENT_INTERACTIONS");
  }

  for (const raw of value.interactions) {
    if (!isRecord(raw) || !hasExactKeys(raw, ["id", "capabilityId", "capabilityVersion", "title", "targetKind"])) {
      throw new Error("INVALID_INTERACTION_SHAPE");
    }
    if (typeof raw.id !== "string" || !CONTENT_ID.test(raw.id) ||
        typeof raw.capabilityId !== "string" || !CONTENT_ID.test(raw.capabilityId)) {
      throw new Error("INVALID_INTERACTION_ID");
    }
    if (!Number.isSafeInteger(raw.capabilityVersion) || (raw.capabilityVersion as number) < 1) {
      throw new Error("INVALID_CAPABILITY_VERSION");
    }
    if (typeof raw.title !== "string" || raw.title.trim().length < 1 ||
        raw.title.length > 120 || CONTROL_CHARACTERS.test(raw.title)) {
      throw new Error("INVALID_INTERACTION_TITLE");
    }
    if (typeof raw.targetKind !== "string" || !TARGET_KIND.test(raw.targetKind)) {
      throw new Error("INVALID_INTERACTION_TARGET_KIND");
    }
  }
}

function compareStableIds(left: AuthoredInteraction, right: AuthoredInteraction): number {
  return left.id < right.id ? -1 : left.id > right.id ? 1 : 0;
}

/**
 * Compiles a CMS-independent, immutable content bundle.
 * Canonical ordering is explicit so database/query order cannot change the hash.
 */
export function compileContent(
  source: unknown,
  registry: CapabilityRegistry,
): PublishedBundle {
  assertAuthoredContent(source);

  const seen = new Set<string>();
  for (const interaction of source.interactions) {
    if (seen.has(interaction.id)) throw new Error(`DUPLICATE_INTERACTION_ID:${interaction.id}`);
    seen.add(interaction.id);
    const capability = registry.get(interaction.capabilityId);
    if (!capability) throw new Error(`UNREGISTERED_CAPABILITY:${interaction.capabilityId}`);
    if (capability.descriptor.version !== interaction.capabilityVersion) {
      throw new Error(`INCOMPATIBLE_CAPABILITY_VERSION:${interaction.capabilityId}`);
    }
  }

  const interactions = Object.freeze(
    source.interactions
      .map((item) => Object.freeze({
        id: item.id,
        capabilityId: item.capabilityId,
        capabilityVersion: item.capabilityVersion,
        title: item.title,
        targetKind: item.targetKind,
      }))
      .sort(compareStableIds),
  );
  const canonical = JSON.stringify({
    schemaVersion: source.schemaVersion,
    contentVersion: source.contentVersion,
    interactions,
  });
  const contentHash = createHash("sha256").update(canonical, "utf8").digest("hex");

  return Object.freeze({
    schemaVersion: 1,
    contentVersion: source.contentVersion,
    contentHash,
    interactions,
  });
}
