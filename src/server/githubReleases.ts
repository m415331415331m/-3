export const OFFICIAL_GITHUB_REPO = 'm415331415331m/M';

export const DEFAULT_CUSTOMER_APK_ASSET_NAME = 'MAWASIL-Customer.apk';
export const DEFAULT_CUSTOMER_IOS_ASSET_NAME = 'MAWASIL-Customer-iOS.ipa';
export const DEFAULT_DRIVER_APK_ASSET_NAME = 'MAWASIL-Driver.apk';
export const DEFAULT_DRIVER_IOS_ASSET_NAME = 'MAWASIL-Driver-iOS.ipa';
export const DEFAULT_EXE_ASSET_NAME = 'MAWASIL-Desktop-Setup.exe';

// Backward-compatible constants
export const DEFAULT_APK_ASSET_NAME = DEFAULT_CUSTOMER_APK_ASSET_NAME;
export const DEFAULT_IOS_ASSET_NAME = DEFAULT_CUSTOMER_IOS_ASSET_NAME;

export const DEFAULT_CUSTOMER_APK_URL = `https://github.com/${OFFICIAL_GITHUB_REPO}/releases/latest/download/${DEFAULT_CUSTOMER_APK_ASSET_NAME}`;
export const DEFAULT_CUSTOMER_IOS_URL = `https://github.com/${OFFICIAL_GITHUB_REPO}/releases/latest/download/${DEFAULT_CUSTOMER_IOS_ASSET_NAME}`;
export const DEFAULT_DRIVER_APK_URL = `https://github.com/${OFFICIAL_GITHUB_REPO}/releases/latest/download/${DEFAULT_DRIVER_APK_ASSET_NAME}`;
export const DEFAULT_DRIVER_IOS_URL = `https://github.com/${OFFICIAL_GITHUB_REPO}/releases/latest/download/${DEFAULT_DRIVER_IOS_ASSET_NAME}`;
export const DEFAULT_DESKTOP_EXE_URL = `https://github.com/${OFFICIAL_GITHUB_REPO}/releases/latest/download/${DEFAULT_EXE_ASSET_NAME}`;

export const DEFAULT_MOBILE_APK_URL = DEFAULT_CUSTOMER_APK_URL;
export const DEFAULT_IOS_IPA_URL = DEFAULT_CUSTOMER_IOS_URL;
export const DEFAULT_RELEASES_PAGE_URL = `https://github.com/${OFFICIAL_GITHUB_REPO}/releases/latest`;

export const DEFAULT_LEGACY_APK_ASSET_NAME = 'MAWASIL-Mobile.apk';

export interface LiveGithubReleaseMeta {
  fromLiveApi?: boolean;
  tagName?: string;
  publishedAt?: string;
  releaseUrl?: string;
  customerApkUrl?: string;
  customerApkTag?: string;
  customerApkAssetName?: string;
  customerApkSizeBytes?: number;
  customerApkIsFallbackUnified?: boolean;
  customerIpaUrl?: string;
  customerIpaTag?: string;
  customerIpaAssetName?: string;
  customerIpaSizeBytes?: number;
  driverApkUrl?: string;
  driverApkTag?: string;
  driverApkAssetName?: string;
  driverApkSizeBytes?: number;
  driverApkIsFallbackUnified?: boolean;
  driverIpaUrl?: string;
  driverIpaTag?: string;
  driverIpaAssetName?: string;
  driverIpaSizeBytes?: number;
  exeAssetUrl?: string;
  exeTag?: string;
  exeAssetName?: string;
  exeSizeBytes?: number;
}

interface GithubReleaseApiAsset {
  name?: string;
  size?: number;
  browser_download_url?: string;
}

interface GithubReleaseApiResponse {
  draft?: boolean;
  prerelease?: boolean;
  tag_name?: string;
  published_at?: string;
  html_url?: string;
  assets?: GithubReleaseApiAsset[];
}

export function extractSafeHttpUrl(candidate: unknown): string {
  const raw = typeof candidate === 'string' ? candidate.trim() : '';
  if (!raw) return '';
  if (raw.startsWith('https://') || raw.startsWith('http://') || raw.startsWith('/')) {
    return raw;
  }
  return '';
}

