import { postgresAdapter } from '@payloadcms/db-postgres'
import { lexicalEditor } from '@payloadcms/richtext-lexical'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildConfig } from 'payload'
import contentBundleSchema from '../../contracts/content-bundle.schema.json'
import compiler from '../../shared/content-compiler.cjs'
import { GameContent } from './collections/GameContent'
import { Users } from './collections/Users'

const filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(filename)

const publishGameContent = {
  path: '/game-content/:id/publish',
  method: 'post' as const,
  handler: async (req: any) => {
    const user = req.user as { role?: string } | undefined
    if (!user || user.role !== 'admin') {
      return Response.json({ error: 'Administrator access is required.' }, { status: 403 })
    }

    const id = req.routeParams?.id as string | undefined
    if (!id) return Response.json({ error: 'A content document ID is required.' }, { status: 400 })

    const nakamaUrl = process.env.NAKAMA_URL
    const nakamaHttpKey = process.env.NAKAMA_HTTP_KEY
    if (!nakamaUrl || !nakamaHttpKey) {
      return Response.json({ error: 'Nakama publishing is not configured.' }, { status: 503 })
    }

    try {
      const document = await req.payload.findByID({
        collection: 'game-content',
        id,
        overrideAccess: true,
      })
      const compiled = compiler.compileContentBundle(document.bundle, contentBundleSchema)
      if (compiled.bundle.contentVersion !== document.contentVersion) {
        return Response.json({ error: 'Document version and bundle contentVersion must match.' }, { status: 422 })
      }

      const publishUrl = new URL('/v2/rpc/content.publish', nakamaUrl)
      publishUrl.searchParams.set('http_key', nakamaHttpKey)
      const response = await fetch(publishUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(compiled.bundle),
        cache: 'no-store',
      })
      const responseBody = await response.text()
      if (!response.ok) {
        return Response.json({
          error: 'Nakama rejected the content publication.',
          nakamaStatus: response.status,
          detail: responseBody.slice(0, 2000),
        }, { status: 502 })
      }

      await req.payload.update({
        collection: 'game-content',
        id,
        overrideAccess: true,
        data: {
          publicationState: 'published',
          contentHash: compiled.contentHash,
          publishedAt: new Date().toISOString(),
        },
      })

      return Response.json({
        ok: true,
        contentVersion: compiled.bundle.contentVersion,
        contentHash: compiled.contentHash,
        nakama: responseBody,
      })
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown publication error.'
      return Response.json({ error: message }, { status: 422 })
    }
  },
}

export default buildConfig({
  admin: {
    user: Users.slug,
    importMap: { baseDir: path.resolve(dirname) },
  },
  collections: [Users, GameContent],
  endpoints: [{ ...publishGameContent }],
  editor: lexicalEditor(),
  secret: process.env.PAYLOAD_SECRET || '',
  typescript: { outputFile: path.resolve(dirname, 'payload-types.ts') },
  db: postgresAdapter({
    pool: { connectionString: process.env.DATABASE_URL || '' },
  }),
  localization: {
    locales: [{ code: 'en', label: 'English' }, { code: 'ru', label: 'Русский' }],
    fallback: true,
    defaultLocale: 'en',
  },
})
