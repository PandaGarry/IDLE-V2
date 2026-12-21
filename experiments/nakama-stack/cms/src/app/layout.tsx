import type { Metadata } from 'next'
import React from 'react'

export const metadata: Metadata = {
  title: 'IDLE-RPG Content Studio',
  description: 'Author and publish validated game content.',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>
}