function isAutoManagedGithubReleaseUrl(url: string): boolean {
  if (!url) return true;
  return (
    url === DEFAULT_CUSTOMER_APK_URL ||
    url === DEFAULT_CUSTOMER_IOS_URL ||
    url === DEFAULT_DRIVER_APK_URL ||
    url === DEFAULT_DRIVER_IOS_URL ||
    url === DEFAULT_DESKTOP_EXE_URL ||
    url.startsWith(`https://github.com/${OFFICIAL_GITHUB_REPO}/releases/`)
  );
}

function extractVersionClean(tagName?: string): string | undefined {
  if (!tagName) return undefined;
  return tagName.replace(/^v/i, '').split('-')[0] || undefined;
}

export function mergeAppVersionsWithRelease(
  stored: Record<string, any> | undefined | null,
  liveRelease?: LiveGithubReleaseMeta | null,
): Record<string, any> {
  const base = stored && typeof stored === 'object' ? stored : {};

  const custAndStored = (base.customerAndroid ?? {}) as Record<string, any>;
  const custIosStored = (base.customerIos ?? {}) as Record<string, any>;
  const drvAndStored = (base.driverAndroid ?? {}) as Record<string, any>;
  const drvIosStored = (base.driverIos ?? {}) as Record<string, any>;
  const desktopStored = (base.desktopWindows ?? base.windowsDesktop ?? {}) as Record<string, any>;

  const custAndCustomRaw = extractSafeHttpUrl(custAndStored.downloadUrl || custAndStored.apkUrl);
  const custIosCustomRaw = extractSafeHttpUrl(custIosStored.downloadUrl || custIosStored.ipaUrl);
  const drvAndCustomRaw = extractSafeHttpUrl(drvAndStored.downloadUrl || drvAndStored.apkUrl);
  const drvIosCustomRaw = extractSafeHttpUrl(drvIosStored.downloadUrl || drvIosStored.ipaUrl);
  const desktopCustomRaw = extractSafeHttpUrl(desktopStored.downloadUrl || desktopStored.installerUrl);

  const custAndCustom = isAutoManagedGithubReleaseUrl(custAndCustomRaw) ? '' : custAndCustomRaw;
  const custIosCustom = isAutoManagedGithubReleaseUrl(custIosCustomRaw) ? '' : custIosCustomRaw;
  const drvAndCustom = isAutoManagedGithubReleaseUrl(drvAndCustomRaw) ? '' : drvAndCustomRaw;
  const drvIosCustom = isAutoManagedGithubReleaseUrl(drvIosCustomRaw) ? '' : drvIosCustomRaw;
  const desktopCustom = isAutoManagedGithubReleaseUrl(desktopCustomRaw) ? '' : desktopCustomRaw;

  const isLiveFeed = Boolean(liveRelease?.fromLiveApi);
  const releasesPageFallback = liveRelease?.releaseUrl || DEFAULT_RELEASES_PAGE_URL;

  const resolvedCustApkUrl = custAndCustom || liveRelease?.customerApkUrl || DEFAULT_CUSTOMER_APK_URL;
  const resolvedDrvApkUrl = drvAndCustom || liveRelease?.driverApkUrl || DEFAULT_DRIVER_APK_URL;
  const resolvedDesktopUrl = desktopCustom || liveRelease?.exeAssetUrl || DEFAULT_DESKTOP_EXE_URL;

  const custIosAvailable = Boolean(custIosCustom || liveRelease?.customerIpaUrl || !isLiveFeed);
  const resolvedCustIpaUrl = custIosCustom || liveRelease?.customerIpaUrl || (isLiveFeed ? releasesPageFallback : DEFAULT_CUSTOMER_IOS_URL);

  const drvIosAvailable = Boolean(drvIosCustom || liveRelease?.driverIpaUrl || !isLiveFeed);
  const resolvedDrvIpaUrl = drvIosCustom || liveRelease?.driverIpaUrl || (isLiveFeed ? releasesPageFallback : DEFAULT_DRIVER_IOS_URL);

  const liveVersionClean = extractVersionClean(liveRelease?.tagName);

  const customerAndroid = {
    version: extractVersionClean(liveRelease?.customerApkTag) || liveVersionClean || custAndStored.version || '2.2.0',
    releaseTag: liveRelease?.customerApkTag || liveRelease?.tagName || custAndStored.releaseTag || undefined,
    buildCode: custAndStored.buildCode ?? custAndStored.build ?? 4,
    minRequired: custAndStored.minRequired || '2.0.0',
    packageId: custAndStored.packageId || 'com.mawasil.customer',
    assetName: liveRelease?.customerApkAssetName || DEFAULT_CUSTOMER_APK_ASSET_NAME,
    available: isLiveFeed ? Boolean(custAndCustom || liveRelease?.customerApkUrl) : true,
    isFallbackUnified: Boolean(!custAndCustom && liveRelease?.customerApkIsFallbackUnified),
    downloadUrl: resolvedCustApkUrl,
    apkUrl: resolvedCustApkUrl,
    fileSizeBytes: liveRelease?.customerApkSizeBytes || custAndStored.fileSizeBytes || undefined,
    releaseNotes:
      custAndStored.releaseNotes ||
      'Standalone MAWASIL Customer Android APK with biometric unlock, 30-day session persistence, stores, cart & live GPS order tracking',
  };

  const customerIos = {
    version: extractVersionClean(liveRelease?.customerIpaTag) || liveVersionClean || custIosStored.version || '2.2.0',
    releaseTag: liveRelease?.customerIpaTag || liveRelease?.tagName || custIosStored.releaseTag || undefined,
    buildNumber: custIosStored.buildNumber ?? 4,
    bundleIdentifier: custIosStored.bundleIdentifier || 'com.mawasil.customer',
    assetName: liveRelease?.customerIpaAssetName || DEFAULT_CUSTOMER_IOS_ASSET_NAME,
    available: custIosAvailable,
    downloadUrl: resolvedCustIpaUrl,
    ipaUrl: custIosAvailable ? resolvedCustIpaUrl : undefined,
    fileSizeBytes: liveRelease?.customerIpaSizeBytes || (custIosAvailable ? custIosStored.fileSizeBytes : undefined) || undefined,
    releaseNotes:
      custIosStored.releaseNotes ||
      'Standalone MAWASIL Customer Apple iOS IPA with Face ID / Touch ID lock, 30-day saved login & instant ordering',
  };

  const driverAndroid = {
    version: extractVersionClean(liveRelease?.driverApkTag) || liveVersionClean || drvAndStored.version || '2.2.0',
    releaseTag: liveRelease?.driverApkTag || liveRelease?.tagName || drvAndStored.releaseTag || undefined,
    buildCode: drvAndStored.buildCode ?? drvAndStored.build ?? 4,
    minRequired: drvAndStored.minRequired || '2.0.0',
    packageId: drvAndStored.packageId || 'com.mawasil.driver',
    assetName: liveRelease?.driverApkAssetName || DEFAULT_DRIVER_APK_ASSET_NAME,
    available: isLiveFeed ? Boolean(drvAndCustom || liveRelease?.driverApkUrl) : true,
    isFallbackUnified: Boolean(!drvAndCustom && liveRelease?.driverApkIsFallbackUnified),
    downloadUrl: resolvedDrvApkUrl,
    apkUrl: resolvedDrvApkUrl,
    fileSizeBytes: liveRelease?.driverApkSizeBytes || drvAndStored.fileSizeBytes || undefined,
    releaseNotes:
      drvAndStored.releaseNotes ||
      'Standalone MAWASIL Driver Android APK with dispatch radar, background GPS, KYC onboarding, OTP handover & earnings wallet',
  };

  const driverIos = {
    version: extractVersionClean(liveRelease?.driverIpaTag) || liveVersionClean || drvIosStored.version || '2.2.0',
    releaseTag: liveRelease?.driverIpaTag || liveRelease?.tagName || drvIosStored.releaseTag || undefined,
    buildNumber: drvIosStored.buildNumber ?? 4,
    bundleIdentifier: drvIosStored.bundleIdentifier || 'com.mawasil.driver',
    assetName: liveRelease?.driverIpaAssetName || DEFAULT_DRIVER_IOS_ASSET_NAME,
    available: drvIosAvailable,
    downloadUrl: resolvedDrvIpaUrl,
    ipaUrl: drvIosAvailable ? resolvedDrvIpaUrl : undefined,
    fileSizeBytes: liveRelease?.driverIpaSizeBytes || (drvIosAvailable ? drvIosStored.fileSizeBytes : undefined) || undefined,
    releaseNotes:
      drvIosStored.releaseNotes ||
      'Standalone MAWASIL Driver Apple iOS IPA with Face ID lock, live dispatch alerts, GPS telemetry & instant earnings',
  };

  const desktopWindows = {
    version: extractVersionClean(liveRelease?.exeTag) || liveVersionClean || desktopStored.version || '2.2.0',
    releaseTag: liveRelease?.exeTag || liveRelease?.tagName || desktopStored.releaseTag || undefined,
    build: desktopStored.build ?? 4,
    channel: desktopStored.channel || 'stable',
    packageId: desktopStored.packageId || 'com.mawasil.desktop',
    assetName: liveRelease?.exeAssetName || DEFAULT_EXE_ASSET_NAME,
    available: isLiveFeed ? Boolean(desktopCustom || liveRelease?.exeAssetUrl) : true,
    downloadUrl: resolvedDesktopUrl,
    installerUrl: resolvedDesktopUrl,
    fileSizeBytes: liveRelease?.exeSizeBytes || desktopStored.fileSizeBytes || undefined,
    releaseNotes:
      desktopStored.releaseNotes ||
      'Unified Merchant + KDS + Operations Admin + SysAdmin desktop console',
  };

  return {
    ...base,
    releasesPageUrl: releasesPageFallback,
    latestTag: liveRelease?.tagName || custAndStored.releaseTag || undefined,
    publishedAt: liveRelease?.publishedAt || undefined,
    autoUpdatedFromRepo: OFFICIAL_GITHUB_REPO,
    customerAndroid,
    customerIos,
    driverAndroid,
    driverIos,
    mobileAndroid: customerAndroid,
    mobileIos: customerIos,
    desktopWindows,
    webPortal: base.webPortal || { version: '2.2.0', releaseNotes: 'Customer & Corporate Public Web Storefront' },
    centralApi: base.centralApi || { version: '2.2.0', schema: 'v2-enterprise' },
  };
}

