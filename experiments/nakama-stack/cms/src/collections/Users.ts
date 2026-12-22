import type { CollectionConfig } from 'payload'

const isAdmin = ({ req }: { req: { user?: unknown } }) => {
  const user = req.user as { role?: string } | undefined
  return user?.role === 'admin'
}

const canCreateUser = async ({ req }: { req: any }) => {
  if (req.user) return isAdmin({ req })
  const result = await req.payload.count({ collection: 'users', overrideAccess: true })
  return result.totalDocs === 0
}

export const Users: CollectionConfig = {
  slug: 'users',
  auth: true,
  admin: {
    useAsTitle: 'email',
    defaultColumns: ['email', 'role'],
  },
  access: {
    admin: isAdmin,
    create: canCreateUser,
    read: isAdmin,
    update: isAdmin,
    delete: isAdmin,
  },
  fields: [
    {
      name: 'role',
      type: 'select',
      required: true,
      defaultValue: 'admin',
      options: [{ label: 'Administrator', value: 'admin' }],
      access: { update: isAdmin },
    },
  ],
}
