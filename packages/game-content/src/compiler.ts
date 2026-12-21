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
  fingerprint: string;
  interactions: readonly AuthoredInteraction[];
}>;

function stableFingerprint(value: string): string {
  let hash = 0xcbf29ce484222325n;
  for (const byte of new TextEncoder().encode(value)) {
    hash ^= BigInt(byte);
    hash = BigInt.asUintN(64, hash * 0x100000001b3n);
  }
  return hash.toString(16).padStart(16, "0");
}

export function compileContent(
  source: AuthoredWorldContent,
  registry: CapabilityRegistry,
): PublishedBundle {
  if (source.schemaVersion !== 1 || !source.contentVersion.trim()) {
    throw new Error("Unsupported content schema or empty content version");
  }
  const seen = new Set<string>();
  for (const interaction of source.interactions) {
    if (!interaction.id.trim() || seen.has(interaction.id)) {
      throw new Error(`Missing or duplicate interaction id: ${interaction.id}`);
    }
    seen.add(interaction.id);
    const capability = registry.get(interaction.capabilityId);
    if (!capability) throw new Error(`Unregistered capability: ${interaction.capabilityId}`);
    if (capability.descriptor.version !== interaction.capabilityVersion) {
      throw new Error(`Incompatible capability version: ${interaction.capabilityId}`);
    }
    if (!interaction.title.trim() || !interaction.targetKind.trim()) {
      throw new Error(`Incomplete interaction definition: ${interaction.id}`);
    }
  }
  const interactions = Object.freeze(source.interactions.map((item) => Object.freeze({ ...item })));
  const canonical = JSON.stringify({ schemaVersion: source.schemaVersion, contentVersion: source.contentVersion, interactions });
  return Object.freeze({
    schemaVersion: 1,
    contentVersion: source.contentVersion,
    fingerprint: stableFingerprint(canonical),
    interactions,
  });
}
