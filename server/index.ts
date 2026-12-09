import { createApp } from './app.ts'
import { loadConfig } from './config.ts'

const cfg = loadConfig()
const { app } = createApp(cfg)

app.listen(cfg.port, '0.0.0.0', () => {
  // Only whether secrets are present, never their values.
  console.log(
    `citizenry server on :${cfg.port} · anam=${cfg.anamApiKey ? 'configured' : 'not configured'} · ` +
      `session ${cfg.sessionSeconds}s · max ${cfg.maxConcurrent} open, ${cfg.maxPerDay}/day, ${cfg.maxPerIpPerHour}/ip/hour`,
  )
})