let cachedRelease: { fetchedAt: number; data: LiveGithubReleaseMeta | null } | null = null;
let inFlightReleaseFetch: Promise<LiveGithubReleaseMeta | null> | null = null;
const CACHE_TTL_MS = 60 * 1000;

function findAssetAcrossReleases(
  releases: GithubReleaseApiResponse[],
  predicate: (nameLower: string, asset: GithubReleaseApiAsset) => boolean,
): { release: GithubReleaseApiResponse; asset: GithubReleaseApiAsset } | null {
  for (const rel of releases) {
    const assets = Array.isArray(rel.assets) ? rel.assets : [];
    const hit = assets.find((a) => predicate(String(a.name || '').toLowerCase(), a));
    if (hit && extractSafeHttpUrl(hit.browser_download_url)) {
      return { release: rel, asset: hit };
    }
  }
  return null;
}

async function fetchLatestGithubReleaseMeta(): Promise<LiveGithubReleaseMeta | null> {
  if (inFlightReleaseFetch) return inFlightReleaseFetch;
  const now = Date.now();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3500);
  inFlightReleaseFetch = (async () => {
    try {
      const res = await fetch(`https://api.github.com/repos/${OFFICIAL_GITHUB_REPO}/releases?per_page=10`, {
        headers: {
          Accept: 'application/vnd.github+json',
          'User-Agent': 'MAWASIL-GOLD-Server/2.2',
        },
        signal: controller.signal,
      });
    if (!res.ok) {
      cachedRelease = { fetchedAt: now, data: cachedRelease?.data ?? null };
      return cachedRelease.data;
    }
    const list = (await res.json()) as GithubReleaseApiResponse[];
    const releases = Array.isArray(list) ? list.filter((r) => !r.draft && !r.prerelease) : [];
    const primaryRelease =
      releases.find((r) =>
        (r.assets || []).some((a) => {
          const n = String(a.name || '').toLowerCase();
          return n.endsWith('.apk') || n.endsWith('.ipa') || n.endsWith('.exe');
        }),
      ) ?? releases[0];

    if (!primaryRelease) {
      cachedRelease = { fetchedAt: now, data: cachedRelease?.data ?? null };
      return cachedRelease.data;
    }

    const custApkDedicated = findAssetAcrossReleases(
      releases,
      (n) => n === DEFAULT_CUSTOMER_APK_ASSET_NAME.toLowerCase() || /customer.*\.apk$/i.test(n),
    );
    const drvApkDedicated = findAssetAcrossReleases(
      releases,
      (n) => n === DEFAULT_DRIVER_APK_ASSET_NAME.toLowerCase() || /driver.*\.apk$/i.test(n),
    );
    const legacyApkMatch = findAssetAcrossReleases(
      releases,
      (n) =>
        n === DEFAULT_LEGACY_APK_ASSET_NAME.toLowerCase() ||
        (n.endsWith('.apk') && !/customer/i.test(n) && !/driver/i.test(n)),
    );

    const custIpaMatch = findAssetAcrossReleases(
      releases,
      (n) =>
        n === DEFAULT_CUSTOMER_IOS_ASSET_NAME.toLowerCase() ||
        /customer.*\.ipa$/i.test(n) ||
        (n.endsWith('.ipa') && !/driver/i.test(n)),
    );
    const drvIpaMatch = findAssetAcrossReleases(
      releases,
      (n) => n === DEFAULT_DRIVER_IOS_ASSET_NAME.toLowerCase() || /driver.*\.ipa$/i.test(n),
    );
    const exeMatch = findAssetAcrossReleases(
      releases,
      (n) => n === DEFAULT_EXE_ASSET_NAME.toLowerCase() || n.endsWith('.exe'),
    );

    const resolvedCustApk = custApkDedicated ?? legacyApkMatch;
    const resolvedDrvApk = drvApkDedicated ?? legacyApkMatch;

    const meta: LiveGithubReleaseMeta = {
      fromLiveApi: true,
      tagName: primaryRelease.tag_name,
      publishedAt: primaryRelease.published_at,
      releaseUrl: primaryRelease.html_url || DEFAULT_RELEASES_PAGE_URL,
      customerApkUrl: extractSafeHttpUrl(resolvedCustApk?.asset.browser_download_url) || undefined,
      customerApkTag: resolvedCustApk?.release.tag_name,
      customerApkAssetName: resolvedCustApk?.asset.name || undefined,
      customerApkSizeBytes: typeof resolvedCustApk?.asset.size === 'number' ? resolvedCustApk.asset.size : undefined,
      customerApkIsFallbackUnified: !custApkDedicated && Boolean(legacyApkMatch),
      customerIpaUrl: extractSafeHttpUrl(custIpaMatch?.asset.browser_download_url) || undefined,
      customerIpaTag: custIpaMatch?.release.tag_name,
      customerIpaAssetName: custIpaMatch?.asset.name || undefined,
      customerIpaSizeBytes: typeof custIpaMatch?.asset.size === 'number' ? custIpaMatch.asset.size : undefined,
      driverApkUrl: extractSafeHttpUrl(resolvedDrvApk?.asset.browser_download_url) || undefined,
      driverApkTag: resolvedDrvApk?.release.tag_name,
      driverApkAssetName: resolvedDrvApk?.asset.name || undefined,
      driverApkSizeBytes: typeof resolvedDrvApk?.asset.size === 'number' ? resolvedDrvApk.asset.size : undefined,
      driverApkIsFallbackUnified: !drvApkDedicated && Boolean(legacyApkMatch),
      driverIpaUrl: extractSafeHttpUrl(drvIpaMatch?.asset.browser_download_url) || undefined,
      driverIpaTag: drvIpaMatch?.release.tag_name,
      driverIpaAssetName: drvIpaMatch?.asset.name || undefined,
      driverIpaSizeBytes: typeof drvIpaMatch?.asset.size === 'number' ? drvIpaMatch.asset.size : undefined,
      exeAssetUrl: extractSafeHttpUrl(exeMatch?.asset.browser_download_url) || undefined,
      exeTag: exeMatch?.release.tag_name,
      exeAssetName: exeMatch?.asset.name || undefined,
      exeSizeBytes: typeof exeMatch?.asset.size === 'number' ? exeMatch.asset.size : undefined,
    };
    cachedRelease = { fetchedAt: now, data: meta };
    return meta;
    } catch {
      cachedRelease = { fetchedAt: now, data: cachedRelease?.data ?? null };
      return cachedRelease.data;
    } finally {
      clearTimeout(timeout);
      inFlightReleaseFetch = null;
    }
  })();
  return inFlightReleaseFetch;
}

export async function getLatestGithubReleaseMeta(options?: { forceRefresh?: boolean }): Promise<LiveGithubReleaseMeta | null> {
  const now = Date.now();
  if (options?.forceRefresh) {
    return fetchLatestGithubReleaseMeta();
  }
  if (!cachedRelease || now - cachedRelease.fetchedAt >= CACHE_TTL_MS) {
    void fetchLatestGithubReleaseMeta().catch(() => {});
  }
  return cachedRelease?.data ?? null;
}
