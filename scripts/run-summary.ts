// Usage: bun runsum.ts <profiled-run.txt>...
for (const file of process.argv.slice(2)) {
  const text = await Bun.file(file).text()
  const start = text.indexOf('\n{')
  const end = text.lastIndexOf('\n}')
  const data = JSON.parse(text.slice(start + 1, end + 2)) as Record<
    string,
    Record<string, { cdp?: { scriptDuration?: number }; dispatch?: { count?: number } }>
  >
  console.log(`# ${file}`)
  for (const [scenario, versions] of Object.entries(data)) {
    for (const [version, r] of Object.entries(versions)) {
      const script = r.cdp?.scriptDuration ?? NaN
      const count = r.dispatch?.count ?? NaN
      console.log(
        `${scenario.padEnd(24)} ${version.padEnd(26)} script ${script.toFixed(0).padStart(6)}  dispatches ${String(count).padStart(5)}  ms/dispatch ${(script / count).toFixed(3)}`,
      )
    }
  }
}
