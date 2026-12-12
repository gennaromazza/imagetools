export type DesktopToolId = "suite-launcher" | "image-party-frame" | "batch-print-layout" | "id-photo" | "archivio-flow" | "image-converter" | "image-file-finder" | "cache-sweep" | "filex-send" | "backup-guard" | "photo-selector-app" | "album-flow";
export type DesktopAlbumFlowHandoffTargetToolId = "album-flow";
export interface DesktopAlbumFlowHandoffAsset {
    assetId: string;
    relativePath: string;
    absolutePath?: string;
    sourceFileKey?: string;
    fileName: string;
    width: number;
    height: number;
    aspectRatio: number;
    orientation: "vertical" | "horizontal" | "square";
    selected: boolean;
    selectionOrder: number;
    rating: number;
    pickStatus: DesktopPickStatus;
    colorLabel: DesktopColorLabel | null;
    customLabels: string[];
    labelIds: string[];
    rotationDegrees?: number;
    size?: number;
}
export interface DesktopAlbumFlowHandoffManifestV1 {
    schemaVersion: 1;
    handoffId: string;
    sourceToolId: "photo-selector-app" | "archivio-flow";
    sourceRoot: string;
    projectId: string;
    projectName: string;
    selectorRevision?: string;
    createdAt: string;
    expiresAt: string;
    labels: Array<{ id: string; name: string; color?: string; source: "selector-custom" | "selector-color" | "album" }>;
    assets: DesktopAlbumFlowHandoffAsset[];
}
export interface DesktopAlbumFlowHandoffRequest { manifest: DesktopAlbumFlowHandoffManifestV1; }
export type DesktopPhotoToolHandoffTargetToolId = "image-party-frame" | "batch-print-layout" | "id-photo" | "album-flow";
export interface DesktopPhotoToolHandoffRequest {
    albumFlow?: DesktopAlbumFlowHandoffManifestV1;
    targetToolId: DesktopPhotoToolHandoffTargetToolId;
    sourceRoot: string;
    absolutePaths: string[];
}
export interface DesktopPhotoToolHandoffFile {
    absolutePath: string;
    relativePath: string;
    fileName: string;
    size: number;
    lastModified: number;
}
export interface DesktopPhotoToolHandoff {
    albumFlow?: DesktopAlbumFlowHandoffManifestV1;
    schemaVersion: 1;
    handoffId: string;
    sourceToolId: DesktopToolId;
    targetToolId: DesktopPhotoToolHandoffTargetToolId;
    sourceRoot: string;
    files: DesktopPhotoToolHandoffFile[];
    createdAt: string;
    expiresAt: string;
}
export interface DesktopPhotoToolHandoffSendResult {
    ok: boolean;
    message: string;
    fileCount: number;
    targetToolId: DesktopPhotoToolHandoffTargetToolId;
    handoffPath?: string;
}
export type DesktopReleaseChannel = "stable" | "beta";
export type DesktopThumbnailProfile = "ultra-fast" | "fast" | "balanced";
export type DesktopRamBudgetPreset = "conservative" | "default" | "performance" | "maximum";
export type DesktopDiskCacheBudgetPreset = "compact" | "balanced" | "performance" | "unlimited";
export type DesktopPhotoSortMode = "name" | "orientation" | "rating" | "createdAt" | "manual";
export type DesktopCustomLabelTone = "sand" | "rose" | "green" | "blue" | "purple" | "slate";
export type DesktopColorLabel = "red" | "yellow" | "green" | "blue" | "purple";
export type DesktopPickStatus = "picked" | "rejected" | "unmarked";
export interface DesktopRuntimeInfo {
    shell: "electron";
    platform: string;
    isPackaged: boolean;
    appVersion: string;
    toolId: DesktopToolId;
    toolName: string;
    releaseChannel: DesktopReleaseChannel;
    aiSidecarInstalled: boolean;
    installedTools: DesktopToolInstallState[];
}
export interface DesktopSuiteNotification {
    id: string;
    toolId: DesktopToolId;
    title: string;
    message: string;
    createdAt: number;
}
export interface DesktopDockState {
    schemaVersion: 2;
    enabled?: boolean;
    x: number;
    y: number;
    opacity: number;
    collapsed: boolean;
    autoHide: boolean;
    toolOrder: DesktopToolId[];
    visibleToolCount: number;
    settingsOpen: boolean;
    notificationCenterOpen: boolean;
    edgeAnchor: "bottom" | "left" | "right";
}
export type DesktopSuiteUpdateStatus = "idle" | "disabled" | "checking" | "up-to-date" | "available" | "downloading" | "ready" | "installing" | "error";
export interface DesktopSuiteUpdateState {
    status: DesktopSuiteUpdateStatus;
    currentVersion: string;
    availableVersion: string | null;
    percent: number | null;
    transferredBytes: number;
    totalBytes: number | null;
    bytesPerSecond: number | null;
    error: string | null;
}
export type DesktopToolInstallStatus = "installed" | "not-installed" | "update-available" | "suite-update-required";
export interface DesktopToolInstallState {
    toolId: DesktopToolId;
    toolName: string;
    productName: string;
    installed: boolean;
    executablePath: string | null;
    installedVersion: string | null;
    latestVersion: string | null;
    releaseHighlights: string[];
    status: DesktopToolInstallStatus;
}
export interface DesktopToolReleaseEntry {
    toolId: DesktopToolId;
    version: string;
    channel: DesktopReleaseChannel;
    installerUrl: string;
    installerSha256: string;
    minLauncherVersion: string;
    publishedAt: string;
    /** Concise, user-facing list of improvements included in this tool release. */
    highlights: string[];
}
export interface DesktopReleaseManifest {
    schemaVersion: 1;
    generatedAt: string;
    generatedBy: string;
    payloadSha256?: string;
    payloadSignature?: string;
    signatureAlgorithm?: "hmac-sha256";
    channels: DesktopReleaseChannel[];
    releases: DesktopToolReleaseEntry[];
}
export interface DesktopToolUpdateCheckResult {
    toolId: DesktopToolId;
    channel: DesktopReleaseChannel;
    currentVersion: string | null;
    available: boolean;
    release: DesktopToolReleaseEntry | null;
    reason?: "up-to-date" | "new-version" | "not-installed" | "not-found" | "suite-update-required";
}
export type DesktopToolUpdateJobStatus = "queued" | "downloading" | "downloaded" | "verifying" | "ready-to-apply" | "applying" | "completed" | "failed";
export interface DesktopToolUpdateJob {
    id: string;
    toolId: DesktopToolId;
    channel: DesktopReleaseChannel;
    status: DesktopToolUpdateJobStatus;
    installerPath: string | null;
    releaseVersion: string | null;
    downloadedBytes: number;
    totalBytes: number | null;
    checksumVerified: boolean;
    retries: number;
    error?: string;
    createdAt: number;
    updatedAt: number;
}
export interface DesktopAiSidecarStatus {
    installed: boolean;
    pythonFound: boolean;
    serverScriptPath: string | null;
    requirementsPath: string | null;
    health: "unknown" | "ok" | "missing-runtime" | "missing-script";
}
export interface DesktopFolderEntry {
    name: string;
    relativePath: string;
    absolutePath: string;
    size: number;
    lastModified: number;
    createdAt: number;
}
export interface DesktopFolderOpenDiagnostics {
    source: "desktop-native";
    selectedPath: string;
    topLevelSupportedCount: number;
    nestedSupportedDiscardedCount: number;
    totalSupportedSeen: number;
    nestedDirectoriesSeen: number;
    scanMs?: number;
    statMs?: number;
    nestedScanSkipped?: boolean;
    recursiveScanEnabled?: boolean;
    scannedDirectoryCount?: number;
    unreadableDirectoryCount?: number;
}
export interface DesktopFolderOpenOptions {
    recursive?: boolean;
    relativePathMode?: "legacy" | "project-relative";
    includeExtendedImages?: boolean;
}
export type DesktopSelectionMode = "project" | "free";
export interface DesktopSourceVolumeInfo {
    mountPath: string;
    label?: string;
    serialNumber?: string;
    filesystem?: string;
    totalBytes?: number;
    isRemovable?: boolean;
}
export interface DesktopSourceIdentity {
    schemaVersion: 1;
    sourceId: string;
    inventoryFingerprint: string;
    rootPath: string;
    rootFolderName: string;
    rootRelativePath: string;
    fileCount: number;
    totalBytes: number;
    isWritable: boolean;
    volume?: DesktopSourceVolumeInfo;
}
export interface DesktopFolderOpenResult {
    name: string;
    rootPath: string;
    entries: DesktopFolderEntry[];
    sourceIdentity?: DesktopSourceIdentity;
    diagnostics?: DesktopFolderOpenDiagnostics;
}
export interface DesktopFilePayload {
    name: string;
    absolutePath: string;
    bytes: Uint8Array;
    size: number;
    lastModified: number;
}
export interface DesktopIdPhotoWorkingCopyRequest {
    jobId: string;
    sourcePath: string;
}
export interface DesktopIdPhotoWorkingCopyResult {
    jobId: string;
    sourcePath: string;
    workingPath: string;
    createdAt: number;
}
export interface DesktopIdPhotoWorkingCleanupResult {
    jobId: string;
    removed: boolean;
}
export interface DesktopIdPhotoBackgroundRequest {
    jobId: string;
    sourcePath: string;
    mode: "uniform" | "replace";
    backgroundColor: string;
    strength: number;
}
export interface DesktopIdPhotoBackgroundResult {
    status: "completed";
    processedPath: string;
    maskPath: string;
    maskSha256: string;
    modelVersion: string;
}
export interface DesktopIdPhotoPrintPage {
    jpegBytes: Uint8Array;
}
export interface DesktopIdPhotoPrintRequest {
    title: string;
    sheetWidthMm: number;
    sheetHeightMm: number;
    pages: DesktopIdPhotoPrintPage[];
    showDialog?: boolean;
    deviceName?: string;
    copies?: number;
}
export interface DesktopIdPhotoPrintResult {
    status: "submitted" | "cancelled" | "failed";
    error?: string;
}
export interface DesktopIdPhotoPrinter {
    name: string;
    displayName: string;
    description: string;
}
export interface DesktopAtomicWriteFile {
    fileName: string;
    bytes: Uint8Array;
}
export interface DesktopAtomicWriteFinalizeRecovery {
    directoryPath: string;
    expectedFileNames: string[];
}
export interface DesktopFileStat {
    name: string;
    absolutePath: string;
    size: number;
    lastModified: number;
}
export interface DesktopFileFingerprint extends DesktopFileStat {
    sha256: string;
}
export interface DesktopRenderedImage {
    bytes: Uint8Array;
    mimeType: string;
    width: number;
    height: number;
}
export type DesktopPsdJpegConversionStatus = "idle" | "running" | "completed" | "cancelled" | "error";
export interface DesktopPsdJpegConversionRequest {
    inputPaths: string[];
}
export interface DesktopPsdJpegConversionResult {
    sourcePath: string;
    outputPath?: string;
    status: "generated" | "skipped" | "error";
    error?: string;
}
export interface DesktopPsdJpegConversionProgress {
    jobId: string | null;
    status: DesktopPsdJpegConversionStatus;
    total: number;
    completed: number;
    generated: number;
    skipped: number;
    errors: number;
    currentFile: string | null;
    outputDirectories: string[];
    startedAt: number | null;
    finishedAt: number | null;
    error: string | null;
    results: DesktopPsdJpegConversionResult[];
}
export interface DesktopThumbnailFrame {
    token: string;
    src: string;
    width: number;
    height: number;
}
export interface DesktopCachedThumbnailFrame {
    id: string;
    frame: DesktopThumbnailFrame;
}
export interface DesktopThumbnailRequestOptions {
    minimumEmbeddedShortSide?: number;
    preferEmbeddedPreview?: boolean;
    profile?: DesktopThumbnailProfile;
    skipDiskCacheRead?: boolean;
    allowDirectEmbeddedJpeg?: boolean;
    /** Copia locale a 2400 px per le foto pesanti, da cui ricavare le taglie minori: serve a chi chiede più taglie della stessa foto (Album Flow su disco di rete). Costa circa il triplo per la prima miniatura, quindi va chiesta esplicitamente. */
    usePreviewMaster?: boolean;
}
export interface DesktopThumbnailBatchRequest {
    id: string;
    absolutePath: string;
    maxDimension: number;
    quality: number;
    sourceFileKey?: string;
    options?: DesktopThumbnailRequestOptions;
}
export interface DesktopThumbnailBatchResult {
    id: string;
    image: DesktopRenderedImage | null;
}
export interface DesktopImageDimensions {
    width: number;
    height: number;
}
export interface DesktopPreviewOptions {
    maxDimension?: number;
    sourceFileKey?: string;
    /** Vedi DesktopThumbnailRequestOptions.usePreviewMaster. */
    usePreviewMaster?: boolean;
}
export interface DesktopEditorCandidate {
    path: string;
    label: string;
}
export interface DesktopThumbnailCacheLookupEntry {
    id: string;
    absolutePath: string;
    sourceFileKey?: string;
}
export interface DesktopCachedThumbnail {
    id: string;
    bytes: Uint8Array;
    mimeType: string;
    width: number;
    height: number;
}
export interface DesktopPhotoFileRenameItem {
    fromAbsolutePath: string;
    toFileName: string;
}
export interface DesktopPhotoFileRenameResult {
    fromAbsolutePath: string;
    toAbsolutePath: string;
    ok: boolean;
    error?: string;
}
export interface DesktopCaptureTimeReading {
    absolutePath: string;
    captureTimeMs: number | null;
    cameraModel: string | null;
    hasExifDate: boolean;
}
export interface DesktopThumbnailCacheInfo {
    currentPath: string;
    defaultPath: string;
    usesCustomPath: boolean;
    entryCount: number;
    totalBytes: number;
    rawRenderCacheHit?: number;
    effectiveThumbnailRamMaxEntries?: number;
    effectiveThumbnailRamMaxBytes?: number;
    effectiveRenderedPreviewMaxEntries?: number;
    effectiveRenderedPreviewMaxBytes?: number;
    effectivePreviewSourceMaxEntries?: number;
    effectivePreviewSourceMaxBytes?: number;
    systemTotalMemoryBytes?: number;
    ramBudgetPreset?: DesktopRamBudgetPreset;
    ramBudgetBytes?: number;
    diskBudgetPreset?: DesktopDiskCacheBudgetPreset;
    diskBudgetBytes?: number | null;
}
export interface DesktopStorageVolumeInfo {
    mountPath: string;
    label: string;
    freeBytes: number;
    totalBytes: number;
    isSystem: boolean;
    isWritable: boolean;
}
export type DesktopCacheRecommendationReason = "healthy" | "low-space-recommendation" | "already-custom" | "no-suitable-volume" | "dismissed" | "unsupported-platform";
export interface DesktopCacheLocationRecommendation {
    shouldPrompt: boolean;
    currentPath: string;
    recommendedPath: string | null;
    currentVolume: DesktopStorageVolumeInfo | null;
    recommendedVolume: DesktopStorageVolumeInfo | null;
    reason: DesktopCacheRecommendationReason;
    dismissed: boolean;
}
export interface DesktopCacheMigrationResult {
    ok: boolean;
    cacheInfo?: DesktopThumbnailCacheInfo;
    copiedEntries: number;
    removedSourceEntries: number;
    error?: string;
}
export interface DesktopPhotoFilterPreset {
    id: string;
    name: string;
    filters: {
        pickStatus: "all" | DesktopPickStatus;
        ratingFilter: string;
        colorLabel: "all" | DesktopColorLabel;
        customLabelFilter?: string;
        folderFilter?: string;
        seriesFilter?: string;
        timeClusterFilter?: string;
        searchQuery?: string;
    };
}
export interface DesktopPhotoSelectorPreferences {
    colorNames: Record<DesktopColorLabel, string>;
    filterPresets: DesktopPhotoFilterPreset[];
    customLabelsCatalog: string[];
    customLabelColors: Record<string, DesktopCustomLabelTone>;
    customLabelShortcuts: Record<string, string | null>;
    thumbnailProfile: DesktopThumbnailProfile;
    sortCacheEnabled: boolean;
    cardSize: number;
    rootFolderPathOverride: string;
    preferredEditorPath: string;
    ramBudgetPreset: DesktopRamBudgetPreset;
    autoAdvanceOnAction: boolean;
}
export interface DesktopPhotoSelectorProjectFile {
    schemaVersion: 1;
    app: "image-select-pro";
    updatedAt: number;
    projectMode?: "master";
    projectId?: string;
    projectRootFolderName?: string;
    createdAt?: number;
    projectName?: string;
    preferences?: Partial<DesktopPhotoSelectorPreferences>;
    folderState?: {
        activeAssetIds?: string[];
        assetStates?: DesktopFolderCatalogAssetState[];
    };
}
export interface DesktopPhotoSelectorProjectLocation {
    rootPath: string;
    project: DesktopPhotoSelectorProjectFile;
}
export interface DesktopNestedProjectScanOptions {
    maxDepth?: number;
    maxDirectories?: number;
}
export interface DesktopPhotoSelectorProjectRelocationResult {
    ok: boolean;
    sourceBackupPath?: string;
    targetBackupPath?: string;
    message?: string;
}
export interface DesktopCloudPhotoState {
    relativePath: string;
    fileName: string;
    size?: number;
    sourceFileKey?: string;
    rating: number;
    pickStatus: DesktopPickStatus;
    colorLabel: DesktopColorLabel | null;
    customLabels: string[];
    rotationDegrees?: number;
    active?: boolean;
}
export interface DesktopCloudProjectManifest {
    schemaVersion: 1;
    app: "image-select-pro";
    projectId: string;
    projectName: string;
    sourceFolderName: string;
    kind?: DesktopSelectionMode;
    workspaceMode?: DesktopSelectionMode;
    selectionId?: string;
    workspaceId?: string;
    displayName?: string;
    exportedAt: string;
    exportedFrom?: string;
    activeRelativePaths: string[];
    assets: DesktopCloudPhotoState[];
}
export interface DesktopCloudProjectVersion {
    id: string;
    name: string;
    createdAt: string;
    size: number;
    kind?: DesktopSelectionMode;
    workspaceMode?: DesktopSelectionMode;
    selectionId?: string;
    workspaceId?: string;
    displayName?: string;
    webViewLink?: string;
    driveUrl?: string;
    projectName?: string;
    sourceFolderName?: string;
    totalAssets?: number;
    selectedAssets?: number;
}
export interface DesktopAlbumBackupInput {
    projectId: string;
    projectName: string;
    spreads: number;
    photos: number;
    /** Il file del progetto già serializzato (mai le foto). */
    content: string;
}
export interface DesktopAlbumBackupVersion {
    id: string;
    name: string;
    createdAt: string;
    size: number;
    projectName: string;
    spreads?: number;
    photos?: number;
    driveUrl?: string;
}
export interface DesktopGoogleDriveStatus {
    configured: boolean;
    connected: boolean;
    accountEmail: string | null;
    requiresReconnect?: boolean;
}
export interface DesktopArchivioDriveRegistrySyncResult {
    ok: boolean;
    syncedEvents: number;
    message: string;
    driveUrl?: string;
}
export interface DesktopGraphicsStatus {
    hardwareAccelerationEnabled: boolean;
    gpuCompositing: string;
    webgl: string;
    rasterization: string;
    videoDecode: string;
    deviceName: string | null;
}
export type DesktopLicenseStatus = "active" | "grace" | "expired" | "revoked" | "unlicensed" | "unavailable";
export type DesktopLicenseEnforcement = "observe" | "warn" | "enforce";
export interface DesktopLicenseState {
  trial?: boolean;
    schemaVersion: 1;
    status: DesktopLicenseStatus;
    enforcement: DesktopLicenseEnforcement;
    entitlement: "filex-all-access" | null;
    validUntil: number | null;
    offlineUntil: number | null;
    activation: {
        current: number;
        limit: number;
    };
    lastCheckedAt: number | null;
    message: string;
    canUseTools: boolean;
}
export type DesktopSupportMessageKind = "problem" | "suggestion" | "question";
export interface DesktopSupportMessageInput {
    kind: DesktopSupportMessageKind;
    toolId: string;
    email: string;
    name?: string;
    message: string;
    includeDiagnostics: boolean;
}
export interface DesktopSupportMessageResult {
    ticketId: string;
}
export interface DesktopSupportEnvironment {
    suiteVersion: string;
    system: string;
    licenseStatus: string;
}

