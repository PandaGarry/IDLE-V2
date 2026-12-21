export type ExecutionContext = Readonly<{ actorId: string }>;

export type CapabilityDescriptor<TInput = unknown> = Readonly<{
  id: string;
  version: number;
  domain: string;
  title: string;
  inputGuard: (value: unknown) => value is TInput;
  interaction: Readonly<{ id: string; label: string }>;
}>;

export type RegisteredCapability<TInput = unknown> = Readonly<{
  descriptor: CapabilityDescriptor<TInput>;
  execute: (input: TInput, context: ExecutionContext) => Promise<unknown>;
}>;

export class CapabilityRegistry {
  readonly #capabilities = new Map<string, RegisteredCapability>();

  register<TInput>(capability: RegisteredCapability<TInput>): void {
    const { id, version, domain, interaction } = capability.descriptor;
    if (!/^[a-z][a-z0-9]*(\.[a-z][a-z0-9-]*)+$/.test(id)) {
      throw new Error(`Invalid capability id: ${id}`);
    }
    if (!Number.isInteger(version) || version < 1) throw new Error("Capability version must be a positive integer");
    if (!domain.trim() || !interaction.id.trim() || !interaction.label.trim()) {
      throw new Error("Capability domain and interaction metadata are required");
    }
    if (this.#capabilities.has(id)) throw new Error(`Duplicate capability: ${id}`);
    const descriptor = Object.freeze({
      ...capability.descriptor,
      interaction: Object.freeze({ ...capability.descriptor.interaction }),
    });
    this.#capabilities.set(id, Object.freeze({ descriptor, execute: capability.execute }) as RegisteredCapability);
  }

  get(id: string): RegisteredCapability | undefined {
    return this.#capabilities.get(id);
  }

  list(): readonly CapabilityDescriptor[] {
    return Object.freeze([...this.#capabilities.values()].map(({ descriptor }) => descriptor));
  }
}
