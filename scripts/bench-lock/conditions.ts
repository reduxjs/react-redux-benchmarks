import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync } from 'node:child_process'

export interface Conditions {
  at: string
  powerScheme?: string
  powerSchemeGuid?: string
  /** Raw GUID of the Windows power mode slider (overlay scheme), when set. */
  powerModeOverlayGuid?: string
  onAC?: boolean
  batteryPercent?: number
  /** Linux cpufreq governor of cpu0. */
  governor?: string
  /** Linux ACPI platform profile (quiet / balanced / performance). */
  platformProfile?: string
  cpuModel: string
  logicalCpus: number
  loadAvg1m?: number
  errors: string[]
}

const isWsl = () => {
  try {
    return /microsoft/i.test(fs.readFileSync('/proc/version', 'utf8'))
  } catch {
    return false
  }
}

const WINDOWS_QUERY = `
$ErrorActionPreference = 'SilentlyContinue'
$scheme = (powercfg /getactivescheme) -join ' '
$bat = Get-CimInstance Win32_Battery | Select-Object -First 1
$reg = Get-ItemProperty 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Power\\User\\PowerSchemes'
[pscustomobject]@{
  scheme = $scheme
  batteryStatus = $bat.BatteryStatus
  batteryPercent = $bat.EstimatedChargeRemaining
  overlayAc = $reg.ActiveOverlayAcPowerScheme
  overlayDc = $reg.ActiveOverlayDcPowerScheme
} | ConvertTo-Json -Compress
`

interface WindowsPower {
  scheme?: string
  batteryStatus?: number
  batteryPercent?: number
  overlayAc?: string
  overlayDc?: string
}

function windowsPower(c: Conditions) {
  const out = execFileSync(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-Command', WINDOWS_QUERY],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 20_000 },
  )
  const p = JSON.parse(out.trim()) as WindowsPower
  const m = /GUID:\s*([0-9a-f-]+)\s*\((.*)\)/i.exec(p.scheme ?? '')
  if (m) {
    c.powerSchemeGuid = m[1]
    c.powerScheme = m[2]
  } else c.errors.push(`could not parse powercfg output: ${p.scheme}`)
  // Win32_Battery.BatteryStatus 2 means on AC. No battery at all: a desktop, so AC.
  c.onAC =
    p.batteryStatus === undefined || p.batteryStatus === null
      ? true
      : p.batteryStatus === 2
  if (typeof p.batteryPercent === 'number') c.batteryPercent = p.batteryPercent
  const overlay = c.onAC ? p.overlayAc : p.overlayDc
  if (overlay) c.powerModeOverlayGuid = overlay
}

function readSys(file: string) {
  try {
    return fs.readFileSync(file, 'utf8').trim()
  } catch {
    return undefined
  }
}

function linuxPower(c: Conditions) {
  c.governor = readSys('/sys/devices/system/cpu/cpu0/cpufreq/scaling_governor')
  c.platformProfile = readSys('/sys/firmware/acpi/platform_profile')
  const supplies = '/sys/class/power_supply'
  let sawMains = false
  for (const name of fs.existsSync(supplies) ? fs.readdirSync(supplies) : []) {
    const type = readSys(path.join(supplies, name, 'type'))
    if (type === 'Mains') {
      sawMains = true
      if (readSys(path.join(supplies, name, 'online')) === '1') c.onAC = true
      else if (c.onAC === undefined) c.onAC = false
    } else if (type === 'Battery') {
      const cap = Number(readSys(path.join(supplies, name, 'capacity')))
      if (!Number.isNaN(cap)) c.batteryPercent = cap
    }
  }
  if (!sawMains && c.batteryPercent === undefined) c.onAC = true
  c.powerScheme = c.platformProfile ?? c.governor
}

export function readConditions(): Conditions {
  const c: Conditions = {
    at: new Date().toISOString(),
    cpuModel: os.cpus()[0]?.model.trim() ?? 'unknown',
    logicalCpus: os.cpus().length,
    errors: [],
  }
  try {
    if (process.platform === 'win32' || isWsl()) windowsPower(c)
    else if (process.platform === 'linux') linuxPower(c)
    if (process.platform === 'linux') {
      c.loadAvg1m = os.loadavg()[0]
      c.governor ??= readSys(
        '/sys/devices/system/cpu/cpu0/cpufreq/scaling_governor',
      )
    }
  } catch (e) {
    c.errors.push(`power query failed: ${(e as Error).message.split('\n')[0]}`)
  }
  return c
}

/** `BENCH_LOCK_PERF_SCHEME` is a regex for acceptable power scheme names. */
const perfPattern = () =>
  new RegExp(process.env.BENCH_LOCK_PERF_SCHEME ?? 'performance', 'i')

/** Problems that make timed results unreliable. Empty means fine. */
export function timedRunProblems(c: Conditions) {
  const problems: string[] = []
  if (c.onAC === false) problems.push('on battery, not AC power')
  if (c.powerScheme === undefined) problems.push('power scheme unknown')
  else if (!perfPattern().test(c.powerScheme))
    problems.push(`power scheme is "${c.powerScheme}", not a performance mode`)
  if (
    c.governor &&
    c.governor !== 'performance' &&
    process.platform === 'linux' &&
    !isWsl()
  )
    problems.push(`cpufreq governor is "${c.governor}"`)
  return problems
}

export function conditionChanges(a: Conditions, b: Conditions) {
  const changes: string[] = []
  for (const key of [
    'powerScheme',
    'powerModeOverlayGuid',
    'onAC',
    'governor',
    'platformProfile',
  ] as const) {
    if (a[key] !== b[key])
      changes.push(`${key}: ${String(a[key])} -> ${String(b[key])}`)
  }
  return changes
}

export interface GitInfo {
  sha?: string
  branch?: string
  dirty?: boolean
  worktree?: string
}

export function gitInfo(cwd: string): GitInfo {
  const git = (...args: string[]) => {
    try {
      return execFileSync('git', args, {
        cwd,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      }).trim()
    } catch {
      return undefined
    }
  }
  const status = git('status', '--porcelain', '--untracked-files=no')
  return {
    sha: git('rev-parse', 'HEAD'),
    branch: git('rev-parse', '--abbrev-ref', 'HEAD'),
    dirty: status === undefined ? undefined : status.length > 0,
    worktree: git('rev-parse', '--show-toplevel'),
  }
}