export interface DesktopCheckoutConfiguration {
    monthly: string | null;
    annual: string | null;
}
export interface DesktopPersistedState {
    projectName: string;
    sourceFolderPath: string;
    activeAssetIds: string[];
    usesMockData?: boolean;
    selectionMode?: DesktopSelectionMode;
    sourceId?: string;
}
/** Correzione colore già pronta da scrivere su un JPG: matrice 3×3 di saturazione (9 numeri) e, per R, G, B, pendenza e intercetta (scala 0-1). */
export interface DesktopPhotoColorTransform {
    matrix: number[];
    slope: number[];
    intercept: number[];
}
export interface DesktopPhotoColorWriteResult {
    ok: boolean;
    message: string;
}
export interface DesktopSidecarXmpInfo {
    xml: string;
    lastModified: number;
}
export interface DesktopAutoLayoutHandoffFile {
    fileName: string;
    content: string;
}
export interface DesktopRecentFolder {
    name: string;
    path?: string;
    imageCount: number;
    openedAt: number;
    mode?: DesktopSelectionMode;
    sourceId?: string;
}
export interface DesktopSortCacheEntry {
    folderPath: string;
    sortBy: DesktopPhotoSortMode;
    signature: string;
    orderedIds: string[];
    updatedAt: number;
}
export interface DesktopFolderCatalogAssetState {
    assetId: string;
    fileName: string;
    relativePath: string;
    absolutePath?: string;
    sourceFileKey?: string;
    rating: number;
    pickStatus: DesktopPickStatus;
    colorLabel: DesktopColorLabel | null;
    customLabels: string[];
    rotationDegrees?: number;
    active?: boolean;
    classificationUpdatedAt?: number;
    selectionUpdatedAt?: number;
    updatedAt: number;
}
export interface DesktopFreeSelectionSnapshot {
    schemaVersion: 1;
    app: "image-select-pro";
    mode: "free";
    source: DesktopSourceIdentity;
    displayName: string;
    createdAt: number;
    updatedAt: number;
    activeAssetIds: string[];
    assetStates: DesktopFolderCatalogAssetState[];
}
export interface DesktopFolderCatalogState {
    folderPath: string;
    folderName: string;
    imageCount: number;
    activeAssetIds: string[];
    lastOpenedAt: number;
    updatedAt: number;
    assetStates?: DesktopFolderCatalogAssetState[];
}
export interface DesktopPerformanceSnapshot {
    folderOpenToFirstThumbnailMs: number | null;
    folderOpenToGridCompleteMs: number | null;
    previewOpenLatencyMs: number | null;
    previewNavigationLatencyMs: number | null;
    previewFitLatencyMs?: number | null;
    previewDetailLatencyMs?: number | null;
    previewWarmHitRate?: number | null;
    previewFallbackCount?: number;
    previewSourceBreakdown?: string;
    xmpSyncLatencyMs: number | null;
    bytesRead: number;
    rawBytesRead: number;
    standardBytesRead: number;
    thumbnailProfile?: DesktopThumbnailProfile;
    sortCacheEnabled?: boolean;
    reactCommitCount?: number;
    hotPatchApplied?: number;
    deferredPatchApplied?: number;
    scrollLiteActiveMs?: number;
    rawRenderCacheHit?: number;
    lastUpdatedAt: number | null;
}
export type DesktopSendToEditorStatus = "ok" | "invalid-editor" | "launch-failed" | "partial" | "timeout";
export interface DesktopSendToEditorResult {
    ok: boolean;
    status: DesktopSendToEditorStatus;
    requestedCount: number;
    launchedCount: number;
    error?: string;
}
export type DesktopNativeFileOpStatus = "ok" | "cancelled" | "error" | "partial" | "no-file";
export interface DesktopCopyFilesResult {
    status: DesktopNativeFileOpStatus;
    requestedCount: number;
    copiedCount: number;
    copiedPaths: string[];
    destinationDirectory: string | null;
}
export interface DesktopMoveFilesResult {
    status: DesktopNativeFileOpStatus;
    requestedCount: number;
    movedCount: number;
    movedPaths: string[];
    destinationDirectory: string | null;
}
export interface DesktopTrashFilesResult {
    status: DesktopNativeFileOpStatus;
    requestedCount: number;
    trashedCount: number;
    trashedPaths: string[];
}
export interface DesktopSaveFileAsResult {
    status: DesktopNativeFileOpStatus;
    sourcePath: string;
    destinationPath: string | null;
}
export type DesktopDragOutReason = "ok" | "missing-paths" | "too-many-files" | "invalid-paths" | "empty-selection";
export interface DesktopDragOutCheck {
    ok: boolean;
    requestedCount: number;
    validCount: number;
    allowedCount: number;
    reason: DesktopDragOutReason;
    message: string;
}
export interface DesktopLogEvent {
    channel: string;
    level: "info" | "warn" | "error";
    message: string;
    details?: string;
    timestamp?: number;
}
export type DesktopQuickPreviewStage = "fit" | "detail";
export type DesktopQuickPreviewSource = "memory-cache" | "disk-cache" | "embedded-preview" | "native-provider" | "source-file";
export interface DesktopQuickPreviewFrame {
    token: string;
    src: string;
    width: number;
    height: number;
    stage: DesktopQuickPreviewStage;
    source: DesktopQuickPreviewSource;
    cacheHit: boolean;
}
export interface DesktopQuickPreviewRequest {
    absolutePath: string;
    sourceFileKey?: string;
    maxDimension: number;
    stage: DesktopQuickPreviewStage;
    priority?: number;
}
export interface DesktopQuickPreviewWarmRequest extends DesktopQuickPreviewRequest {
}
export interface DesktopQuickPreviewWarmResult {
    requestedCount: number;
    warmedCount: number;
    cacheHitCount: number;
    failedCount: number;
}
export type ImageConverterPresetId = "web-quality" | "web-light" | "social" | "quick-preview" | "print-jpg" | "raw-camera-jpg" | "raw-archive-lossless";
export type ImageConverterOutputFormat = "jpg" | "webp" | "dng";
export type ImageConverterJobStatus = "idle" | "scanning" | "running" | "completed" | "cancelled" | "error";
export interface ImageConverterPreset {
    id: ImageConverterPresetId;
    name: string;
    description: string;
    maxLongEdge: number;
    format: ImageConverterOutputFormat;
    quality: number;
}
export interface ImageConverterInputEntry {
    sourceRoot: string;
    absolutePath: string;
    relativePath: string;
    size: number;
    sourceKind: "bitmap" | "raw";
}
export interface ImageConverterInputIssue {
    path: string;
    message: string;
}
export interface ImageConverterScanResult {
    roots: string[];
    totalImages: number;
    entries: ImageConverterInputEntry[];
    issues: ImageConverterInputIssue[];
    duplicateCount: number;
}
export interface ImageConverterJobConfig {
    inputPaths: string[];
    presetId: ImageConverterPresetId;
    overrides?: {
        maxLongEdge?: number | null;
        targetMaxBytesMb?: number | null;
        openOutputWhenDone?: boolean;
        format?: ImageConverterOutputFormat | null;
        quality?: number | null;
        keepMetadata?: boolean | null;
        outputDirectory?: string | null;
    };
}
export interface ImageConverterProgressLogEntry {
    level: "info" | "warn" | "error";
    message: string;
    path?: string;
    timestamp: number;
}
export interface ImageConverterProgressSnapshot {
    jobId: string | null;
    status: ImageConverterJobStatus;
    presetId: ImageConverterPresetId | null;
    total: number;
    completed: number;
    generated: number;
    skipped: number;
    errors: number;
    currentFile: string | null;
    outputRoots: string[];
    startedAt: number | null;
    finishedAt: number | null;
    error: string | null;
    logs: ImageConverterProgressLogEntry[];
}
export interface ImageConverterJobStartResult {
    ok: boolean;
    progress: ImageConverterProgressSnapshot;
    error?: string;
}
export type ImageFileFinderMatchMode = "exact" | "stem" | "contains";
export type ImageFileFinderOperation = "copy" | "move";
export type ImageFileFinderJobStatus = "idle" | "scanning" | "running" | "completed" | "cancelled" | "error";
export interface ImageFileFinderInputParseResult {
    names: string[];
    ignoredDuplicates: string[];
}
export interface ImageFileFinderFileMatch {
    requestedName: string;
    absolutePath: string;
    fileName: string;
    relativePath: string;
    size: number;
}
export interface ImageFileFinderMissingMatch {
    requestedName: string;
}
export interface ImageFileFinderAmbiguousMatch {
    requestedName: string;
    matches: ImageFileFinderFileMatch[];
}
export interface ImageFileFinderScanIssue {
    path: string;
    message: string;
}
export interface ImageFileFinderScanRequest {
    sourceFolder: string;
    rawInput: string;
    matchMode: ImageFileFinderMatchMode;
}
export interface ImageFileFinderScanResult {
    sourceFolder: string;
    requestedNames: string[];
    ignoredDuplicates: string[];
    matched: ImageFileFinderFileMatch[];
    missing: ImageFileFinderMissingMatch[];
    ambiguous: ImageFileFinderAmbiguousMatch[];
    issues: ImageFileFinderScanIssue[];
    scannedFiles: number;
}
export interface ImageFileFinderJobConfig extends ImageFileFinderScanRequest {
    destinationFolder: string;
    operation: ImageFileFinderOperation;
    /** Percorsi scelti esplicitamente nell'anteprima; se presenti non viene rieseguita la scelta automatica. */
    selectedFilePaths?: string[];
}
export interface ImageFileFinderProgressLogEntry {
    level: "info" | "warn" | "error";
    message: string;
    path?: string;
    timestamp: number;
}
export interface ImageFileFinderProgressSnapshot {
    jobId: string | null;
    status: ImageFileFinderJobStatus;
    operation: ImageFileFinderOperation | null;
    matchMode: ImageFileFinderMatchMode | null;
    sourceFolder: string | null;
    destinationFolder: string | null;
    total: number;
    completed: number;
    copied: number;
    moved: number;
    skipped: number;
    errors: number;
    currentFile: string | null;
    startedAt: number | null;
    finishedAt: number | null;
    error: string | null;
    logs: ImageFileFinderProgressLogEntry[];
}
export interface ImageFileFinderJobStartResult {
    ok: boolean;
    progress: ImageFileFinderProgressSnapshot;
    scan?: ImageFileFinderScanResult;
    error?: string;
}
export type NetworkDriveHealth = "unknown" | "healthy" | "missing-mapping" | "ghost-mapping" | "read-only" | "unreachable" | "misconfigured" | "error";
export type NetworkDriveCheckStatus = "ok" | "warning" | "error" | "timeout" | "skipped";
export interface NetworkDriveConfig {
    driveLetter: string;
    uncPath: string;
    autoCheckOnStartup: boolean;
}
export interface NetworkDriveLogEntry {
    timestamp: number;
    level: "info" | "warn" | "error";
    message: string;
}
export interface NetworkDriveDiagnosticItem {
    id: string;
    label: string;
    status: NetworkDriveCheckStatus;
    message: string;
    durationMs?: number;
}
export interface NetworkDriveSpaceInfo {
    availableBytes: number;
    totalBytes: number;
}
export interface NetworkDriveLocalShare {
    name: string;
    path: string;
    description: string;
    uncPath: string;
    writable: boolean | null;
}
export interface NetworkDriveMappedDrive {
    driveLetter: string;
    uncPath: string;
}
export interface NetworkDriveEnvironmentReport {
    computerName: string;
    localShares: NetworkDriveLocalShare[];
    mappedDrives: NetworkDriveMappedDrive[];
    roleHint: "server" | "client" | "mixed" | "unknown";
    setupHints: string[];
}
export interface NetworkDriveStatusReport {
    config: NetworkDriveConfig;
    checkedAt: number;
    health: NetworkDriveHealth;
    summary: string;
    humanReport: string;
    mappedUnc: string | null;
    mappingPresent: boolean;
    mappingReadable: boolean;
    mappingNavigable: boolean;
    mappingWritable: boolean;
    mappingTimedOut: boolean;
    uncReachable: boolean;
    space: NetworkDriveSpaceInfo | null;
    environment: NetworkDriveEnvironmentReport;
    diagnostics: NetworkDriveDiagnosticItem[];
    logs: NetworkDriveLogEntry[];
}
export interface NetworkDriveRepairResult {
    ok: boolean;
    message: string;
    status: NetworkDriveStatusReport;
    logs: NetworkDriveLogEntry[];
}
export interface ArchivioArchiveHierarchyConfig {
    yearLevel: number | null;
    categoryLevel: number | null;
    jobLevel: number;
}
export interface ArchivioSdCard {
    deviceId: string;
    volumeName: string;
    totalSize: number;
    freeSpace: number;
    path: string;
    volumeSerial?: string;
    filesystem?: string;
}
export interface ArchivioSdPreview {
    totalFiles: number;
    rawFiles: number;
    jpgFiles: number;
    videoFiles: number;
    otherFiles: number;
}
export interface ArchivioSafeToFormatResult {
    status: "SAFE" | "PARTIAL" | "UNSAFE" | "UNKNOWN";
    totalFiles: number;
    verifiedFiles: number;
    unknownFiles: number;
    reason?: string;
    sessions: string[];
}
export interface ArchivioImportSessionSummary {
  mediaStartMs?: number | null;
  mediaEndMs?: number | null;
    id: string;
    jobId: string | null;
    sourceRoot: string;
    destinationRoot: string;
    status: "CREATED" | "ANALYZING" | "READY" | "IMPORTING" | "VERIFYING" | "COMPLETED" | "PAUSED" | "FAILED" | "CANCELLED" | "INTERRUPTED";
    startedAt: number;
    updatedAt: number;
    completedAt: number | null;
    verifiedAt: number | null;
    plannedFiles: number;
    verifiedFiles: number;
    failedFiles: number;
    errorMessage: string | null;
}
export interface ArchivioStudioFlowStatus {
    health: { schemaVersion: number; integrity: string; databasePath: string; pendingOutbox: number; resumableSessions: number };
    archiveIndex: { archiveId: string | null; rootPath: string; state: "idle" | "scanning" | "ready" | "error"; entryCount: number; fileCount: number; lastFullScanAt: number | null; lastReconciledAt: number | null; lastError: string | null };
    sessions: ArchivioImportSessionSummary[];
    resumable: ArchivioImportSessionSummary[];
}
export interface ArchivioJob {
    id: string;
    nomeLavoro: string;
    dataLavoro: string;
    autore: string;
    annoArchivio?: string;
    categoriaArchivio?: string;
    contrattoLink?: string;
    percorsoCartella: string;
    percorsoSelezione?: string;
    nomeCartella: string;
    dataCreazione: string;
    numeroFile: number;
    folderExists?: boolean;
    hasLowQualityFiles?: boolean;
    discoveredFromArchive?: boolean;
}
export type ArchivioArchiveAnalysisStatus = "aligned" | "rename-ready" | "needs-review" | "conflict";
export interface ArchivioArchiveAnalysisItem {
    jobId: string;
    currentFolderName: string;
    currentFolderPath: string;
    proposedFolderName: string | null;
    proposedFolderPath: string | null;
    nomeLavoro: string;
    dataLavoro: string | null;
    annoArchivio?: string;
    categoriaArchivio?: string;
    status: ArchivioArchiveAnalysisStatus;
    reason: string;
}
export interface ArchivioArchiveAnalysisResult {
    archiveRoot: string;
    warnings: string[];
    scannedJobs: number;
    registeredJobs: number;
    alignedJobs: number;
    renameReadyJobs: number;
    needsReviewJobs: number;
    conflictJobs: number;
    items: ArchivioArchiveAnalysisItem[];
}
export interface ArchivioArchiveRenameRequest {
    jobId: string;
    nomeLavoro?: string;
    dataLavoro?: string;
}
export interface ArchivioArchiveRenameResult {
    ok: true;
    renamed: Array<{
        jobId: string;
        previousFolderPath: string;
        folderPath: string;
    }>;
}
export type ArchivioArchiveRenamePhase = "idle" | "preparing" | "renaming" | "counting" | "saving" | "completed" | "error";
export interface ArchivioArchiveRenameProgress {
    operationId: string | null;
    phase: ArchivioArchiveRenamePhase;
    active: boolean;
    total: number;
    completed: number;
    currentFolderName: string | null;
    message: string;
    startedAt: number | null;
    finishedAt: number | null;
    renamedCount: number;
    error: string | null;
}
export interface ArchivioSelectionCandidate {
    path: string;
    label: string;
    fileCount: number;
    depth: number;
}
export interface ArchivioSettings {
    archiveRoot: string;
    defaultDestinazione: string;
    defaultAutore: string;
    cartellePredefinite: string[];
    archiveHierarchy: ArchivioArchiveHierarchyConfig;
    categoryMappings: Array<{ id: string; categoryKey: string; displayName: string; relativePathPattern: string; jobFolderPattern: string; enabled: boolean }>;
}
export interface ArchivioPhotoApp {
  id: "bridge";
  label: string;
}

