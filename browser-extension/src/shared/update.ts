import type { ExtensionUpdateInfo } from './types'

export const EXTENSION_REPO = 'liandu2024/AnGe-Panel'
export const GITHUB_EXTENSION_RELEASES_API = `https://api.github.com/repos/${EXTENSION_REPO}/releases?per_page=100`
export const GITHUB_EXTENSION_RELEASES_PAGE = `https://github.com/${EXTENSION_REPO}/releases`

export interface GitHubReleaseAssetLike {
  name?: string
  size?: number
  browser_download_url?: string
}

export interface GitHubReleaseLike {
  tag_name?: string
  name?: string
  html_url?: string
  created_at?: string
  published_at?: string
  draft?: boolean
  prerelease?: boolean
  assets?: GitHubReleaseAssetLike[]
}

export interface PanelExtensionReleasePayload {
  tagName?: string
  version?: string
  assetName?: string
  assetSize?: number
  downloadUrl?: string
  releaseUrl?: string
  publishedAt?: string
  source?: string
}

const DEDICATED_EXT_TAG_PREFIXES = ['ext-v', 'extension-v', 'ext-', 'extension-']

export function normalizeVersion(raw: string): string {
  let s = (raw || '').trim()
  s = s.replace(/^[vV]/, '')
  const cut = s.search(/[-+]/)
  if (cut > 0)
    s = s.slice(0, cut)
  return s.trim()
}

export function formatVersionLabel(raw: string): string {
  const norm = normalizeVersion(raw)
  return norm ? `v${norm}` : ''
}

export function parseVersionParts(raw: string): number[] {
  const norm = normalizeVersion(raw)
  if (!norm)
    return []
  return norm.split('.').map((seg) => {
    const match = seg.trim().match(/^\d+/)
    if (!match)
      return 0
    const n = Number.parseInt(match[0], 10)
    return Number.isFinite(n) ? n : 0
  })
}

/** 语义版本比较：a < b 返回 -1，a === b 返回 0，a > b 返回 1 */
export function compareVersions(a: string, b: string): number {
  const pa = parseVersionParts(a)
  const pb = parseVersionParts(b)
  const maxLen = Math.max(pa.length, pb.length)
  for (let i = 0; i < maxLen; i++) {
    const va = pa[i] ?? 0
    const vb = pb[i] ?? 0
    if (va < vb)
      return -1
    if (va > vb)
      return 1
  }
  return 0
}

export function isTrustedExtensionDownloadUrl(raw: string): boolean {
  try {
    const u = new URL((raw || '').trim())
    if (u.protocol !== 'https:')
      return false
    const host = u.hostname.toLowerCase()
    return (
      host === 'github.com'
      || host === 'objects.githubusercontent.com'
      || host.endsWith('.githubusercontent.com')
    )
  }
  catch {
    return false
  }
}

export function isDedicatedExtensionTag(tagName: string): boolean {
  const lower = (tagName || '').trim().toLowerCase()
  return DEDICATED_EXT_TAG_PREFIXES.some(prefix => lower.startsWith(prefix))
}

export function isExtensionZipAssetName(name: string): boolean {
  const lower = (name || '').trim().toLowerCase()
  return lower.startsWith('ange-panel-extension') && lower.endsWith('.zip')
}

/**
 * 仅从明确的扩展独立标签（ext-v* / extension-v*）或带版本号的扩展包文件名中提取扩展版本号。
 * 绝不把主程序版本标签（如 v2.40）误判为扩展版本。
 */
export function extractExplicitExtensionVersion(tagName: string, assetName: string): string {
  const tag = (tagName || '').trim()
  const lowerTag = tag.toLowerCase()
  for (const prefix of DEDICATED_EXT_TAG_PREFIXES) {
    if (lowerTag.startsWith(prefix)) {
      const candidate = normalizeVersion(tag.slice(prefix.length))
      if (candidate && /^\d+(\.\d+)*$/.test(candidate))
        return candidate
    }
  }

  const asset = (assetName || '').trim()
  const lowerAsset = asset.toLowerCase()
  if (lowerAsset.startsWith('ange-panel-extension-v') && lowerAsset.endsWith('.zip')) {
    const candidate = normalizeVersion(asset.slice('ange-panel-extension-v'.length, -'.zip'.length))
    if (candidate && /^\d+(\.\d+)*$/.test(candidate))
      return candidate
  }
  if (lowerAsset.startsWith('ange-panel-extension_') && lowerAsset.endsWith('.zip')) {
    const candidate = normalizeVersion(asset.slice('ange-panel-extension_'.length, -'.zip'.length))
    if (candidate && /^\d+(\.\d+)*$/.test(candidate))
      return candidate
  }

  return ''
}

