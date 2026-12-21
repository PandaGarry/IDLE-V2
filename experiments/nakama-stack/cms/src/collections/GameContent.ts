import type { CollectionConfig } from 'payload'
import contentBundleSchema from '../../../contracts/content-bundle.schema.json'

const isAdmin = ({ req }: { req: { user?: unknown } }) => {
  const user = req.user as { role?: string } | undefined
  return user?.role === 'admin'
}

export const GameContent: CollectionConfig = {
  slug: 'game-content',
  admin: {
    useAsTitle: 'contentVersion',
    defaultColumns: ['contentVersion', 'publicationState', 'contentHash', 'updatedAt'],
    description: 'Edit a complete game-content bundle. Validate and publish it to Nakama only after reviewing the draft.',
  },
  access: {
    create: isAdmin,
    read: isAdmin,
    update: isAdmin,
    delete: isAdmin,
  },
  fields: [
    {
      name: 'contentVersion',
      type: 'text',
      required: true,
      unique: true,
      index: true,
      admin: { description: 'Stable release label, e.g. ethelia-slice-002.' },
    },
    {
      name: 'bundle',
      type: 'json',
      required: true,
      jsonSchema: {
        uri: 'https://idle-rpg.local/contracts/content-bundle.v1.schema.json',
        fileMatch: ['https://idle-rpg.local/contracts/content-bundle.v1.schema.json'],
        schema: contentBundleSchema,
      },
      admin: {
        description: 'The shared contract is also validated by the publish compiler. Keep all entity IDs stable.',
      },
    },
    {
      name: 'publicationState',
      type: 'select',
      required: true,
      defaultValue: 'draft',
      options: [
        { label: 'Draft', value: 'draft' },
        { label: 'Published', value: 'published' },
      ],
      access: { update: isAdmin },
    },
    {
      name: 'contentHash',
      type: 'text',
      admin: { readOnly: true },
    },
    {
      name: 'publishedAt',
      type: 'date',
      admin: { readOnly: true },
    },
  ],
}
