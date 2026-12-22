import { withPayload } from '@payloadcms/next/withPayload'
import type { NextConfig } from 'next'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(filename)

const nextConfig: NextConfig = {
  // The browser reaches the container through the host loopback IP, while
  // Next's dev server identifies itself inside Docker. Permit this exact
  // local development origin for Next dev assets and HMR.
  allowedDevOrigins: ['127.0.0.1', 'localhost'],
  turbopack: {
    root: path.resolve(dirname, '..'),
  },
}

export default withPayload(nextConfig)