export interface ArchivioOpenInAppResult {
  ok: boolean;
  message: string;
}

export interface ArchivioPreflightRequest {
  sdPath: string;
  /** File della scheda da controllare (foto e video): si cerca se sono gia' in archivio. */
  filePaths?: string[];
  /** Cartella dove andranno le foto: serve per sapere quanto spazio libero c'e'. */
  destinationPath?: string;
}

export interface ArchivioArchivedFile {
  filePath: string;
  /** Lavoro in cui il file e' gia' salvato, se riconosciuto. */
  jobName: string | null;
  destinationPath: string;
}

export interface ArchivioPreflightResult {
  checkedFiles: number;
  archived: ArchivioArchivedFile[];
  /** Spazio libero (byte) sul disco della destinazione, se calcolabile. */
  freeBytes: number | null;
}

export interface ArchivioImportRequest {
  /** Elenco esplicito: nessun file esterno a questa selezione viene importato. */
  selectedFilePaths?: string[];
  /** Correlazione della richiesta corrente, disponibile anche durante la preparazione. */
  operationId?: string;
    sdPath: string;
    nomeLavoro: string;
    dataLavoro: string;
    autore: string;
    destinazione: string;
    sottoCartella: string;
    contrattoLink?: string;
    existingJobId?: string;
    rinominaFile: boolean;
    generaJpg: boolean;
    fileNameIncludes?: string;
    mtimeFrom?: string;
    mtimeTo?: string;
    categoryKey?: string;
    destinationOverride?: boolean;
    skipArchived?: boolean;
}
export interface ArchivioImportResult {
    ok: boolean;
    incomplete?: boolean;
    job: ArchivioJob;
    reusedExistingJob?: boolean;
    copiedFiles: number;
    skippedFiles: number;
    jpgGenerati: number;
    cartellaFotoFinale: string;
    cartellaVideoFinale: string;
    videoFiles: number;
    errors: string[];
    failedFiles?: string[];
    duplicateFiles?: string[];
}
export interface BackupGuardProjectNotification {
    schemaVersion: 1;
    eventId: string;
    projectId: string;
    projectName: string;
    absolutePath: string;
    importedAt: string;
    fileCount: number;
}
export interface ArchivioImportProgressSnapshot {
  /** Correlazione della richiesta corrente, disponibile anche durante la preparazione. */
  operationId?: string;
    active: boolean;
    phase: "idle" | "copying" | "compressing" | "done" | "error";
    scannedFiles: number;
    plannedFiles: number;
    copiedFiles: number;
    skippedFiles: number;
    manifestSkippedFiles: number;
    inFlight: number;
    copyConcurrency: number;
    initialCopyConcurrency: number;
    elapsedMs: number;
    estimatedRemainingSec: number | null;
    targetFolder: string;
    jpgEnabled: boolean;
    jpgPlanned: number;
    jpgDone: number;
    error: string | null;
    completedScheduled: number;
    knownTotal: number;
    progressPct: number;
    totalWorkItems: number;
    completedWorkItems: number;
    remainingWorkItems: number;
    overallProgressPct: number;
    currentPhaseLabel: string;
    currentFileName: string | null;
    currentSpeedFilesPerSec: number | null;
    currentSpeedBytesPerSec: number | null;
}
export interface ArchivioLowQualityProgressSnapshot {
    active: boolean;
    jobId: string;
    jobName: string;
    phase: "idle" | "scanning" | "compressing" | "done" | "error";
    totalJpg: number;
    processedJpg: number;
    generated: number;
    skippedExisting: number;
    errors: number;
    overwrite: boolean;
    elapsedMs: number;
    estimatedRemainingSec: number | null;
    outputDir: string;
    sourceRoot: string;
    error: string | null;
    progressPct: number;
}
export interface ArchivioFilterPreviewData {
  /** Paginazione cronologica completa, indipendente dal campione di miniature. */
  nextSampleOffset?: number | null;
  inventoryRevision?: string;
  inventoryComplete?: boolean;
  timeGroups?: Array<{
    startMs: number;
    endMs: number;
    fileCount: number;
    firstFile: ArchivioFilterPreviewData["sampleFiles"][number];
    lastFile: ArchivioFilterPreviewData["sampleFiles"][number];
  }>;
    ok: true;
    scannedFiles: number;
    matchedFiles: number;
    matchedRawFiles: number;
    matchedJpgFiles: number;
    matchedVideoFiles: number;
    matchedOtherFiles: number;
    minMtimeMs: number | null;
    maxMtimeMs: number | null;
    sampleFiles: Array<{
        filePath: string;
        fileName: string;
        mtimeMs: number;
        size: number;
        ext: string;
        isJpg: boolean;
        mediaType: "photo" | "video" | "other";
    }>;
}
export interface DesktopAgentRequest {
    id: string;
    tool: string;
    args: Record<string, unknown>;
}
export type DesktopAgentContent = {
    type: "text";
    text: string;
} | {
    type: "image";
    mimeType: "image/jpeg";
    data: string;
};
export interface DesktopAgentResponse {
    id: string;
    ok: boolean;
    content: DesktopAgentContent[];
}
export interface DesktopAgentStatus {
    enabled: boolean;
    listening: boolean;
    clientConnected: boolean;
    lastAction: string | null;
    endpointFile: string | null;
}
export interface DesktopAgentClientSetup {
    command: string;
    args: string[];
    env: Record<string, string>;
    claudeCodeCommand: string;
    jsonSnippet: string;
    claudeDesktopConfigPath: string | null;
}
export interface FileXDesktopApi {
    onAgentRequest?: (listener: (request: DesktopAgentRequest) => void) => () => void;
    respondAgentRequest?: (response: DesktopAgentResponse) => Promise<void>;
    getAgentStatus?: () => Promise<DesktopAgentStatus>;
    setAgentEnabled?: (enabled: boolean) => Promise<DesktopAgentStatus>;
    saveAgentBackup?: (projectJson: string, label: string) => Promise<string>;
    getAgentClientSetup?: () => Promise<DesktopAgentClientSetup>;
    configureClaudeDesktop?: () => Promise<{
        ok: boolean;
        message: string;
        backupPath?: string;
    }>;
  sendAlbumFlowHandoff: (request: DesktopAlbumFlowHandoffRequest) => Promise<DesktopPhotoToolHandoffSendResult>;
    getRuntimeInfo: () => Promise<DesktopRuntimeInfo>;
    getGraphicsStatus: () => Promise<DesktopGraphicsStatus>;
    getSuiteUpdateState: () => Promise<DesktopSuiteUpdateState>;
    checkSuiteUpdate: () => Promise<DesktopSuiteUpdateState>;
    installSuiteUpdate: () => Promise<DesktopSuiteUpdateState>;
    prepareSuiteUpdate: () => Promise<DesktopToolId[]>;
    onSuiteUpdateState: (listener: (state: DesktopSuiteUpdateState) => void) => () => void;
    listAvailableTools: (channel?: DesktopReleaseChannel) => Promise<DesktopToolInstallState[]>;
    checkToolUpdate: (toolId: DesktopToolId, currentVersion?: string | null, channel?: DesktopReleaseChannel) => Promise<DesktopToolUpdateCheckResult>;
    downloadToolUpdate: (toolId: DesktopToolId, channel?: DesktopReleaseChannel) => Promise<DesktopToolUpdateJob>;
    getToolUpdateJob: (jobId: string) => Promise<DesktopToolUpdateJob | null>;
    applyToolUpdate: (jobId: string) => Promise<DesktopToolUpdateJob>;
    forceCloseToolForUpdate: (toolId: DesktopToolId) => Promise<void>;
    openInstalledTool: (toolId: DesktopToolId, launchArgs?: string[]) => Promise<{
        ok: boolean;
        message: string;
    }>;
    sendPhotoSelectionToTool: (request: DesktopPhotoToolHandoffRequest) => Promise<DesktopPhotoToolHandoffSendResult>;
    consumePhotoSelectionHandoff: (projectPath: string) => Promise<DesktopPhotoToolHandoff | null>;
    getSuiteDockState: () => Promise<DesktopDockState>;
    openSuiteWindow?: () => Promise<void>;
    resizeSuiteLauncher?: (height: number, width?: number) => Promise<void>;
    getSuiteNotifications?: () => Promise<DesktopSuiteNotification[]>;
    saveSuiteDockState: (state: Partial<DesktopDockState>) => Promise<DesktopDockState>;
    setSuiteDockEnabled?: (enabled: boolean) => Promise<DesktopDockState>;
  startTrial: () => Promise<void>;
  finishTrial: () => Promise<DesktopLicenseState | null>;
  getLicenseState: (refresh?: boolean) => Promise<DesktopLicenseState>;
  onLicenseState?: (listener: (state: DesktopLicenseState) => void) => () => void;
    activateLicense: (licenseKey: string, deviceLabel?: string) => Promise<DesktopLicenseState>;
    deactivateLicense: () => Promise<DesktopLicenseState>;
    openLicenseCheckout: (billingPeriod: "monthly" | "annual") => Promise<void>;
    sendSupportMessage?: (input: DesktopSupportMessageInput) => Promise<DesktopSupportMessageResult>;
    getSupportEnvironment?: () => Promise<DesktopSupportEnvironment>;
    openFolder: (options?: DesktopFolderOpenOptions) => Promise<DesktopFolderOpenResult | null>;
    reopenFolder: (rootPath: string, options?: DesktopFolderOpenOptions) => Promise<DesktopFolderOpenResult | null>;
    consumePendingOpenFolderPath: () => Promise<string | null>;
    acknowledgeOpenFolderRequest: (folderPath?: string | null) => Promise<void>;
    markOpenFolderRequestReady: () => Promise<void>;
    onOpenFolderRequest: (listener: (folderPath: string) => void) => () => void;
    consumePendingOpenProjectPath: () => Promise<string | null>;
    acknowledgeOpenProjectRequest: (projectPath: string) => Promise<void>;
    markOpenProjectRequestReady: () => Promise<void>;
    onOpenProjectRequest: (listener: (projectPath: string) => void) => () => void;
    onPrepareClose: (listener: () => void) => () => void;
    completeClosePreparation: () => Promise<void>;
    canStartDragOut: (absolutePaths: string[]) => Promise<DesktopDragOutCheck>;
    startDragOut: (absolutePaths: string[]) => void;
    readFile: (absolutePath: string) => Promise<DesktopFilePayload | null>;
    createIdPhotoWorkingCopy: (request: DesktopIdPhotoWorkingCopyRequest) => Promise<DesktopIdPhotoWorkingCopyResult>;
    cleanupIdPhotoWorkingFiles: (jobId: string) => Promise<DesktopIdPhotoWorkingCleanupResult>;
    processIdPhotoBackground: (request: DesktopIdPhotoBackgroundRequest) => Promise<DesktopIdPhotoBackgroundResult>;
    listIdPhotoPrinters: () => Promise<DesktopIdPhotoPrinter[]>;
    printIdPhotoPages: (request: DesktopIdPhotoPrintRequest) => Promise<DesktopIdPhotoPrintResult>;
    statFiles: (absolutePaths: string[]) => Promise<DesktopFileStat[]>;
    fingerprintFiles: (absolutePaths: string[]) => Promise<DesktopFileFingerprint[]>;
    getThumbnail: (absolutePath: string, maxDimension: number, quality: number, sourceFileKey?: string, options?: DesktopThumbnailRequestOptions) => Promise<DesktopRenderedImage | null>;
    getThumbnailFrame: (absolutePath: string, maxDimension: number, quality: number, sourceFileKey?: string, options?: DesktopThumbnailRequestOptions) => Promise<DesktopThumbnailFrame | null>;
    getThumbnails: (requests: DesktopThumbnailBatchRequest[]) => Promise<DesktopThumbnailBatchResult[]>;
    getCachedThumbnails: (entries: DesktopThumbnailCacheLookupEntry[], maxDimension: number, quality: number) => Promise<DesktopCachedThumbnail[]>;
    getCachedThumbnailFrames: (entries: DesktopThumbnailCacheLookupEntry[], maxDimension: number, quality: number) => Promise<DesktopCachedThumbnailFrame[]>;
    getThumbnailCacheInfo: () => Promise<DesktopThumbnailCacheInfo>;
    readCaptureTimes: (absolutePaths: string[]) => Promise<DesktopCaptureTimeReading[]>;
    revealInFolder: (absolutePath: string) => Promise<boolean>;
    chooseThumbnailCacheDirectory: () => Promise<DesktopThumbnailCacheInfo | null>;
    setThumbnailCacheDirectory: (directoryPath: string) => Promise<DesktopThumbnailCacheInfo>;
    resetThumbnailCacheDirectory: () => Promise<DesktopThumbnailCacheInfo>;
    clearThumbnailCache: () => Promise<boolean>;
    getRamBudgetInfo: () => Promise<DesktopThumbnailCacheInfo>;
    setRamBudgetPreset: (preset: DesktopRamBudgetPreset) => Promise<DesktopThumbnailCacheInfo>;
    setDiskCacheBudgetPreset: (preset: DesktopDiskCacheBudgetPreset) => Promise<DesktopThumbnailCacheInfo>;
    relaunch: () => Promise<void>;
    getCacheLocationRecommendation: () => Promise<DesktopCacheLocationRecommendation>;
    migrateThumbnailCacheDirectory: (directoryPath: string) => Promise<DesktopCacheMigrationResult>;
    dismissCacheLocationRecommendation: () => Promise<void>;
    openIdPhotoOutputFolder: (folderPath: string) => Promise<{
        ok: boolean;
    }>;
    createIdPhotoOrderFolder: (parentPath: string, folderName: string) => Promise<string>;
    removeEmptyIdPhotoOrderFolder: (folderPath: string) => Promise<boolean>;
    getImageDimensions: (absolutePath: string) => Promise<DesktopImageDimensions | null>;
    getPreview: (absolutePath: string, options?: DesktopPreviewOptions) => Promise<DesktopRenderedImage | null>;
    startPsdJpegConversion: (request: DesktopPsdJpegConversionRequest) => Promise<DesktopPsdJpegConversionProgress>;
    getPsdJpegConversionProgress: () => Promise<DesktopPsdJpegConversionProgress>;
    cancelPsdJpegConversion: () => Promise<void>;
    warmPreview: (absolutePath: string, options?: DesktopPreviewOptions) => Promise<boolean>;
    getQuickPreviewFrame: (request: DesktopQuickPreviewRequest) => Promise<DesktopQuickPreviewFrame | null>;
    warmQuickPreviewFrames: (requests: DesktopQuickPreviewWarmRequest[]) => Promise<DesktopQuickPreviewWarmResult>;
    releaseQuickPreviewFrames: (tokens: string[]) => Promise<void>;
    chooseEditorExecutable: (currentPath?: string) => Promise<string | null>;
    getInstalledEditorCandidates: () => Promise<DesktopEditorCandidate[]>;
    sendToEditor: (editorPath: string, absolutePaths: string[]) => Promise<DesktopSendToEditorResult>;
    openWithEditor: (editorPath: string, absolutePaths: string[]) => Promise<DesktopSendToEditorResult>;
    chooseImageFile: (currentPath?: string) => Promise<string | null>;
    copyFilesToFolder: (absolutePaths: string[]) => Promise<DesktopCopyFilesResult>;
    moveFilesToFolder: (absolutePaths: string[]) => Promise<DesktopMoveFilesResult>;
    trashFiles: (absolutePaths: string[]) => Promise<DesktopTrashFilesResult>;
    renamePhotoFiles: (rootPath: string, items: DesktopPhotoFileRenameItem[]) => Promise<DesktopPhotoFileRenameResult[]>;
    saveFileAs: (absolutePath: string) => Promise<DesktopSaveFileAsResult>;
    getDesktopPreferences: () => Promise<DesktopPhotoSelectorPreferences>;
    saveDesktopPreferences: (preferences: DesktopPhotoSelectorPreferences) => Promise<DesktopPhotoSelectorPreferences>;
    readPhotoSelectorProjectFile: (rootPath: string) => Promise<DesktopPhotoSelectorProjectFile | null>;
    writePhotoSelectorProjectFile: (rootPath: string, project: DesktopPhotoSelectorProjectFile) => Promise<boolean>;
    relocatePhotoSelectorProjectFile: (sourceRootPath: string, targetRootPath: string, project: DesktopPhotoSelectorProjectFile) => Promise<DesktopPhotoSelectorProjectRelocationResult>;
    resolvePhotoSelectorProject: (folderPath: string) => Promise<DesktopPhotoSelectorProjectLocation | null>;
    listPhotoSelectorLegacyProjects: (rootPath: string) => Promise<DesktopPhotoSelectorProjectLocation[]>;
    findNestedPhotoSelectorProjects: (rootPath: string, options?: DesktopNestedProjectScanOptions) => Promise<DesktopPhotoSelectorProjectLocation[]>;
    getGoogleDriveStatus: () => Promise<DesktopGoogleDriveStatus>;
    connectGoogleDrive: () => Promise<DesktopGoogleDriveStatus>;
    disconnectGoogleDrive: () => Promise<DesktopGoogleDriveStatus>;
    exportPhotoSelectorProjectToDrive: (manifest: DesktopCloudProjectManifest) => Promise<DesktopCloudProjectVersion>;
    listPhotoSelectorDriveVersions: (projectName?: string) => Promise<DesktopCloudProjectVersion[]>;
    downloadPhotoSelectorDriveVersion: (versionId: string) => Promise<DesktopCloudProjectManifest>;
    exportAlbumFlowProjectToDrive: (input: DesktopAlbumBackupInput) => Promise<DesktopAlbumBackupVersion>;
    listAlbumFlowDriveVersions: (projectName?: string) => Promise<DesktopAlbumBackupVersion[]>;
    downloadAlbumFlowDriveVersion: (versionId: string) => Promise<string>;
    getDesktopSessionState: () => Promise<DesktopPersistedState | null>;
    saveDesktopSessionState: (state: DesktopPersistedState) => Promise<void>;
    getPartyFrameSessionToken: () => Promise<string | null>;
    getFreeSelectionSnapshot: (sourceId: string) => Promise<DesktopFreeSelectionSnapshot | null>;
    saveFreeSelectionSnapshot: (snapshot: DesktopFreeSelectionSnapshot) => Promise<DesktopFreeSelectionSnapshot>;
    chooseOutputFolder: () => Promise<string | null>;
    ensureOutputSubfolder: (parentPath: string, name: string) => Promise<string>;
    saveNewFileAs: (suggestedName: string, bytes: Uint8Array) => Promise<string | null>;
    writeFile: (absolutePath: string, bytes: Uint8Array) => Promise<boolean>;
    writeFilesAtomically: (directoryPath: string, files: DesktopAtomicWriteFile[]) => Promise<string[]>;
    listOutputFolderFileNames: (directoryPath: string) => Promise<string[]>;
    writeFilesReplacing: (directoryPath: string, files: DesktopAtomicWriteFile[]) => Promise<string[]>;
    beginAtomicWriteTransaction: (directoryPath: string) => Promise<string>;
    stageAtomicWriteTransactionFile: (transactionId: string, file: DesktopAtomicWriteFile) => Promise<void>;
    commitAtomicWriteTransaction: (transactionId: string) => Promise<string[]>;
    finalizeAtomicWriteTransaction: (transactionId: string, recovery?: DesktopAtomicWriteFinalizeRecovery) => Promise<boolean>;
    rollbackAtomicWriteTransaction: (transactionId: string) => Promise<boolean>;
    getRecentFolders: () => Promise<DesktopRecentFolder[]>;
    saveRecentFolder: (folder: DesktopRecentFolder) => Promise<DesktopRecentFolder[]>;
    removeRecentFolder: (folderPathOrName: string) => Promise<DesktopRecentFolder[]>;
    getSortCache: (folderPath?: string) => Promise<DesktopSortCacheEntry[]>;
    saveSortCache: (entry: DesktopSortCacheEntry) => Promise<void>;
    getFolderCatalogState: (folderPath: string) => Promise<DesktopFolderCatalogState | null>;
    saveFolderCatalogState: (state: DesktopFolderCatalogState) => Promise<void>;
    saveFolderAssetStates: (folderPath: string, assetStates: DesktopFolderCatalogAssetState[]) => Promise<void>;
    saveFolderAssetStatesDelta: (folderPath: string, assetStates: DesktopFolderCatalogAssetState[]) => Promise<void>;
    getDesktopPerformanceSnapshot: () => Promise<DesktopPerformanceSnapshot | null>;
    recordDesktopPerformanceSnapshot: (snapshot: DesktopPerformanceSnapshot) => Promise<void>;
    logDesktopEvent: (event: DesktopLogEvent) => Promise<void>;
    readSidecarXmp: (absolutePath: string) => Promise<string | null>;
    readSidecarXmpInfo: (absolutePath: string) => Promise<DesktopSidecarXmpInfo | null>;
    writeSidecarXmp: (absolutePath: string, xml: string) => Promise<boolean>;
    /** Scrive la correzione colore sul file JPG (con copia di sicurezza dell'originale al primo salvataggio). */
    applyPhotoColorToFile: (absolutePath: string, transform: DesktopPhotoColorTransform) => Promise<DesktopPhotoColorWriteResult>;
    /** Rimette il file com'era prima della prima correzione scritta da Album Flow. */
    restorePhotoOriginal: (absolutePath: string) => Promise<DesktopPhotoColorWriteResult>;
    /** Esiste una copia di sicurezza dell'originale di questo file? */
    hasPhotoOriginalBackup: (absolutePath: string) => Promise<boolean>;
    browseArchivioFolder: () => Promise<string | null>;
    getArchivioSettings: () => Promise<ArchivioSettings>;
    saveArchivioSettings: (settings: Partial<ArchivioSettings>) => Promise<ArchivioSettings>;
    getArchivioImportProgress: () => Promise<ArchivioImportProgressSnapshot>;
    cancelArchivioImport: () => Promise<{
        ok: boolean;
        active: boolean;
    }>;
    getArchivioLowQualityProgress: () => Promise<ArchivioLowQualityProgressSnapshot>;
    getArchivioSdCards: () => Promise<ArchivioSdCard[]>;
    ejectArchivioSdCard: (sdPath: string) => Promise<{
        ok: boolean;
        message: string;
    }>;
    showArchivioFlowWindow: () => Promise<{
        ok: true;
    }>;
    getArchivioSdPreview: (sdPath: string) => Promise<ArchivioSdPreview>;
    checkArchivioSafeToFormat: (sdPath: string) => Promise<ArchivioSafeToFormatResult>;
    getArchivioPreflight: (input: ArchivioPreflightRequest) => Promise<ArchivioPreflightResult>;
    listArchivioPhotoApps: () => Promise<ArchivioPhotoApp[]>;
    openArchivioFolderInApp: (appId: string, folderPath: string) => Promise<ArchivioOpenInAppResult>;
    getArchivioStudioFlowStatus: () => Promise<ArchivioStudioFlowStatus>;
    reconcileArchivioIndex: () => Promise<ArchivioStudioFlowStatus["archiveIndex"]>;
    resumeArchivioImport: (sessionId: string) => Promise<ArchivioImportResult>;
    syncArchivioDriveRegistry: () => Promise<DesktopArchivioDriveRegistrySyncResult>;
    getArchivioFilterPreview: (input: {
        sdPath: string;
        fileNameIncludes?: string;
        mtimeFrom?: string;
        mtimeTo?: string;
        maxSamples?: number;
    sampleOffset?: number;
    inventorySession?: string;
    groupGapHours?: number;
    }) => Promise<ArchivioFilterPreviewData>;
    getArchivioPreviewImage: (sdPath: string, filePath: string) => Promise<DesktopRenderedImage | null>;
    getArchivioStartAtLogin: () => Promise<boolean>;
    setArchivioStartAtLogin: (enabled: boolean) => Promise<boolean>;
    startArchivioImport: (input: ArchivioImportRequest) => Promise<ArchivioImportResult>;
    notifyBackupGuardProject: (notification: BackupGuardProjectNotification) => Promise<{
        ok: boolean;
    }>;
    listArchivioJobs: () => Promise<ArchivioJob[]>;
    analyzeArchivioArchive: () => Promise<ArchivioArchiveAnalysisResult>;
    renameArchivioArchiveJobs: (requests: ArchivioArchiveRenameRequest[]) => Promise<ArchivioArchiveRenameResult>;
    getArchivioArchiveRenameProgress: () => Promise<ArchivioArchiveRenameProgress>;
    deleteArchivioJob: (jobId: string) => Promise<{
        ok: boolean;
    }>;
    updateArchivioJobContractLink: (jobId: string, contrattoLink: string) => Promise<ArchivioJob>;
    listArchivioJobSubfolders: (jobId: string, author?: string) => Promise<{
        subfolders: string[];
    }>;
    listArchivioJobSelectionCandidates: (jobId: string) => Promise<{
        candidates: ArchivioSelectionCandidate[];
        preferredPath: string | null;
    }>;
    generateArchivioLowQuality: (jobId: string, overwrite: boolean, sourceSubfolder?: string) => Promise<{
        ok: boolean;
        jobId: string;
        totalJpg: number;
        generated: number;
        skippedExisting: number;
        errors: number;
        overwrite: boolean;
        sourceSubfolder: string | null;
        preserveStructure: boolean;
        outputDir: string;
        durationMs: number;
    }>;
    openArchivioFolder: (folderPath: string) => Promise<{
        ok: boolean;
    }>;
    getImageConverterPresets: () => Promise<ImageConverterPreset[]>;
    chooseImageConverterFolders: () => Promise<string[]>;
    scanImageConverterInputs: (paths: string[]) => Promise<ImageConverterScanResult>;
    startImageConverterJob: (config: ImageConverterJobConfig) => Promise<ImageConverterJobStartResult>;
    getImageConverterProgress: () => Promise<ImageConverterProgressSnapshot>;
    cancelImageConverterJob: () => Promise<{
        ok: boolean;
        active: boolean;
    }>;
    openImageConverterFolder: (folderPath: string) => Promise<{
        ok: boolean;
    }>;
    chooseImageFileFinderSourceFolder: () => Promise<string | null>;
    chooseImageFileFinderDestinationFolder: () => Promise<string | null>;
    validateImageFileFinderFolder: (folderPath: string) => Promise<{
        ok: boolean;
        path?: string;
        error?: string;
    }>;
    scanImageFileFinderMatches: (request: ImageFileFinderScanRequest) => Promise<ImageFileFinderScanResult>;
    startImageFileFinderJob: (config: ImageFileFinderJobConfig) => Promise<ImageFileFinderJobStartResult>;
    getImageFileFinderProgress: () => Promise<ImageFileFinderProgressSnapshot>;
    cancelImageFileFinderJob: () => Promise<{
        ok: boolean;
        active: boolean;
    }>;
    openImageFileFinderFolder: (folderPath: string) => Promise<{
        ok: boolean;
    }>;
    getPathForFile: (file: File) => string;
}
