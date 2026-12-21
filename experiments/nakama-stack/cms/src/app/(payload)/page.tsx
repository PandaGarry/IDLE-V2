export default function HomePage() {
  return (
    <main style={{ maxWidth: 760, margin: '5rem auto', padding: '0 1.5rem', fontFamily: 'system-ui' }}>
      <h1>IDLE-RPG Content Studio</h1>
      <p>Author game content, validate it against the shared contract, then publish an immutable version to Nakama.</p>
      <p><a href="/admin">Open the Payload admin panel</a></p>
    </main>
  )
}
