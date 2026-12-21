declare const compiler: {
  compileContentBundle(
    source: unknown,
    schema: unknown
  ): {
    bundle: Record<string, any>
    contentHash: string
    canonicalJson: string
  }
}
export = compiler