function parseTimestamp(publishedAt?: string, createdAt?: string): number {
  for (const raw of [publishedAt, createdAt]) {
    const s = (raw || '').trim()
    if (!s)
      continue
    const ts = Date.parse(s)
    if (Number.isFinite(ts))
      return ts
  }
  return 0
}

export function pickLatestExtensionRelease(
  releases: GitHubReleaseLike[],
  currentVersion: string,
  checkedAt = Date.now(),
): ExtensionUpdateInfo | null {
  const normCurrent = normalizeVersion(currentVersion)
  let best: {
    version: string
    tagName: string
    assetName: string
    downloadUrl: string
    releaseUrl: string
    timestamp: number
  } | null = null

  for (const rel of releases) {
    if (!rel || rel.draft || rel.prerelease)
      continue

    const assets = Array.isArray(rel.assets) ? rel.assets : []
    let chosen: GitHubReleaseAssetLike | null = null
    for (const asset of assets) {
      if (!asset?.name || !asset?.browser_download_url)
        continue
      if (!isExtensionZipAssetName(asset.name))
        continue
      if (!isTrustedExtensionDownloadUrl(asset.browser_download_url))
        continue
      if (asset.name.trim().toLowerCase() === 'ange-panel-extension.zip') {
        chosen = asset
        break
      }
      if (!chosen)
        chosen = asset
    }

    if (!chosen || !chosen.name || !chosen.browser_download_url)
      continue

    const tagName = (rel.tag_name || '').trim()
    const version = extractExplicitExtensionVersion(tagName, chosen.name)
    if (!version)
      continue

    const rawReleaseUrl = (rel.html_url || '').trim()
    const releaseUrl = isTrustedExtensionDownloadUrl(rawReleaseUrl)
      ? rawReleaseUrl
      : GITHUB_EXTENSION_RELEASES_PAGE
    const timestamp = parseTimestamp(rel.published_at, rel.created_at)

    if (!best) {
      best = {
        version,
        tagName,
        assetName: chosen.name.trim(),
        downloadUrl: chosen.browser_download_url.trim(),
        releaseUrl,
        timestamp,
      }
      continue
    }

    const cmp = compareVersions(version, best.version)
    if (cmp > 0 || (cmp === 0 && timestamp > best.timestamp)) {
      best = {
        version,
        tagName,
        assetName: chosen.name.trim(),
        downloadUrl: chosen.browser_download_url.trim(),
        releaseUrl,
        timestamp,
      }
    }
  }

  if (!best)
    return null

  return {
    currentVersion: normCurrent,
    latestVersion: best.version,
    hasUpdate: Boolean(normCurrent) && compareVersions(best.version, normCurrent) > 0,
    tagName: best.tagName,
    assetName: best.assetName,
    downloadUrl: best.downloadUrl,
    releaseUrl: best.releaseUrl,
    checkedAt,
    source: 'github_api',
  }
}

export function parsePanelExtensionRelease(
  payload: PanelExtensionReleasePayload | null | undefined,
  currentVersion: string,
  checkedAt = Date.now(),
): ExtensionUpdateInfo | null {
  if (!payload || payload.source === 'fallback')
    return null

  const tagName = (payload.tagName || '').trim()
  const assetName = (payload.assetName || '').trim()
  const downloadUrl = (payload.downloadUrl || '').trim()
  if (!downloadUrl || !isTrustedExtensionDownloadUrl(downloadUrl))
    return null

  // 严格校验是扩展自身的版本，防止主程序 tag（如 v2.40）误报为扩展新版
  const explicitVersion = extractExplicitExtensionVersion(tagName, assetName)
  const latestVersion = explicitVersion || (isDedicatedExtensionTag(tagName) ? normalizeVersion(payload.version || '') : '')
  if (!latestVersion)
    return null

  const normCurrent = normalizeVersion(currentVersion)
  const rawReleaseUrl = (payload.releaseUrl || '').trim()
  const releaseUrl = isTrustedExtensionDownloadUrl(rawReleaseUrl)
    ? rawReleaseUrl
    : GITHUB_EXTENSION_RELEASES_PAGE

  return {
    currentVersion: normCurrent,
    latestVersion,
    hasUpdate: Boolean(normCurrent) && compareVersions(latestVersion, normCurrent) > 0,
    tagName,
    assetName: assetName || 'ange-panel-extension.zip',
    downloadUrl,
    releaseUrl,
    checkedAt,
    source: 'panel_api',
  }
}
