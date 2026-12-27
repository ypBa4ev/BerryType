export const MAIN_ACTIVITY_SCREEN = `package dev.berrytype.ime

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.OpenableColumns
import android.provider.Settings
import android.view.inputmethod.InputMethodManager
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.KeyboardArrowDown
import androidx.compose.material.icons.rounded.KeyboardArrowUp
import androidx.compose.material.icons.rounded.Link
import androidx.compose.material.icons.rounded.UploadFile
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.FileProvider
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.NetworkType
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.TimeUnit
import kotlin.math.roundToInt

private fun normalizeGithubRepoShared(raw: String): String {
    val cleaned = raw.trim()
        .replace(Regex("^https?://(www\\\\.)?github\\\\.com/", RegexOption.IGNORE_CASE), "")
        .removeSuffix(".git")
        .trim('/')
    val parts = cleaned.split('/').filter { it.isNotBlank() }
    if (parts.size < 2) return ""
    val owner = parts[0]
    val repo = parts[1]
    if (owner == "." || owner == ".." || repo == "." || repo == "..") return ""
    val safe = Regex("^[A-Za-z0-9_.-]+$")
    if (!safe.matches(owner) || !safe.matches(repo)) return ""
    return "$owner/$repo"
}

private fun isSafeGithubUrlShared(raw: String): Boolean {
    val parsed = runCatching { URL(raw.trim()) }.getOrNull() ?: return false
    if (!parsed.protocol.equals("https", ignoreCase = true)) return false
    val host = parsed.host.lowercase()
    return host == "github.com" ||
        host == "api.github.com" ||
        host == "objects.githubusercontent.com" ||
        host == "github-releases.githubusercontent.com" ||
        host == "release-assets.githubusercontent.com"
}

private fun isUnmeteredNetwork(context: Context): Boolean {
    return try {
        val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
        val network = cm.activeNetwork ?: return false
        val caps = cm.getNetworkCapabilities(network) ?: return false
        caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_NOT_METERED) ||
            caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) ||
            caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET)
    } catch (_: Exception) {
        false
    }
}

private data class GithubReleaseCheckResult(
    val ok: Boolean,
    val tag: String?,
    val apkUrl: String?,
    val notes: List<String>,
    val message: String
)

private fun fetchLatestGithubReleaseSync(repo: String): GithubReleaseCheckResult {
    var conn: HttpURLConnection? = null
    return try {
        conn = (URL("https://api.github.com/repos/$repo/releases/latest").openConnection() as HttpURLConnection).apply {
            requestMethod = "GET"
            instanceFollowRedirects = false
            setRequestProperty("Accept", "application/vnd.github+json")
            setRequestProperty("User-Agent", "BerryType-Android")
            connectTimeout = 8000
            readTimeout = 8000
        }
        val code = conn.responseCode
        if (code == 404) {
            return GithubReleaseCheckResult(
                ok = true,
                tag = null,
                apkUrl = null,
                notes = emptyList(),
                message = "Релизов пока нет — откройте GitHub Actions для скачивания APK"
            )
        }
        if (code !in 200..299) {
            return GithubReleaseCheckResult(
                ok = false,
                tag = null,
                apkUrl = null,
                notes = emptyList(),
                message = "GitHub API вернул HTTP $code"
            )
        }
        val body = conn.inputStream.bufferedReader().use { it.readText() }
        val json = JSONObject(body)
        val tag = json.optString("tag_name", "").trim().ifBlank { null }
        val notes = BerryEngine.parseReleaseNotes(json.optString("body", ""), 8)
        val assets = json.optJSONArray("assets")
        var apkUrl: String? = null
        if (assets != null) {
            for (i in 0 until assets.length()) {
                val a = assets.getJSONObject(i)
                val name = a.optString("name", "")
                if (name.endsWith(".apk", ignoreCase = true)) {
                    val candidate = a.optString("browser_download_url", "")
                    if (isSafeGithubUrlShared(candidate)) {
                        apkUrl = candidate
                        break
                    }
                }
            }
        }
        val isNewer = BerryEngine.isNewerVersion(tag, BuildConfig.VERSION_NAME)
        val msg = when {
            tag == null -> "У вас актуальная версия v\${BuildConfig.VERSION_NAME}"
            isNewer && apkUrl != null -> "Доступно обновление $tag — можно обновить поверх текущей версии"
            isNewer -> "Доступно обновление $tag, но безопасный APK-файл не найден. Откройте Actions или Releases."
            else -> "У вас актуальная версия v\${BuildConfig.VERSION_NAME} (последний релиз: $tag)"
        }
        GithubReleaseCheckResult(
            ok = true,
            tag = tag,
            apkUrl = apkUrl,
            notes = notes,
            message = msg
        )
    } catch (e: Exception) {
        GithubReleaseCheckResult(
            ok = false,
            tag = null,
            apkUrl = null,
            notes = emptyList(),
            message = "Ошибка проверки: \${e.localizedMessage ?: "нет сети"}"
        )
    } finally {
        conn?.disconnect()
    }
}

class BerryUpdateWorker(
    appContext: Context,
    params: WorkerParameters
) : CoroutineWorker(appContext, params) {
    override suspend fun doWork(): Result = withContext(Dispatchers.IO) {
        val settings = BerryPrefs.loadSettings(applicationContext)
        val interval = BerryEngine.normalizeAutoUpdateIntervalHours(settings.autoUpdateIntervalHours)
        if (interval <= 0) return@withContext Result.success()
        if (settings.autoUpdateWifiOnly && !isUnmeteredNetwork(applicationContext)) {
            return@withContext Result.retry()
        }
        val cached = BerryPrefs.loadCachedUpdateState(applicationContext)
        val now = System.currentTimeMillis()
        if (!BerryEngine.shouldAutoCheckUpdate(interval, cached.lastCheckedAtMs, now)) {
            return@withContext Result.success()
        }
        val repo = normalizeGithubRepoShared(settings.githubRepo)
        if (repo.isEmpty()) return@withContext Result.success()
        val outcome = fetchLatestGithubReleaseSync(repo)
        if (!outcome.ok) return@withContext Result.retry()
        val isNewer = BerryEngine.isNewerVersion(outcome.tag, BuildConfig.VERSION_NAME)
        BerryPrefs.saveCachedUpdateState(
            context = applicationContext,
            lastCheckedAtMs = now,
            latestTag = if (isNewer) outcome.tag else null,
            latestApkUrl = if (isNewer) outcome.apkUrl else null,
            latestReleaseNotes = if (isNewer) outcome.notes else emptyList()
        )
        Result.success()
    }
}

object BerryUpdateScheduler {
    private const val WORK_NAME = "berrytype_auto_update"

    fun sync(context: Context, settings: BerrySettings) {
        runCatching {
            val wm = WorkManager.getInstance(context.applicationContext)
            val interval = BerryEngine.normalizeAutoUpdateIntervalHours(settings.autoUpdateIntervalHours)
            if (interval <= 0) {
                wm.cancelUniqueWork(WORK_NAME)
                return
            }
            val constraints = Constraints.Builder()
                .setRequiredNetworkType(
                    if (settings.autoUpdateWifiOnly) NetworkType.UNMETERED else NetworkType.CONNECTED
                )
                .build()
            val req = PeriodicWorkRequestBuilder<BerryUpdateWorker>(interval.toLong(), TimeUnit.HOURS)
                .setConstraints(constraints)
                .build()
            wm.enqueueUniquePeriodicWork(WORK_NAME, ExistingPeriodicWorkPolicy.UPDATE, req)
        }
    }
}

class MainActivity : ComponentActivity() {
    private var pendingAudioPermRequest by mutableStateOf(false)
    private var imeEnabled by mutableStateOf(false)
    private var imeSelected by mutableStateOf(false)

    private fun refreshImeActivationState() {
        imeEnabled = try {
            val imm = getSystemService(INPUT_METHOD_SERVICE) as InputMethodManager
            imm.enabledInputMethodList.any { it.packageName == packageName }
        } catch (_: Exception) {
            false
        }
        imeSelected = try {
            val defaultIme = Settings.Secure.getString(contentResolver, Settings.Secure.DEFAULT_INPUT_METHOD) ?: ""
            defaultIme.startsWith(packageName + "/") || defaultIme == packageName
        } catch (_: Exception) {
            false
        }
    }

    override fun onResume() {
        super.onResume()
        refreshImeActivationState()
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) {
            refreshImeActivationState()
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        if (intent.getBooleanExtra("request_audio_perm", false)) {
            pendingAudioPermRequest = true
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge()
        super.onCreate(savedInstanceState)
        refreshImeActivationState()
        BerryUpdateScheduler.sync(this, BerryPrefs.loadSettings(this))
        if (intent?.getBooleanExtra("request_audio_perm", false) == true) {
            pendingAudioPermRequest = true
        }
        setContent {
            val context = LocalContext.current
            val hostView = LocalView.current
            val scope = rememberCoroutineScope()
            val tactile = remember { BerryTactileFeedback(context) }
            DisposableEffect(Unit) {
                onDispose { tactile.release() }
            }

            var prefReloadTick by remember { mutableIntStateOf(0) }
            val prefListener = remember {
                SharedPreferences.OnSharedPreferenceChangeListener { _, _ ->
                    prefReloadTick++
                }
            }
            DisposableEffect(context) {
                BerryPrefs.registerListener(context, prefListener)
                onDispose { BerryPrefs.unregisterListener(context, prefListener) }
            }

            var settings by remember { mutableStateOf(BerryPrefs.loadSettings(context)) }
            var learnedWords by remember { mutableStateOf(BerryPrefs.loadLearnedWords(context)) }
            var blockedWords by remember { mutableStateOf(BerryPrefs.loadBlockedWords(context)) }
            var externalDicts by remember { mutableStateOf(BerryPrefs.loadExternalDictionaries(context)) }
            var appLayoutProfiles by remember { mutableStateOf(BerryPrefs.loadAppLayoutProfiles(context)) }
            var contactsGranted by remember { mutableStateOf(BerryPrefs.hasContactsPermission(context)) }
            var cachedContactNames by remember { mutableStateOf(BerryPrefs.loadCachedContactNames(context)) }
            var contactsSyncing by remember { mutableStateOf(false) }
            var contactsStatusMsg by remember { mutableStateOf<String?>(null) }
            var contactsDeniedOnce by remember { mutableStateOf(false) }
            var audioGranted by remember { mutableStateOf(BerryPrefs.hasAudioPermission(context)) }
            var audioDeniedOnce by remember { mutableStateOf(false) }
            var audioStatusMsg by remember { mutableStateOf<String?>(null) }

            var dictStats by remember { mutableStateOf(BerryEngine.dictionaryStats()) }

            LaunchedEffect(context) {
                val loadedAssets = withContext(Dispatchers.IO) {
                    BerryEngine.loadAssetDictionaries(context)
                }
                if (loadedAssets) {
                    dictStats = BerryEngine.dictionaryStats()
                }
            }

            var textShortcuts by remember { mutableStateOf(BerryPrefs.loadTextShortcuts(context)) }
            var newShortcutTrigger by remember { mutableStateOf("") }
            var newShortcutReplacement by remember { mutableStateOf("") }
            var shortcutError by remember { mutableStateOf<String?>(null) }
            var backupModeMerge by remember { mutableStateOf(true) }
            var backupStatusMsg by remember { mutableStateOf<String?>(null) }
            var backupStatusIsError by remember { mutableStateOf(false) }
            var backupSummaryCounts by remember { mutableStateOf(BerryPrefs.countBackupSummary(context)) }
            var pendingBackupRawJson by remember { mutableStateOf<String?>(null) }
            var pendingBackupFileName by remember { mutableStateOf("backup.json") }
            var pendingBackupPreview by remember { mutableStateOf<BackupDiffPreview?>(null) }

            LaunchedEffect(prefReloadTick) {
                learnedWords = BerryPrefs.loadLearnedWords(context)
                blockedWords = BerryPrefs.loadBlockedWords(context)
                externalDicts = BerryPrefs.loadExternalDictionaries(context)
                appLayoutProfiles = BerryPrefs.loadAppLayoutProfiles(context)
                textShortcuts = BerryPrefs.loadTextShortcuts(context)
                backupSummaryCounts = BerryPrefs.countBackupSummary(context)
                contactsGranted = BerryPrefs.hasContactsPermission(context)
                cachedContactNames = BerryPrefs.loadCachedContactNames(context)
                audioGranted = BerryPrefs.hasAudioPermission(context)
            }

            var testInput by remember { mutableStateOf("") }
            var testFieldKind by remember { mutableStateOf("text") } // "text" | "password" | "otp"
            var selectedTab by remember { mutableIntStateOf(0) }
            var dictSubTab by remember { mutableIntStateOf(0) } // 0 = personal, 1 = external, 2 = blocked
            var personalQuery by remember { mutableStateOf("") }
            var blockedQuery by remember { mutableStateOf("") }
            var newPersonalWord by remember { mutableStateOf("") }
            var extCreateMode by remember { mutableStateOf("none") } // "none" | "custom" | "url"
            var extCustomName by remember { mutableStateOf("") }
            var extCustomLang by remember { mutableStateOf("all") }
            var extCustomText by remember { mutableStateOf("") }
            var extUrlName by remember { mutableStateOf("") }
            var extUrlLang by remember { mutableStateOf("all") }
            var extUrlInput by remember { mutableStateOf("") }
            var extUrlLoading by remember { mutableStateOf(false) }
            var dictStatusMsg by remember { mutableStateOf<String?>(null) }
            var expandedDictId by remember { mutableStateOf<String?>(null) }
            var expandedWordFilter by remember { mutableStateOf("") }
            var expandedNewWord by remember { mutableStateOf("") }

            var showApiKey by remember { mutableStateOf(false) }
            var aiTesting by remember { mutableStateOf(false) }
            var aiTestStatus by remember { mutableStateOf<String?>(null) }
            var updateChecking by remember { mutableStateOf(false) }
            var updateInstalling by remember { mutableStateOf(false) }
            val initialCachedUpdate = remember { BerryPrefs.loadCachedUpdateState(context) }
            var lastUpdateCheckedAtMs by remember { mutableLongStateOf(initialCachedUpdate.lastCheckedAtMs) }
            var latestTag by remember {
                mutableStateOf(
                    initialCachedUpdate.latestTag?.takeIf { BerryEngine.isNewerVersion(it, BuildConfig.VERSION_NAME) }
                )
            }
            var latestApkUrl by remember {
                mutableStateOf(
                    if (BerryEngine.isNewerVersion(initialCachedUpdate.latestTag, BuildConfig.VERSION_NAME)) {
                        initialCachedUpdate.latestApkUrl
                    } else null
                )
            }
            var latestReleaseNotes by remember {
                mutableStateOf(
                    if (BerryEngine.isNewerVersion(initialCachedUpdate.latestTag, BuildConfig.VERSION_NAME)) {
                        initialCachedUpdate.latestReleaseNotes
                    } else emptyList()
                )
            }
            var updateStatus by remember {
                mutableStateOf<String?>(
                    latestTag?.let { "Доступно обновление $it — можно обновить поверх текущей версии" }
                )
            }

            LaunchedEffect(prefReloadTick) {
                val cached = BerryPrefs.loadCachedUpdateState(context)
                lastUpdateCheckedAtMs = cached.lastCheckedAtMs
                val newer = BerryEngine.isNewerVersion(cached.latestTag, BuildConfig.VERSION_NAME)
                if (newer) {
                    latestTag = cached.latestTag
                    latestApkUrl = cached.latestApkUrl
                    latestReleaseNotes = cached.latestReleaseNotes
                }
            }

            fun update(next: BerrySettings) {
                val updatePrefsChanged =
                    settings.autoUpdateIntervalHours != next.autoUpdateIntervalHours ||
                        settings.autoUpdateWifiOnly != next.autoUpdateWifiOnly ||
                        settings.githubRepo != next.githubRepo
                settings = next
                BerryPrefs.saveSettings(context, next)
                if (updatePrefsChanged) {
                    BerryUpdateScheduler.sync(context, next)
                }
            }

            fun saveExternal(nextList: List<ExternalDictionary>) {
                externalDicts = nextList
                BerryPrefs.saveExternalDictionaries(context, nextList)
            }

            fun syncContactsNow() {
                if (!BerryPrefs.hasContactsPermission(context)) {
                    contactsGranted = false
                    BerryPrefs.clearCachedContactNames(context)
                    cachedContactNames = emptyList()
                    return
                }
                contactsGranted = true
                contactsSyncing = true
                scope.launch {
                    val loaded = withContext(Dispatchers.IO) {
                        BerryPrefs.syncContactsFromDevice(context)
                    }
                    cachedContactNames = loaded
                    contactsSyncing = false
                    contactsStatusMsg = if (loaded.isEmpty()) {
                        "Доступ есть, но в адресной книге не найдено имён"
                    } else {
                        "Загружено имён из контактов: \${loaded.size}"
                    }
                }
            }

            DisposableEffect(this@MainActivity) {
                val lifecycle = this@MainActivity.lifecycle
                val obs = LifecycleEventObserver { _, event ->
                    if (event == Lifecycle.Event.ON_RESUME) {
                        val granted = BerryPrefs.hasContactsPermission(context)
                        contactsGranted = granted
                        if (granted) {
                            contactsDeniedOnce = false
                            cachedContactNames = BerryPrefs.loadCachedContactNames(context)
                            if (settings.suggestContactNames && cachedContactNames.isEmpty()) {
                                syncContactsNow()
                            }
                        } else {
                            BerryPrefs.clearCachedContactNames(context)
                            cachedContactNames = emptyList()
                        }
                        audioGranted = BerryPrefs.hasAudioPermission(context)
                        if (audioGranted) {
                            audioDeniedOnce = false
                        }
                    }
                }
                lifecycle.addObserver(obs)
                onDispose { lifecycle.removeObserver(obs) }
            }

            val contactsPermLauncher = rememberLauncherForActivityResult(
                contract = ActivityResultContracts.RequestPermission()
            ) { granted ->
                contactsGranted = granted
                if (granted) {
                    contactsDeniedOnce = false
                    update(settings.copy(suggestContactNames = true))
                    syncContactsNow()
                } else {
                    contactsDeniedOnce = !shouldShowRequestPermissionRationale(Manifest.permission.READ_CONTACTS)
                    BerryPrefs.clearCachedContactNames(context)
                    cachedContactNames = emptyList()
                    update(settings.copy(suggestContactNames = false))
                    contactsStatusMsg = if (contactsDeniedOnce) {
                        "Доступ к контактам запрещён. Выдайте разрешение в настройках приложения."
                    } else {
                        "Без доступа READ_CONTACTS подсказки имён отключены"
                    }
                }
            }

            val audioPermLauncher = rememberLauncherForActivityResult(
                contract = ActivityResultContracts.RequestPermission()
            ) { granted ->
                audioGranted = granted
                if (granted) {
                    audioDeniedOnce = false
                    audioStatusMsg = "Микрофон разрешён — диктовка готова прямо в клавиатуре"
                } else {
                    audioDeniedOnce = !shouldShowRequestPermissionRationale(Manifest.permission.RECORD_AUDIO)
                    audioStatusMsg = if (audioDeniedOnce) {
                        "Доступ к микрофону запрещён. Выдайте разрешение в настройках приложения."
                    } else {
                        "Без доступа RECORD_AUDIO встроенная диктовка отключена"
                    }
                }
            }

            LaunchedEffect(pendingAudioPermRequest) {
                if (pendingAudioPermRequest) {
                    pendingAudioPermRequest = false
                    if (!BerryPrefs.hasAudioPermission(context)) {
                        audioPermLauncher.launch(Manifest.permission.RECORD_AUDIO)
                    } else {
                        audioGranted = true
                    }
                }
            }

            val docLauncher = rememberLauncherForActivityResult(
                contract = ActivityResultContracts.OpenDocument()
            ) { uri ->
                if (uri == null) return@rememberLauncherForActivityResult
                dictStatusMsg = "Импорт и индексация словаря…"
                scope.launch {
                    val outcome = withContext(Dispatchers.IO) {
                        try {
                            var displayName = "dictionary.txt"
                            context.contentResolver.query(uri, null, null, null, null)?.use { cursor ->
                                val idx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                                if (idx >= 0 && cursor.moveToFirst()) {
                                    displayName = cursor.getString(idx) ?: displayName
                                }
                            }
                            val title = displayName.substringBeforeLast('.').ifBlank { "Импорт словаря" }
                            val dictId = "ext-\${System.currentTimeMillis()}"
                            val stream = context.contentResolver.openInputStream(uri)
                            if (stream == null) {
                                null to "Не удалось открыть файл «$displayName»"
                            } else {
                                stream.use { input ->
                                    BerryPrefs.importExternalDictionaryFromStream(
                                        context = context,
                                        inputStream = input,
                                        fileName = displayName,
                                        dictId = dictId,
                                        title = title,
                                        sourceType = "file"
                                    )
                                }
                            }
                        } catch (e: Exception) {
                            null to ("Ошибка чтения файла: \${e.localizedMessage ?: "сбой"}")
                        }
                    }
                    val created = outcome.first
                    if (created != null) {
                        saveExternal(listOf(created) + externalDicts.filter { it.id != created.id })
                    }
                    dictStatusMsg = outcome.second
                }
            }

            val backupExportLauncher = rememberLauncherForActivityResult(
                contract = ActivityResultContracts.CreateDocument("application/json")
            ) { uri ->
                if (uri == null) return@rememberLauncherForActivityResult
                scope.launch {
                    val outcome = withContext(Dispatchers.IO) {
                        try {
                            val (json, summary) = BerryPrefs.exportBackupJson(context, BuildConfig.VERSION_NAME)
                            context.contentResolver.openOutputStream(uri)?.bufferedWriter()?.use { it.write(json) }
                                ?: return@withContext false to "Не удалось открыть файл для записи."
                            true to summary
                        } catch (e: Exception) {
                            false to ("Ошибка сохранения: \${e.localizedMessage ?: "сбой"}")
                        }
                    }
                    backupStatusIsError = !outcome.first
                    backupStatusMsg = outcome.second
                }
            }

            val backupImportLauncher = rememberLauncherForActivityResult(
                contract = ActivityResultContracts.OpenDocument()
            ) { uri ->
                if (uri == null) return@rememberLauncherForActivityResult
                val mergeNow = backupModeMerge
                scope.launch {
                    val outcome = withContext(Dispatchers.IO) {
                        try {
                            var displayName = "backup.json"
                            context.contentResolver.query(uri, null, null, null, null)?.use { cursor ->
                                val idx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                                if (idx >= 0 && cursor.moveToFirst()) {
                                    displayName = cursor.getString(idx) ?: displayName
                                }
                            }
                            val rawText = context.contentResolver.openInputStream(uri)?.bufferedReader()?.use { it.readText() }
                                ?: ""
                            val (preview, err) = BerryPrefs.previewBackupDiff(context, rawText, mergeNow)
                            Triple(displayName, rawText, preview to err)
                        } catch (e: Exception) {
                            Triple("backup.json", "", null to ("Ошибка чтения файла: \${e.localizedMessage ?: "сбой"}"))
                        }
                    }
                    val (fileName, rawText, previewResult) = outcome
                    val preview = previewResult.first
                    val errMsg = previewResult.second
                    if (preview != null) {
                        pendingBackupFileName = fileName
                        pendingBackupRawJson = rawText
                        pendingBackupPreview = preview
                        backupStatusIsError = false
                        backupStatusMsg = null
                    } else {
                        pendingBackupRawJson = null
                        pendingBackupPreview = null
                        backupStatusIsError = true
                        backupStatusMsg = errMsg ?: "Не удалось прочитать резервную копию."
                    }
                }
            }

            fun recomputeBackupPreview(mergeNow: Boolean) {
                backupModeMerge = mergeNow
                val raw = pendingBackupRawJson ?: return
                val (preview, err) = BerryPrefs.previewBackupDiff(context, raw, mergeNow)
                if (preview != null) {
                    pendingBackupPreview = preview
                } else {
                    pendingBackupRawJson = null
                    pendingBackupPreview = null
                    backupStatusIsError = true
                    backupStatusMsg = err
                }
            }

            fun confirmPendingBackupImport() {
                val raw = pendingBackupRawJson ?: return
                val mergeNow = backupModeMerge
                scope.launch {
                    val outcome = withContext(Dispatchers.IO) {
                        BerryPrefs.importBackupJson(context, raw, mergeNow)
                    }
                    if (outcome.first) {
                        settings = BerryPrefs.loadSettings(context)
                        learnedWords = BerryPrefs.loadLearnedWords(context)
                        blockedWords = BerryPrefs.loadBlockedWords(context)
                        externalDicts = BerryPrefs.loadExternalDictionaries(context)
                        textShortcuts = BerryPrefs.loadTextShortcuts(context)
                        backupSummaryCounts = BerryPrefs.countBackupSummary(context)
                        pendingBackupRawJson = null
                        pendingBackupPreview = null
                    }
                    backupStatusIsError = !outcome.first
                    backupStatusMsg = outcome.second
                }
            }

            fun normalizeGithubRepo(raw: String): String = normalizeGithubRepoShared(raw)

            fun isSafeGithubUrl(raw: String): Boolean = isSafeGithubUrlShared(raw)

            fun isSafePublicHttpsUrl(raw: String): Boolean {
                val parsed = runCatching { URL(raw.trim()) }.getOrNull() ?: return false
                if (!parsed.protocol.equals("https", ignoreCase = true)) return false
                val host = parsed.host.lowercase()
                if (host.isBlank() || host == "localhost" || host.endsWith(".local") || host == "127.0.0.1" || host == "0.0.0.0" || host == "::1" || host == "[::1]") {
                    return false
                }
                val ipMatch = Regex("^(\\\\d{1,3})\\\\.(\\\\d{1,3})\\\\.(\\\\d{1,3})\\\\.(\\\\d{1,3})$").matchEntire(host)
                if (ipMatch != null) {
                    val a = ipMatch.groupValues[1].toIntOrNull() ?: return false
                    val b = ipMatch.groupValues[2].toIntOrNull() ?: return false
                    if (a == 10 || a == 127 || a == 0) return false
                    if (a == 169 && b == 254) return false
                    if (a == 172 && b in 16..31) return false
                    if (a == 192 && b == 168) return false
                }
                return true
            }

            fun importDictionaryFromUrl() {
                val url = extUrlInput.trim()
                if (!isSafePublicHttpsUrl(url)) {
                    dictStatusMsg = "Укажите публичную ссылку https:// (http:// и локальные адреса заблокированы)"
                    return
                }
                extUrlLoading = true
                dictStatusMsg = "Загрузка словаря…"
                scope.launch {
                    val outcome: Pair<ExternalDictionary?, String> = withContext(Dispatchers.IO) {
                        var conn: HttpURLConnection? = null
                        var res: Pair<ExternalDictionary?, String> = null to "Не удалось загрузить словарь"
                        try {
                            var currentUrl = url
                            var hops = 0
                            while (hops <= 4) {
                                if (!isSafePublicHttpsUrl(currentUrl)) {
                                    res = null to "Редирект на небезопасный адрес заблокирован"
                                    break
                                }
                                conn = (URL(currentUrl).openConnection() as HttpURLConnection).apply {
                                    requestMethod = "GET"
                                    instanceFollowRedirects = false
                                    setRequestProperty("User-Agent", "BerryType-Android")
                                    connectTimeout = 10000
                                    readTimeout = 15000
                                }
                                val code = conn.responseCode
                                if (code in 300..399) {
                                    val loc = conn.getHeaderField("Location").orEmpty()
                                    conn.disconnect()
                                    conn = null
                                    hops++
                                    if (loc.isBlank() || hops > 4) {
                                        res = null to "Слишком много перенаправлений"
                                        break
                                    }
                                    currentUrl = URL(URL(currentUrl), loc).toString()
                                    continue
                                }
                                if (code !in 200..299) {
                                    res = null to "Сервер вернул HTTP $code"
                                    break
                                }
                                val maxBytes = 64L * 1024L * 1024L
                                if (conn.contentLengthLong > maxBytes) {
                                    res = null to "Файл словаря превышает лимит 64 МБ"
                                    break
                                }
                                val tmpDownload = java.io.File(context.cacheDir, "berry_url_dict_\${System.nanoTime()}.tmp")
                                var total = 0L
                                var tooBig = false
                                try {
                                    val buf = ByteArray(16 * 1024)
                                    tmpDownload.outputStream().use { out ->
                                        conn.inputStream.use { input ->
                                            while (true) {
                                                val n = input.read(buf)
                                                if (n <= 0) break
                                                total += n
                                                if (total > maxBytes) {
                                                    tooBig = true
                                                    break
                                                }
                                                out.write(buf, 0, n)
                                            }
                                        }
                                    }
                                    if (tooBig) {
                                        res = null to "Файл словаря превышает лимит 64 МБ"
                                        break
                                    }
                                    val fileName = currentUrl.substringAfterLast('/').substringBefore('?').ifBlank { "url.txt" }
                                    val title = extUrlName.trim().ifBlank { fileName.substringBeforeLast('.').ifBlank { "Словарь по URL" } }
                                    val dictId = "ext-\${System.currentTimeMillis()}"
                                    res = tmpDownload.inputStream().use { input ->
                                        BerryPrefs.importExternalDictionaryFromStream(
                                            context = context,
                                            inputStream = input,
                                            fileName = fileName,
                                            dictId = dictId,
                                            title = title,
                                            langOverride = extUrlLang,
                                            sourceType = "url"
                                        )
                                    }
                                } finally {
                                    runCatching { tmpDownload.delete() }
                                }
                                break
                            }
                        } catch (e: Exception) {
                            res = null to ("Ошибка загрузки: \${e.localizedMessage ?: "нет сети"}")
                        } finally {
                            conn?.disconnect()
                        }
                        res
                    }
                    extUrlLoading = false
                    val created = outcome.first
                    if (created != null) {
                        saveExternal(listOf(created) + externalDicts.filter { it.id != created.id })
                        extUrlInput = ""
                        extUrlName = ""
                        extCreateMode = "none"
                    }
                    dictStatusMsg = outcome.second
                }
            }

            fun testGeminiKey() {
                val key = settings.geminiApiKey.trim()
                if (key.isEmpty()) {
                    aiTestStatus = "Введите Gemini API-ключ (AIza...)"
                    return
                }
                aiTesting = true
                aiTestStatus = "Проверка ключа Gemini…"
                scope.launch {
                    val resp = BerryAiClient.fetchPredictions(
                        apiKey = key,
                        beforeCursor = "Привет, как ",
                        isRussian = settings.isRussian,
                        tone = settings.aiTone,
                        force = true,
                        model = settings.aiModel,
                        autoFallback = settings.aiAutoFallback
                    )
                    aiTesting = false
                    val modelStatus = BerryEngine.formatUsedModelStatus(
                        usedModel = resp.usedModel,
                        fallbackFromModel = resp.fallbackFromModel,
                        fallbackReason = resp.fallbackReason
                    )
                    val modelSuffix = if (modelStatus.isNotEmpty()) " (\$modelStatus)" else ""
                    aiTestStatus = if (resp.error != null) {
                        "Ошибка: \${resp.error}"
                    } else if (resp.nextWords.isNotEmpty()) {
                        "Ключ работает\$modelSuffix! Примеры: \${resp.nextWords.joinToString(", ")}"
                    } else {
                        "Соединение установлено\$modelSuffix, ключ активен"
                    }
                }
            }

            fun checkGitHubRelease(silent: Boolean = false) {
                val repo = normalizeGithubRepo(settings.githubRepo)
                if (repo.isEmpty()) {
                    if (!silent) updateStatus = "Укажите репозиторий в формате owner/repo"
                    return
                }
                if (!silent) {
                    updateChecking = true
                    updateStatus = "Проверяем релизы GitHub…"
                    latestApkUrl = null
                    latestReleaseNotes = emptyList()
                }
                scope.launch {
                    val outcome = withContext(Dispatchers.IO) {
                        fetchLatestGithubReleaseSync(repo)
                    }
                    val now = System.currentTimeMillis()
                    if (outcome.ok) {
                        lastUpdateCheckedAtMs = now
                        val isNewer = BerryEngine.isNewerVersion(outcome.tag, BuildConfig.VERSION_NAME)
                        BerryPrefs.saveCachedUpdateState(
                            context = context,
                            lastCheckedAtMs = now,
                            latestTag = if (isNewer) outcome.tag else null,
                            latestApkUrl = if (isNewer) outcome.apkUrl else null,
                            latestReleaseNotes = if (isNewer) outcome.notes else emptyList()
                        )
                        if (isNewer) {
                            latestTag = outcome.tag
                            latestApkUrl = outcome.apkUrl
                            latestReleaseNotes = outcome.notes
                            updateStatus = outcome.message
                        } else {
                            latestTag = null
                            latestApkUrl = null
                            latestReleaseNotes = outcome.notes
                            if (!silent) updateStatus = outcome.message
                        }
                    } else if (!silent) {
                        updateStatus = outcome.message
                    }
                    if (!silent) {
                        updateChecking = false
                    }
                }
            }

            LaunchedEffect(settings.autoUpdateIntervalHours, settings.autoUpdateWifiOnly, settings.githubRepo) {
                val interval = BerryEngine.normalizeAutoUpdateIntervalHours(settings.autoUpdateIntervalHours)
                if (interval <= 0) return@LaunchedEffect
                if (settings.autoUpdateWifiOnly && !isUnmeteredNetwork(context)) return@LaunchedEffect
                if (BerryEngine.shouldAutoCheckUpdate(interval, lastUpdateCheckedAtMs, System.currentTimeMillis())) {
                    checkGitHubRelease(silent = true)
                }
            }

            fun downloadAndInstallApk(apkUrl: String) {
                if (!isSafeGithubUrl(apkUrl)) {
                    updateStatus = "Загрузка заблокирована: ссылка не принадлежит GitHub HTTPS"
                    return
                }
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !context.packageManager.canRequestPackageInstalls()) {
                    updateStatus = "Разрешите установку из этого источника и нажмите кнопку ещё раз"
                    val permIntent = Intent(
                        Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:\${context.packageName}")
                    )
                    runCatching { context.startActivity(permIntent) }
                    return
                }
                updateInstalling = true
                updateStatus = "Скачивание APK-обновления…"
                scope.launch {
                    val fileOrErr: Pair<File?, String?> = withContext(Dispatchers.IO) {
                        val dir = File(context.cacheDir, "updates").apply { mkdirs() }
                        val outFile = File(dir, "berrytype-update.apk")
                        if (outFile.exists()) outFile.delete()
                        var conn: HttpURLConnection? = null
                        var res: Pair<File?, String?> = null to "Не удалось скачать APK"
                        try {
                            var currentUrl = apkUrl
                            var hops = 0
                            while (hops <= 5) {
                                if (!isSafeGithubUrl(currentUrl)) {
                                    res = null to "Редирект на недоверенный хост заблокирован"
                                    break
                                }
                                conn = (URL(currentUrl).openConnection() as HttpURLConnection).apply {
                                    instanceFollowRedirects = false
                                    setRequestProperty("User-Agent", "BerryType-Android")
                                    connectTimeout = 15000
                                    readTimeout = 30000
                                }
                                val code = conn.responseCode
                                if (code in 300..399) {
                                    val loc = conn.getHeaderField("Location").orEmpty()
                                    conn.disconnect()
                                    conn = null
                                    hops++
                                    if (loc.isBlank() || hops > 5) {
                                        res = null to "Слишком много перенаправлений при загрузке APK"
                                        break
                                    }
                                    currentUrl = URL(URL(currentUrl), loc).toString()
                                    continue
                                }
                                if (code !in 200..299) {
                                    res = null to "Ошибка загрузки APK: HTTP $code"
                                    break
                                }
                                val maxBytes = 100L * 1024L * 1024L
                                if (conn.contentLengthLong > maxBytes) {
                                    res = null to "Размер APK превышает допустимый лимит"
                                    break
                                }
                                var total = 0L
                                var tooBig = false
                                val buf = ByteArray(16384)
                                conn.inputStream.use { input ->
                                    outFile.outputStream().use { output ->
                                        while (true) {
                                            val n = input.read(buf)
                                            if (n <= 0) break
                                            total += n
                                            if (total > maxBytes) {
                                                tooBig = true
                                                break
                                            }
                                            output.write(buf, 0, n)
                                        }
                                    }
                                }
                                if (tooBig) {
                                    outFile.delete()
                                    res = null to "Размер APK превышает допустимый лимит"
                                    break
                                }
                                if (total <= 0L) {
                                    outFile.delete()
                                    res = null to "Загружен пустой файл APK"
                                    break
                                }
                                res = outFile to null
                                break
                            }
                        } catch (e: Exception) {
                            if (outFile.exists()) outFile.delete()
                            res = null to ("Ошибка загрузки: \${e.localizedMessage ?: "сбой"}")
                        } finally {
                            conn?.disconnect()
                        }
                        res
                    }
                    updateInstalling = false
                    val apkFile = fileOrErr.first
                    if (apkFile != null && apkFile.exists() && apkFile.length() > 0L) {
                        updateStatus = "Запуск установщика обновления…"
                        val uri = FileProvider.getUriForFile(context, "\${context.packageName}.fileprovider", apkFile)
                        val installIntent = Intent(Intent.ACTION_VIEW).apply {
                            setDataAndType(uri, "application/vnd.android.package-archive")
                            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
                        }
                        runCatching { context.startActivity(installIntent) }
                            .onFailure { updateStatus = "Не удалось запустить системный установщик APK" }
                    } else {
                        updateStatus = fileOrErr.second ?: "Не удалось скачать APK"
                    }
                }
            }

            val sysDark = isSystemInDarkTheme()
            val isDark = when (settings.themeMode) {
                ThemeMode.SYSTEM -> sysDark
                ThemeMode.DARK, ThemeMode.AMOLED -> true
                ThemeMode.LIGHT -> false
            }
            val isAmoled = settings.themeMode == ThemeMode.AMOLED
            val baseScheme = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                if (isDark) dynamicDarkColorScheme(context) else dynamicLightColorScheme(context)
            } else {
                if (isDark) darkColorScheme() else lightColorScheme()
            }
            val amoledScheme = if (isDark && isAmoled) {
                baseScheme.copy(
                    background = Color.Black,
                    surface = Color.Black,
                    surfaceContainerLowest = Color.Black,
                    surfaceContainerLow = Color(0xFF09090B),
                    surfaceContainer = Color(0xFF0F0F12),
                    surfaceContainerHigh = Color(0xFF16161A),
                    surfaceContainerHighest = Color(0xFF1D1D22),
                    outlineVariant = Color(0xFF232327)
                )
            } else {
                baseScheme
            }
            val customAccent = BerryEngine.deriveAccentPalette(settings.customAccentHex, isDark)
            val scheme = if (customAccent != null) {
                amoledScheme.copy(
                    primary = Color(customAccent.primaryArgb.toInt()),
                    onPrimary = Color(customAccent.onPrimaryArgb.toInt()),
                    primaryContainer = Color(customAccent.primaryContainerArgb.toInt()),
                    onPrimaryContainer = Color(customAccent.onPrimaryContainerArgb.toInt())
                )
            } else {
                amoledScheme
            }

            MaterialTheme(colorScheme = scheme) {
                Surface(modifier = Modifier.fillMaxSize()) {
                    Column(
                        modifier = Modifier
                            .fillMaxSize()
                            .safeDrawingPadding()
                            .verticalScroll(rememberScrollState())
                            .padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(14.dp)
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(
                                text = "BerryType Keyboard",
                                style = MaterialTheme.typography.headlineSmall,
                                fontWeight = FontWeight.Bold
                            )
                            Surface(
                                shape = RoundedCornerShape(8.dp),
                                color = MaterialTheme.colorScheme.primaryContainer
                            ) {
                                Text(
                                    text = "v\${BuildConfig.VERSION_NAME} (\${BuildConfig.VERSION_CODE})",
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    color = MaterialTheme.colorScheme.onPrimaryContainer,
                                    modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp)
                                )
                            }
                        }
                        Text(
                            text = "Аналог BlackBerry Keyboard с Material You, свайп-подсказками вверх, металлическими ладами и полной коллекцией эмодзи.",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )

                        // Activation & Quick Test Card
                        ElevatedCard(modifier = Modifier.fillMaxWidth()) {
                            Column(
                                modifier = Modifier.padding(14.dp),
                                verticalArrangement = Arrangement.spacedBy(10.dp)
                            ) {
                                if (imeEnabled) {
                                    FilledTonalButton(
                                        onClick = { startActivity(Intent(Settings.ACTION_INPUT_METHOD_SETTINGS)) },
                                        modifier = Modifier.fillMaxWidth()
                                    ) {
                                        Row(
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                                        ) {
                                            Icon(
                                                imageVector = Icons.Rounded.CheckCircle,
                                                contentDescription = null,
                                                tint = MaterialTheme.colorScheme.primary,
                                                modifier = Modifier.size(18.dp)
                                            )
                                            Text(
                                                text = "1. Клавиатура включена в настройках",
                                                maxLines = 1,
                                                overflow = TextOverflow.Ellipsis
                                            )
                                        }
                                    }
                                } else {
                                    Button(
                                        onClick = { startActivity(Intent(Settings.ACTION_INPUT_METHOD_SETTINGS)) },
                                        modifier = Modifier.fillMaxWidth()
                                    ) {
                                        Text(
                                            text = "1. Включить BerryType в настройках Android",
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis
                                        )
                                    }
                                }

                                val pickImeAction: () -> Unit = {
                                    val imm = getSystemService(INPUT_METHOD_SERVICE) as InputMethodManager
                                    imm.showInputMethodPicker()
                                }
                                if (imeSelected) {
                                    FilledTonalButton(
                                        onClick = pickImeAction,
                                        modifier = Modifier.fillMaxWidth()
                                    ) {
                                        Row(
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                                        ) {
                                            Icon(
                                                imageVector = Icons.Rounded.CheckCircle,
                                                contentDescription = null,
                                                tint = MaterialTheme.colorScheme.primary,
                                                modifier = Modifier.size(18.dp)
                                            )
                                            Text(
                                                text = "2. BerryType выбрана активной клавиатурой",
                                                maxLines = 1,
                                                overflow = TextOverflow.Ellipsis
                                            )
                                        }
                                    }
                                } else if (imeEnabled) {
                                    Button(
                                        onClick = pickImeAction,
                                        modifier = Modifier.fillMaxWidth()
                                    ) {
                                        Text(
                                            text = "2. Выбрать BerryType как активную клавиатуру",
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis
                                        )
                                    }
                                } else {
                                    OutlinedButton(
                                        onClick = pickImeAction,
                                        modifier = Modifier.fillMaxWidth()
                                    ) {
                                        Text(
                                            text = "2. Выбрать BerryType как активную клавиатуру",
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis
                                        )
                                    }
                                }
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    listOf(
                                        "text" to "Обычный",
                                        "password" to "Пароль",
                                        "otp" to "Код (OTP)"
                                    ).forEach { (kindId, kindLabel) ->
                                        FilterChip(
                                            selected = testFieldKind == kindId,
                                            onClick = { testFieldKind = kindId },
                                            label = { Text(kindLabel, fontSize = 11.sp) }
                                        )
                                    }
                                }
                                OutlinedTextField(
                                    value = testInput,
                                    onValueChange = { testInput = it },
                                    label = {
                                        Text(
                                            when (testFieldKind) {
                                                "password" -> "Проверка поля пароля"
                                                "otp" -> "Проверка одноразового кода"
                                                else -> "Проверьте клавиатуру прямо здесь"
                                            }
                                        )
                                    },
                                    keyboardOptions = KeyboardOptions(
                                        keyboardType = when (testFieldKind) {
                                            "password" -> KeyboardType.Password
                                            "otp" -> KeyboardType.Number
                                            else -> KeyboardType.Text
                                        }
                                    ),
                                    visualTransformation = if (testFieldKind == "password") {
                                        PasswordVisualTransformation()
                                    } else {
                                        VisualTransformation.None
                                    },
                                    modifier = Modifier.fillMaxWidth(),
                                    singleLine = testFieldKind != "text",
                                    minLines = if (testFieldKind == "text") 2 else 1
                                )
                            }
                        }

                        // BlackBerry Keyboard Settings (7 Tabs)
                        ElevatedCard(modifier = Modifier.fillMaxWidth()) {
                            Column(
                                modifier = Modifier.padding(14.dp),
                                verticalArrangement = Arrangement.spacedBy(10.dp)
                            ) {
                                Text(
                                    text = "Параметры BlackBerry Keyboard",
                                    style = MaterialTheme.typography.titleMedium,
                                    fontWeight = FontWeight.SemiBold
                                )

                                ScrollableTabRow(selectedTabIndex = selectedTab, edgePadding = 0.dp) {
                                    Tab(selected = selectedTab == 0, onClick = { selectedTab = 0 }, text = { Text("Ввод и авто", fontSize = 12.sp) })
                                    Tab(selected = selectedTab == 1, onClick = { selectedTab = 1 }, text = { Text("Отклик", fontSize = 12.sp) })
                                    Tab(selected = selectedTab == 2, onClick = { selectedTab = 2 }, text = { Text("Расширения", fontSize = 12.sp) })
                                    Tab(selected = selectedTab == 3, onClick = { selectedTab = 3 }, text = { Text("Словарь", fontSize = 12.sp) })
                                    Tab(selected = selectedTab == 4, onClick = { selectedTab = 4 }, text = { Text("Темы и макет", fontSize = 12.sp) })
                                    Tab(selected = selectedTab == 5, onClick = { selectedTab = 5 }, text = { Text("ИИ", fontSize = 12.sp) })
                                    Tab(
                                        selected = selectedTab == 6,
                                        onClick = { selectedTab = 6 },
                                        text = {
                                            Row(
                                                verticalAlignment = Alignment.CenterVertically,
                                                horizontalArrangement = Arrangement.spacedBy(5.dp)
                                            ) {
                                                Text("О приложении", fontSize = 12.sp)
                                                if (BerryEngine.isNewerVersion(latestTag, BuildConfig.VERSION_NAME)) {
                                                    Box(
                                                        modifier = Modifier
                                                            .size(6.dp)
                                                            .clip(CircleShape)
                                                            .background(MaterialTheme.colorScheme.primary)
                                                    )
                                                }
                                            }
                                        }
                                    )
                                }

                                when (selectedTab) {
                                    0 -> {
                                        CollapsibleSettingsGroup(
                                            title = "Подсказки и автоисправление",
                                            summary = (if (settings.predictionMode == "strip") "Панель (GBoard)" else "Свайп от буквы") +
                                                " · Автокоррект: " + (if (settings.autoCorrect) "вкл" else "выкл") +
                                                " · Эмодзи: " + (if (settings.emojiPrediction) "вкл" else "выкл"),
                                            initiallyExpanded = true
                                        ) {
                                        Column(
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .padding(vertical = 4.dp),
                                            verticalArrangement = Arrangement.spacedBy(4.dp)
                                        ) {
                                            Text("Режим подсказок", fontSize = 13.sp, fontWeight = FontWeight.Medium)
                                            Text(
                                                text = if (settings.predictionMode == "strip") {
                                                    "Горизонтальная панель под «Быстрыми режимами» (как в GBoard), карточки над клавишами скрыты"
                                                } else {
                                                    "Карточки над клавишами (выбор свайпом вверх), дублирующая строка слов под панелью скрыта"
                                                },
                                                fontSize = 11.sp,
                                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                                lineHeight = 14.sp
                                            )
                                            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                                listOf(
                                                    "flick" to "Свайп от буквы",
                                                    "strip" to "На панели (GBoard)"
                                                ).forEach { (mode, label) ->
                                                    FilterChip(
                                                        selected = settings.predictionMode == mode,
                                                        onClick = { update(settings.copy(predictionMode = mode)) },
                                                        label = { Text(label, fontSize = 11.sp) }
                                                    )
                                                }
                                            }
                                        }
                                        HorizontalDivider(modifier = Modifier.padding(vertical = 2.dp))
                                        SettingSwitchRow(
                                            "Автоисправление",
                                            "Исправление слов с ошибками при нажатии клавиши пробела",
                                            settings.autoCorrect
                                        ) { update(settings.copy(autoCorrect = it)) }
                                        SettingSwitchRow(
                                            "Заглавные автоматически",
                                            "Написание первого слова предложения с заглавной буквы",
                                            settings.autoCapitalize
                                        ) { update(settings.copy(autoCapitalize = it)) }
                                        SettingSwitchRow(
                                            "Точка по двойному нажатию клавиши пробела",
                                            "Добавление точки с пробелом при двойном нажатии клавиши пробела",
                                            settings.doubleSpacePeriod
                                        ) { update(settings.copy(doubleSpacePeriod = it)) }
                                        SettingSwitchRow(
                                            "Прогнозирование значков эмодзи",
                                            "Вывод возможных вариантов предлагаемых значков эмодзи",
                                            settings.emojiPrediction
                                        ) { update(settings.copy(emojiPrediction = it)) }
                                        }
                                        CollapsibleSettingsGroup(
                                            title = "Словари, XT9 и контакты",
                                            summary = "XT9: " + (if (settings.xt9Enabled) "вкл" else "выкл") +
                                                " · Личных: \${learnedWords.size} · Сторонних: \${externalDicts.count { it.enabled }}",
                                            initiallyExpanded = false
                                        ) {
                                        SettingSwitchRow(
                                            "Пользовательские словари",
                                            "Анализ сообщений и данных для более эффективн. прогнозирования слов",
                                            settings.userDictionaries
                                        ) { update(settings.copy(userDictionaries = it)) }
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.SpaceBetween,
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            Text(
                                                text = "Личных слов: \${learnedWords.size} · Сторонних: \${externalDicts.count { it.enabled }}",
                                                fontSize = 11.sp,
                                                color = MaterialTheme.colorScheme.onSurfaceVariant
                                            )
                                            TextButton(
                                                onClick = { selectedTab = 3 },
                                                contentPadding = PaddingValues(horizontal = 8.dp, vertical = 2.dp)
                                            ) {
                                                Text("Управление →", fontSize = 11.sp)
                                            }
                                        }
                                        SettingSwitchRow(
                                            "Движок XT9 (промахи и биграммы)",
                                            "Угадывание опечаток на лету в Trie и обучение пар слов",
                                            settings.xt9Enabled
                                        ) { update(settings.copy(xt9Enabled = it)) }
                                        SettingSwitchRow(
                                            "Предлагать имена",
                                            "Использование реальных имён из адресной книги (ContactsContract)",
                                            settings.suggestContactNames && contactsGranted
                                        ) { enabled ->
                                            if (enabled) {
                                                if (BerryPrefs.hasContactsPermission(context)) {
                                                    update(settings.copy(suggestContactNames = true))
                                                    syncContactsNow()
                                                } else {
                                                    contactsPermLauncher.launch(Manifest.permission.READ_CONTACTS)
                                                }
                                            } else {
                                                update(settings.copy(suggestContactNames = false))
                                            }
                                        }
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.SpaceBetween,
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            Text(
                                                text = when {
                                                    !contactsGranted -> "Требуется разрешение READ_CONTACTS"
                                                    contactsSyncing -> "Синхронизация контактов…"
                                                    !settings.suggestContactNames -> "Доступ выдан · выключено"
                                                    else -> "Имён из контактов: \${cachedContactNames.size}"
                                                },
                                                fontSize = 11.sp,
                                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                                modifier = Modifier.weight(1f)
                                            )
                                            if (!contactsGranted) {
                                                TextButton(
                                                    onClick = {
                                                        if (contactsDeniedOnce) {
                                                            startActivity(
                                                                Intent(
                                                                    Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                                                                    Uri.parse("package:\${context.packageName}")
                                                                )
                                                            )
                                                        } else {
                                                            contactsPermLauncher.launch(Manifest.permission.READ_CONTACTS)
                                                        }
                                                    },
                                                    contentPadding = PaddingValues(horizontal = 8.dp, vertical = 2.dp)
                                                ) {
                                                    Text(if (contactsDeniedOnce) "Настройки →" else "Разрешить →", fontSize = 11.sp)
                                                }
                                            } else if (settings.suggestContactNames) {
                                                TextButton(
                                                    enabled = !contactsSyncing,
                                                    onClick = { syncContactsNow() },
                                                    contentPadding = PaddingValues(horizontal = 8.dp, vertical = 2.dp)
                                                ) {
                                                    Text("Обновить", fontSize = 11.sp)
                                                }
                                            }
                                        }
                                        if (contactsStatusMsg != null) {
                                            Text(
                                                text = contactsStatusMsg ?: "",
                                                fontSize = 11.sp,
                                                color = if (contactsGranted) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.error
                                            )
                                        }
                                        }
                                        CollapsibleSettingsGroup(
                                            title = "Память по приложениям",
                                            summary = (if (settings.perAppMemoryEnabled) "Вкл" else "Выкл") +
                                                " · Профилей: \${appLayoutProfiles.size}",
                                            initiallyExpanded = false
                                        ) {
                                            SettingSwitchRow(
                                                "Запоминать язык и режим по приложениям",
                                                "Для браузеров и мессенджеров по умолчанию RU (адресная строка работает как поиск), для терминалов — EN",
                                                settings.perAppMemoryEnabled
                                            ) { update(settings.copy(perAppMemoryEnabled = it)) }
                                            HorizontalDivider(modifier = Modifier.padding(vertical = 2.dp))
                                            Row(
                                                modifier = Modifier.fillMaxWidth(),
                                                horizontalArrangement = Arrangement.SpaceBetween,
                                                verticalAlignment = Alignment.CenterVertically
                                            ) {
                                                Text(
                                                    text = "Сохранённые профили (\${appLayoutProfiles.size})",
                                                    fontSize = 12.sp,
                                                    fontWeight = FontWeight.Medium
                                                )
                                                if (appLayoutProfiles.isNotEmpty()) {
                                                    TextButton(
                                                        onClick = {
                                                            BerryPrefs.clearAppLayoutProfiles(context)
                                                            appLayoutProfiles = emptyList()
                                                        },
                                                        contentPadding = PaddingValues(horizontal = 8.dp, vertical = 2.dp)
                                                    ) {
                                                        Text("Очистить все", fontSize = 11.sp)
                                                    }
                                                }
                                            }
                                            if (appLayoutProfiles.isEmpty()) {
                                                Text(
                                                    text = "Пока нет сохранённых переопределений. Переключите RU/EN или QWERTY/T9 в нужном приложении.",
                                                    fontSize = 11.sp,
                                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                                    lineHeight = 14.sp
                                                )
                                            } else {
                                                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                                    appLayoutProfiles.forEach { profile ->
                                                        Row(
                                                            modifier = Modifier.fillMaxWidth(),
                                                            horizontalArrangement = Arrangement.SpaceBetween,
                                                            verticalAlignment = Alignment.CenterVertically
                                                        ) {
                                                            Column(modifier = Modifier.weight(1f)) {
                                                                Text(
                                                                    text = BerryEngine.formatAppDisplayLabel(profile.packageName),
                                                                    fontSize = 12.sp,
                                                                    fontWeight = FontWeight.Medium,
                                                                    maxLines = 1,
                                                                    overflow = TextOverflow.Ellipsis
                                                                )
                                                                Text(
                                                                    text = profile.packageName,
                                                                    fontSize = 10.sp,
                                                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                                                    maxLines = 1,
                                                                    overflow = TextOverflow.Ellipsis
                                                                )
                                                            }
                                                            Row(
                                                                horizontalArrangement = Arrangement.spacedBy(4.dp),
                                                                verticalAlignment = Alignment.CenterVertically
                                                            ) {
                                                                FilterChip(
                                                                    selected = profile.isRussian,
                                                                    onClick = {
                                                                        appLayoutProfiles = BerryPrefs.upsertAppLayoutProfile(
                                                                            context = context,
                                                                            rawPackageName = profile.packageName,
                                                                            isRussian = !profile.isRussian,
                                                                            layoutMode = profile.layoutMode
                                                                        )
                                                                    },
                                                                    label = { Text(if (profile.isRussian) "RU" else "EN", fontSize = 10.sp) }
                                                                )
                                                                FilterChip(
                                                                    selected = profile.layoutMode == "t9",
                                                                    onClick = {
                                                                        appLayoutProfiles = BerryPrefs.upsertAppLayoutProfile(
                                                                            context = context,
                                                                            rawPackageName = profile.packageName,
                                                                            isRussian = profile.isRussian,
                                                                            layoutMode = if (profile.layoutMode == "t9") "qwerty" else "t9"
                                                                        )
                                                                    },
                                                                    label = { Text(if (profile.layoutMode == "t9") "T9" else "QWERTY", fontSize = 10.sp) }
                                                                )
                                                                IconButton(
                                                                    onClick = {
                                                                        appLayoutProfiles = BerryPrefs.removeAppLayoutProfile(context, profile.packageName)
                                                                    },
                                                                    modifier = Modifier.size(30.dp)
                                                                ) {
                                                                    Icon(
                                                                        Icons.Rounded.Delete,
                                                                        contentDescription = "Удалить профиль",
                                                                        modifier = Modifier.size(16.dp)
                                                                    )
                                                                }
                                                            }
                                                        }
                                                    }
                                                }
                                            }
                                        }
                                    }

                                    1 -> SettingsFeedbackTab(
                                        settings = settings,
                                        onUpdate = { update(it) },
                                        onPlayTactile = { target, role ->
                                            tactile.play(target, isFlick = (role == "flick"), view = hostView, soundRole = role)
                                        }
                                    )

                                    2 -> SettingsExtensionsTab(
                                        settings = settings,
                                        textShortcuts = textShortcuts,
                                        newShortcutTrigger = newShortcutTrigger,
                                        newShortcutReplacement = newShortcutReplacement,
                                        shortcutError = shortcutError,
                                        onUpdate = { update(it) },
                                        onTriggerChange = {
                                            newShortcutTrigger = it
                                            shortcutError = null
                                        },
                                        onReplacementChange = {
                                            newShortcutReplacement = it
                                            shortcutError = null
                                        },
                                        onAddShortcut = {
                                            val trig = BerryPrefs.normalizeShortcutTrigger(newShortcutTrigger)
                                            val rep = newShortcutReplacement.trim().take(500)
                                            if (trig.isEmpty()) {
                                                shortcutError = "Введите короткий триггер без пробелов"
                                            } else if (rep.isEmpty()) {
                                                shortcutError = "Введите текст подстановки"
                                            } else {
                                                val idx = textShortcuts.indexOfFirst { it.trigger == trig }
                                                val next = if (idx >= 0) {
                                                    textShortcuts.toMutableList().apply {
                                                        this[idx] = this[idx].copy(trigger = trig, replacement = rep)
                                                    }
                                                } else {
                                                    listOf(
                                                        TextShortcut(
                                                            id = "sc-\${System.currentTimeMillis()}",
                                                            trigger = trig,
                                                            replacement = rep
                                                        )
                                                    ) + textShortcuts
                                                }
                                                textShortcuts = next
                                                BerryPrefs.saveTextShortcuts(context, next)
                                                newShortcutTrigger = ""
                                                newShortcutReplacement = ""
                                                shortcutError = null
                                            }
                                        },
                                        onResetShortcuts = {
                                            val defaults = BerryPrefs.DEFAULT_TEXT_SHORTCUTS
                                            textShortcuts = defaults
                                            BerryPrefs.saveTextShortcuts(context, defaults)
                                            shortcutError = null
                                        },
                                        onEditShortcut = { rule ->
                                            newShortcutTrigger = rule.trigger
                                            newShortcutReplacement = rule.replacement
                                            shortcutError = null
                                        },
                                        onDeleteShortcut = { ruleId ->
                                            val next = textShortcuts.filterNot { it.id == ruleId }
                                            textShortcuts = next
                                            BerryPrefs.saveTextShortcuts(context, next)
                                        }
                                    )

                                    3 -> {
                                        // Dictionary Management (Personal + External)
                                        Text(
                                            text = "Встроенные словари: RU \${dictStats.first} · EN \${dictStats.second} слов",
                                            fontSize = 11.sp,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant
                                        )
                                        Row(
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .horizontalScroll(rememberScrollState()),
                                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                                        ) {
                                            FilterChip(
                                                selected = dictSubTab == 0,
                                                onClick = { dictSubTab = 0 },
                                                label = { Text("Личный (\${learnedWords.size})", fontSize = 11.sp) }
                                            )
                                            FilterChip(
                                                selected = dictSubTab == 1,
                                                onClick = { dictSubTab = 1 },
                                                label = { Text("Сторонние (\${externalDicts.size})", fontSize = 11.sp) }
                                            )
                                            FilterChip(
                                                selected = dictSubTab == 2,
                                                onClick = { dictSubTab = 2 },
                                                label = { Text("Скрытые (\${blockedWords.size})", fontSize = 11.sp) }
                                            )
                                        }

                                        if (dictStatusMsg != null) {
                                            Text(
                                                text = dictStatusMsg ?: "",
                                                fontSize = 11.sp,
                                                color = MaterialTheme.colorScheme.primary
                                            )
                                        }

                                        if (dictSubTab == 0) {
                                            OutlinedTextField(
                                                value = personalQuery,
                                                onValueChange = { personalQuery = it },
                                                label = { Text("Поиск в личном словаре") },
                                                singleLine = true,
                                                modifier = Modifier.fillMaxWidth()
                                            )
                                            Row(
                                                modifier = Modifier.fillMaxWidth(),
                                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                                                verticalAlignment = Alignment.CenterVertically
                                            ) {
                                                OutlinedTextField(
                                                    value = newPersonalWord,
                                                    onValueChange = { newPersonalWord = it },
                                                    label = { Text("Новое слово") },
                                                    singleLine = true,
                                                    modifier = Modifier.weight(1f)
                                                )
                                                Button(
                                                    onClick = {
                                                        val norm = BerryPrefs.normalizeDictionaryWord(newPersonalWord)
                                                        if (norm == null) {
                                                            dictStatusMsg = "Введите слово от 2 букв без пробелов и цифр"
                                                        } else {
                                                            learnedWords = BerryPrefs.learnWord(context, norm, force = true)
                                                            blockedWords = BerryPrefs.loadBlockedWords(context)
                                                            newPersonalWord = ""
                                                            dictStatusMsg = "Добавлено слово «$norm»"
                                                        }
                                                    }
                                                ) {
                                                    Icon(Icons.Rounded.Add, contentDescription = null, modifier = Modifier.size(16.dp))
                                                    Spacer(Modifier.width(4.dp))
                                                    Text("Добавить", fontSize = 12.sp)
                                                }
                                            }
                                            Row(
                                                modifier = Modifier.fillMaxWidth(),
                                                horizontalArrangement = Arrangement.SpaceBetween,
                                                verticalAlignment = Alignment.CenterVertically
                                            ) {
                                                Text(
                                                    text = "Изучено слов: \${learnedWords.size}",
                                                    fontSize = 11.sp,
                                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                                )
                                                if (learnedWords.isNotEmpty()) {
                                                    TextButton(
                                                        onClick = {
                                                            BerryPrefs.clearLearnedWords(context)
                                                            learnedWords = emptyList()
                                                            dictStatusMsg = "Личный словарь очищен"
                                                        }
                                                    ) {
                                                        Text("Очистить все", fontSize = 11.sp, color = MaterialTheme.colorScheme.error)
                                                    }
                                                }
                                            }
                                            val filteredPersonal = learnedWords.filter {
                                                personalQuery.isBlank() || it.contains(personalQuery.trim(), ignoreCase = true)
                                            }
                                            if (filteredPersonal.isEmpty()) {
                                                Text(
                                                    text = if (learnedWords.isEmpty()) "Словарь пуст. Смахните вверх по пробелу при наборе или добавьте слово выше." else "Совпадений не найдено.",
                                                    fontSize = 12.sp,
                                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                                )
                                            } else {
                                                Column(
                                                    modifier = Modifier
                                                        .fillMaxWidth()
                                                        .border(1.dp, MaterialTheme.colorScheme.outlineVariant, RoundedCornerShape(12.dp))
                                                ) {
                                                    filteredPersonal.take(40).forEach { w ->
                                                        Row(
                                                            modifier = Modifier
                                                                .fillMaxWidth()
                                                                .padding(horizontal = 12.dp, vertical = 4.dp),
                                                            horizontalArrangement = Arrangement.SpaceBetween,
                                                            verticalAlignment = Alignment.CenterVertically
                                                        ) {
                                                            Text(text = w, fontSize = 13.sp, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
                                                            IconButton(
                                                                onClick = { learnedWords = BerryPrefs.removeLearnedWord(context, w) },
                                                                modifier = Modifier.size(32.dp)
                                                            ) {
                                                                Icon(
                                                                    Icons.Rounded.Delete,
                                                                    contentDescription = "Удалить слово",
                                                                    modifier = Modifier.size(16.dp),
                                                                    tint = MaterialTheme.colorScheme.onSurfaceVariant
                                                                )
                                                            }
                                                        }
                                                    }
                                                }
                                            }
                                        } else if (dictSubTab == 1) {
                                            // External Dictionaries
                                            Row(
                                                modifier = Modifier.fillMaxWidth(),
                                                horizontalArrangement = Arrangement.spacedBy(6.dp)
                                            ) {
                                                OutlinedButton(
                                                    onClick = { docLauncher.launch(arrayOf("text/*", "application/json", "application/octet-stream", "*/*")) },
                                                    modifier = Modifier.weight(1f),
                                                    contentPadding = PaddingValues(horizontal = 8.dp, vertical = 6.dp)
                                                ) {
                                                    Icon(Icons.Rounded.UploadFile, contentDescription = null, modifier = Modifier.size(15.dp))
                                                    Spacer(Modifier.width(4.dp))
                                                    Text(".txt / .dic", fontSize = 11.sp, maxLines = 1)
                                                }
                                                OutlinedButton(
                                                    onClick = { extCreateMode = if (extCreateMode == "custom") "none" else "custom" },
                                                    modifier = Modifier.weight(1f),
                                                    contentPadding = PaddingValues(horizontal = 8.dp, vertical = 6.dp)
                                                ) {
                                                    Icon(Icons.Rounded.Add, contentDescription = null, modifier = Modifier.size(15.dp))
                                                    Spacer(Modifier.width(4.dp))
                                                    Text("Свой список", fontSize = 11.sp, maxLines = 1)
                                                }
                                                OutlinedButton(
                                                    onClick = { extCreateMode = if (extCreateMode == "url") "none" else "url" },
                                                    modifier = Modifier.weight(1f),
                                                    contentPadding = PaddingValues(horizontal = 8.dp, vertical = 6.dp)
                                                ) {
                                                    Icon(Icons.Rounded.Link, contentDescription = null, modifier = Modifier.size(15.dp))
                                                    Spacer(Modifier.width(4.dp))
                                                    Text("По URL", fontSize = 11.sp, maxLines = 1)
                                                }
                                            }

                                            if (extCreateMode == "custom") {
                                                Column(
                                                    modifier = Modifier
                                                        .fillMaxWidth()
                                                        .border(1.dp, MaterialTheme.colorScheme.outlineVariant, RoundedCornerShape(12.dp))
                                                        .padding(10.dp),
                                                    verticalArrangement = Arrangement.spacedBy(8.dp)
                                                ) {
                                                    OutlinedTextField(
                                                        value = extCustomName,
                                                        onValueChange = { extCustomName = it },
                                                        label = { Text("Название словаря") },
                                                        singleLine = true,
                                                        modifier = Modifier.fillMaxWidth()
                                                    )
                                                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                                        listOf("all" to "RU+EN", "ru" to "RU", "en" to "EN").forEach { (id, lbl) ->
                                                            FilterChip(
                                                                selected = extCustomLang == id,
                                                                onClick = { extCustomLang = id },
                                                                label = { Text(lbl, fontSize = 11.sp) }
                                                            )
                                                        }
                                                    }
                                                    OutlinedTextField(
                                                        value = extCustomText,
                                                        onValueChange = { extCustomText = it },
                                                        label = { Text("Слова через пробел, запятую или с новой строки") },
                                                        minLines = 3,
                                                        modifier = Modifier.fillMaxWidth()
                                                    )
                                                    Row(
                                                        modifier = Modifier.fillMaxWidth(),
                                                        horizontalArrangement = Arrangement.End
                                                    ) {
                                                        TextButton(onClick = { extCreateMode = "none" }) {
                                                            Text("Отмена", fontSize = 12.sp)
                                                        }
                                                        Button(
                                                            onClick = {
                                                                val name = extCustomName.trim()
                                                                val words = BerryPrefs.parseDictionaryText(extCustomText)
                                                                if (name.isEmpty()) {
                                                                    dictStatusMsg = "Укажите название словаря"
                                                                } else if (words.isEmpty()) {
                                                                    dictStatusMsg = "Добавьте хотя бы одно слово от 2 букв"
                                                                } else {
                                                                    val created = ExternalDictionary(
                                                                        id = "ext-\${System.currentTimeMillis()}",
                                                                        name = name,
                                                                        lang = extCustomLang,
                                                                        enabled = true,
                                                                        words = words,
                                                                        sourceType = "custom"
                                                                    )
                                                                    saveExternal(listOf(created) + externalDicts)
                                                                    extCustomName = ""
                                                                    extCustomText = ""
                                                                    extCreateMode = "none"
                                                                    dictStatusMsg = "Создан словарь «$name» (\${words.size} слов)"
                                                                }
                                                            }
                                                        ) {
                                                            Text("Сохранить", fontSize = 12.sp)
                                                        }
                                                    }
                                                }
                                            }

                                            if (extCreateMode == "url") {
                                                Column(
                                                    modifier = Modifier
                                                        .fillMaxWidth()
                                                        .border(1.dp, MaterialTheme.colorScheme.outlineVariant, RoundedCornerShape(12.dp))
                                                        .padding(10.dp),
                                                    verticalArrangement = Arrangement.spacedBy(8.dp)
                                                ) {
                                                    OutlinedTextField(
                                                        value = extUrlName,
                                                        onValueChange = { extUrlName = it },
                                                        label = { Text("Название (необязательно)") },
                                                        singleLine = true,
                                                        modifier = Modifier.fillMaxWidth()
                                                    )
                                                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                                        listOf("all" to "RU+EN", "ru" to "RU", "en" to "EN").forEach { (id, lbl) ->
                                                            FilterChip(
                                                                selected = extUrlLang == id,
                                                                onClick = { extUrlLang = id },
                                                                label = { Text(lbl, fontSize = 11.sp) }
                                                            )
                                                        }
                                                    }
                                                    OutlinedTextField(
                                                        value = extUrlInput,
                                                        onValueChange = { extUrlInput = it },
                                                        label = { Text("URL файла (.txt / .dic / .json)") },
                                                        singleLine = true,
                                                        modifier = Modifier.fillMaxWidth()
                                                    )
                                                    Row(
                                                        modifier = Modifier.fillMaxWidth(),
                                                        horizontalArrangement = Arrangement.End
                                                    ) {
                                                        TextButton(onClick = { extCreateMode = "none" }) {
                                                            Text("Отмена", fontSize = 12.sp)
                                                        }
                                                        Button(
                                                            enabled = !extUrlLoading,
                                                            onClick = { importDictionaryFromUrl() }
                                                        ) {
                                                            Text(if (extUrlLoading) "Загрузка…" else "Загрузить", fontSize = 12.sp)
                                                        }
                                                    }
                                                }
                                            }

                                            if (externalDicts.isNotEmpty()) {
                                                Column(
                                                    modifier = Modifier
                                                        .fillMaxWidth()
                                                        .border(1.dp, MaterialTheme.colorScheme.outlineVariant, RoundedCornerShape(12.dp))
                                                ) {
                                                    externalDicts.forEach { dict ->
                                                        val isExp = expandedDictId == dict.id
                                                        val langTag = when (dict.lang) {
                                                            "ru" -> "RU"
                                                            "en" -> "EN"
                                                            else -> "RU+EN"
                                                        }
                                                        Column(modifier = Modifier.fillMaxWidth().padding(horizontal = 10.dp, vertical = 6.dp)) {
                                                            Row(
                                                                modifier = Modifier.fillMaxWidth(),
                                                                horizontalArrangement = Arrangement.SpaceBetween,
                                                                verticalAlignment = Alignment.CenterVertically
                                                            ) {
                                                                Column(modifier = Modifier.weight(1f)) {
                                                                    Text(text = dict.name, fontSize = 13.sp, fontWeight = FontWeight.Medium, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                                                    Text(
                                                                        text = "$langTag · \${dict.wordCount} слов" + (if (dict.isFileBacked) " · файл" else ""),
                                                                        fontSize = 11.sp,
                                                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                                                    )
                                                                }
                                                                IconButton(
                                                                    onClick = {
                                                                        expandedDictId = if (isExp) null else dict.id
                                                                        expandedWordFilter = ""
                                                                        expandedNewWord = ""
                                                                    },
                                                                    modifier = Modifier.size(32.dp)
                                                                ) {
                                                                    Icon(
                                                                        if (isExp) Icons.Rounded.KeyboardArrowUp else Icons.Rounded.KeyboardArrowDown,
                                                                        contentDescription = "Слова словаря",
                                                                        modifier = Modifier.size(18.dp)
                                                                    )
                                                                }
                                                                Switch(
                                                                    checked = dict.enabled,
                                                                    onCheckedChange = { checked ->
                                                                        saveExternal(externalDicts.map { if (it.id == dict.id) it.copy(enabled = checked) else it })
                                                                    }
                                                                )
                                                                IconButton(
                                                                    onClick = {
                                                                        if (expandedDictId == dict.id) expandedDictId = null
                                                                        saveExternal(externalDicts.filter { it.id != dict.id })
                                                                    },
                                                                    modifier = Modifier.size(32.dp)
                                                                ) {
                                                                    Icon(
                                                                        Icons.Rounded.Delete,
                                                                        contentDescription = "Удалить словарь",
                                                                        modifier = Modifier.size(16.dp)
                                                                    )
                                                                }
                                                            }

                                                            if (isExp) {
                                                                Column(
                                                                    modifier = Modifier.padding(top = 6.dp),
                                                                    verticalArrangement = Arrangement.spacedBy(6.dp)
                                                                ) {
                                                                    if (dict.isFileBacked) {
                                                                        var searchedWords by remember(dict.id) { mutableStateOf<List<String>>(emptyList()) }
                                                                        LaunchedEffect(dict.id, expandedWordFilter) {
                                                                            searchedWords = withContext(Dispatchers.IO) {
                                                                                BerryPrefs.searchExternalDictionaryWords(context, dict.id, expandedWordFilter, 30)
                                                                            }
                                                                        }
                                                                        OutlinedTextField(
                                                                            value = expandedWordFilter,
                                                                            onValueChange = { expandedWordFilter = it },
                                                                            label = { Text("Поиск по всему файлу") },
                                                                            singleLine = true,
                                                                            modifier = Modifier.fillMaxWidth()
                                                                        )
                                                                        Text(
                                                                            text = "Большой словарь хранится в файле (\${dict.wordCount} слов). Показаны первые \${searchedWords.size} совпадений.",
                                                                            fontSize = 10.sp,
                                                                            color = MaterialTheme.colorScheme.onSurfaceVariant
                                                                        )
                                                                        searchedWords.forEach { w ->
                                                                            Text(
                                                                                text = w,
                                                                                fontSize = 12.sp,
                                                                                modifier = Modifier.fillMaxWidth().padding(horizontal = 4.dp, vertical = 2.dp)
                                                                            )
                                                                        }
                                                                    } else {
                                                                        Row(
                                                                            modifier = Modifier.fillMaxWidth(),
                                                                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                                                                            verticalAlignment = Alignment.CenterVertically
                                                                        ) {
                                                                            OutlinedTextField(
                                                                                value = expandedWordFilter,
                                                                                onValueChange = { expandedWordFilter = it },
                                                                                label = { Text("Фильтр") },
                                                                                singleLine = true,
                                                                                modifier = Modifier.weight(1f)
                                                                            )
                                                                            OutlinedTextField(
                                                                                value = expandedNewWord,
                                                                                onValueChange = { expandedNewWord = it },
                                                                                label = { Text("Слово") },
                                                                                singleLine = true,
                                                                                modifier = Modifier.weight(1f)
                                                                            )
                                                                            IconButton(
                                                                                onClick = {
                                                                                    val norm = BerryPrefs.normalizeDictionaryWord(expandedNewWord)
                                                                                    if (norm != null && !dict.words.contains(norm)) {
                                                                                        saveExternal(externalDicts.map {
                                                                                            if (it.id == dict.id) it.copy(words = listOf(norm) + it.words, wordCount = it.words.size + 1) else it
                                                                                        })
                                                                                        expandedNewWord = ""
                                                                                    }
                                                                                }
                                                                            ) {
                                                                                Icon(Icons.Rounded.Add, contentDescription = "Добавить слово")
                                                                            }
                                                                        }
                                                                        val visibleWords = dict.words.filter {
                                                                            expandedWordFilter.isBlank() || it.contains(expandedWordFilter.trim(), ignoreCase = true)
                                                                        }.take(30)
                                                                        visibleWords.forEach { w ->
                                                                            Row(
                                                                                modifier = Modifier.fillMaxWidth().padding(horizontal = 4.dp),
                                                                                horizontalArrangement = Arrangement.SpaceBetween,
                                                                                verticalAlignment = Alignment.CenterVertically
                                                                            ) {
                                                                                Text(text = w, fontSize = 12.sp)
                                                                                IconButton(
                                                                                    onClick = {
                                                                                        saveExternal(externalDicts.map {
                                                                                            if (it.id == dict.id) {
                                                                                                val nextW = it.words.filter { item -> item != w }
                                                                                                it.copy(words = nextW, wordCount = nextW.size)
                                                                                            } else it
                                                                                        })
                                                                                    },
                                                                                    modifier = Modifier.size(26.dp)
                                                                                ) {
                                                                                    Icon(Icons.Rounded.Close, contentDescription = "Убрать слово", modifier = Modifier.size(14.dp))
                                                                                }
                                                                            }
                                                                        }
                                                                    }
                                                                }
                                                            }
                                                        }
                                                    }
                                                }
                                            }

                                            val installedPackIds = externalDicts.map { it.id }.toSet()
                                            val availablePacks = BerryPrefs.BUILTIN_EXTERNAL_DICTS.filter { !installedPackIds.contains(it.id) }
                                            if (availablePacks.isNotEmpty()) {
                                                Text(
                                                    text = "Готовые наборы",
                                                    fontSize = 12.sp,
                                                    fontWeight = FontWeight.SemiBold,
                                                    modifier = Modifier.padding(top = 4.dp)
                                                )
                                                availablePacks.forEach { pack ->
                                                    Row(
                                                        modifier = Modifier
                                                            .fillMaxWidth()
                                                            .border(1.dp, MaterialTheme.colorScheme.outlineVariant, RoundedCornerShape(10.dp))
                                                            .padding(horizontal = 10.dp, vertical = 8.dp),
                                                        horizontalArrangement = Arrangement.SpaceBetween,
                                                        verticalAlignment = Alignment.CenterVertically
                                                    ) {
                                                        Column(modifier = Modifier.weight(1f).padding(end = 8.dp)) {
                                                            Text(text = pack.name, fontSize = 12.sp, fontWeight = FontWeight.Medium)
                                                            Text(
                                                                text = "\${pack.words.size} слов · \${pack.words.take(3).joinToString(", ")}",
                                                                fontSize = 11.sp,
                                                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                                                maxLines = 1,
                                                                overflow = TextOverflow.Ellipsis
                                                            )
                                                        }
                                                        OutlinedButton(
                                                            onClick = {
                                                                saveExternal(listOf(pack) + externalDicts)
                                                                dictStatusMsg = "Подключён набор «\${pack.name}»"
                                                            },
                                                            contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp)
                                                        ) {
                                                            Text("Подключить", fontSize = 11.sp)
                                                        }
                                                    }
                                                }
                                            }
                                        } else {
                                            // Blocked / Forgotten Words
                                            OutlinedTextField(
                                                value = blockedQuery,
                                                onValueChange = { blockedQuery = it },
                                                label = { Text("Поиск среди скрытых слов") },
                                                singleLine = true,
                                                modifier = Modifier.fillMaxWidth()
                                            )
                                            Row(
                                                modifier = Modifier.fillMaxWidth(),
                                                horizontalArrangement = Arrangement.SpaceBetween,
                                                verticalAlignment = Alignment.CenterVertically
                                            ) {
                                                Text(
                                                    text = "Скрыто слов: \${blockedWords.size}",
                                                    fontSize = 11.sp,
                                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                                )
                                                if (blockedWords.isNotEmpty()) {
                                                    TextButton(
                                                        onClick = {
                                                            BerryPrefs.clearBlockedWords(context)
                                                            blockedWords = emptyList()
                                                            dictStatusMsg = "Список скрытых слов очищен"
                                                        }
                                                    ) {
                                                        Text("Очистить все", fontSize = 11.sp, color = MaterialTheme.colorScheme.error)
                                                    }
                                                }
                                            }
                                            val filteredBlocked = blockedWords.filter {
                                                blockedQuery.isBlank() || it.contains(blockedQuery.trim(), ignoreCase = true)
                                            }
                                            if (filteredBlocked.isEmpty()) {
                                                Text(
                                                    text = if (blockedWords.isEmpty()) "Скрытых слов нет. Удерживайте подсказку в строке над клавиатурой, чтобы забыть опечатку." else "Совпадений не найдено.",
                                                    fontSize = 12.sp,
                                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                                )
                                            } else {
                                                Column(
                                                    modifier = Modifier
                                                        .fillMaxWidth()
                                                        .border(1.dp, MaterialTheme.colorScheme.outlineVariant, RoundedCornerShape(12.dp))
                                                ) {
                                                    filteredBlocked.take(60).forEach { w ->
                                                        Row(
                                                            modifier = Modifier
                                                                .fillMaxWidth()
                                                                .padding(horizontal = 12.dp, vertical = 4.dp),
                                                            horizontalArrangement = Arrangement.SpaceBetween,
                                                            verticalAlignment = Alignment.CenterVertically
                                                        ) {
                                                            Text(
                                                                text = w,
                                                                fontSize = 13.sp,
                                                                maxLines = 1,
                                                                overflow = TextOverflow.Ellipsis,
                                                                modifier = Modifier.weight(1f)
                                                            )
                                                            TextButton(
                                                                onClick = {
                                                                    blockedWords = BerryPrefs.unblockWord(context, w)
                                                                    dictStatusMsg = "Слово «$w» возвращено в подсказки"
                                                                }
                                                            ) {
                                                                Text("Вернуть", fontSize = 11.sp)
                                                            }
                                                        }
                                                    }
                                                    if (filteredBlocked.size > 60) {
                                                        Text(
                                                            text = "Показаны первые 60 из \${filteredBlocked.size}. Уточните поиск.",
                                                            fontSize = 11.sp,
                                                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                                                            modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp)
                                                        )
                                                    }
                                                }
                                            }
                                        }
                                    }

                                    4 -> SettingsThemesTab(
                                        settings = settings,
                                        isDark = isDark,
                                        isAmoled = isAmoled,
                                        onUpdate = { update(it) }
                                    )

                                    5 -> {
                                        CollapsibleSettingsGroup(
                                            title = "Модель и стиль ответов",
                                            summary = (if (settings.aiEnabled) "Вкл" else "Выкл") +
                                                " · " + (when (BerryEngine.normalizeGeminiModelId(settings.aiModel)) {
                                                    "gemini-helium" -> "Helium"
                                                    "gemini-4-hydrogen" -> "Hydrogen"
                                                    else -> "Flash-Lite"
                                                }) +
                                                " · " + (when (settings.aiTone) {
                                                    "work" -> "Деловой"
                                                    "concise" -> "Краткий"
                                                    else -> "Обычный"
                                                }),
                                            initiallyExpanded = true
                                        ) {
                                        Text(
                                            text = "ИИ-предиктивный ввод (Gemini)",
                                            fontSize = 11.sp,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant
                                        )
                                        SettingSwitchRow(
                                            title = "ИИ-подсказки и ИИ-правка (✨ ИИ)",
                                            subtitle = "Контекстные слова на клавишах, быстрые ответы и кнопка ✨ ИИ в клавиатуре",
                                            checked = settings.aiEnabled
                                        ) { update(settings.copy(aiEnabled = it)) }

                                        if (settings.aiEnabled) {
                                            Surface(
                                                shape = RoundedCornerShape(14.dp),
                                                color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.45f),
                                                modifier = Modifier.fillMaxWidth()
                                            ) {
                                                Column(
                                                    modifier = Modifier.padding(10.dp),
                                                    verticalArrangement = Arrangement.spacedBy(8.dp)
                                                ) {
                                                    Text(
                                                        text = "Модель Gemini (Free Tier)",
                                                        fontSize = 13.sp,
                                                        fontWeight = FontWeight.SemiBold
                                                    )
                                                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                                        listOf(
                                                            "gemini-3.5-flash-lite" to "Flash-Lite",
                                                            "gemini-helium" to "Helium",
                                                            "gemini-4-hydrogen" to "Hydrogen"
                                                        ).forEach { (modelId, label) ->
                                                            FilterChip(
                                                                selected = BerryEngine.normalizeGeminiModelId(settings.aiModel) == modelId,
                                                                onClick = { update(settings.copy(aiModel = modelId)) },
                                                                label = { Text(label, fontSize = 11.sp) }
                                                            )
                                                        }
                                                    }
                                                    SettingSwitchRow(
                                                        title = "Автопереключение при 429 / 404",
                                                        subtitle = "Переход на следующую модель при лимите квоты или недоступности",
                                                        checked = settings.aiAutoFallback
                                                    ) { update(settings.copy(aiAutoFallback = it)) }
                                                    Text(
                                                        text = "Цепочка: \${BerryEngine.formatGeminiModelChainLabel(settings.aiModel, settings.aiAutoFallback)}",
                                                        fontSize = 11.sp,
                                                        fontWeight = FontWeight.Medium,
                                                        color = MaterialTheme.colorScheme.primary
                                                    )
                                                    Text(
                                                        text = "На бесплатном тарифе AI Studio запросы могут использоваться Google для улучшения моделей. Для приватных текстов можно отключить ИИ или перейти на ML Kit.",
                                                        fontSize = 10.sp,
                                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                                    )
                                                }
                                            }
                                        }

                                        Text("Стиль ИИ-ответов", fontSize = 13.sp, fontWeight = FontWeight.Medium)
                                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                            listOf(
                                                "casual" to "Обычный",
                                                "work" to "Деловой",
                                                "concise" to "Краткий"
                                            ).forEach { (id, label) ->
                                                FilterChip(
                                                    selected = settings.aiTone == id,
                                                    enabled = settings.aiEnabled,
                                                    onClick = { update(settings.copy(aiTone = id)) },
                                                    label = { Text(label, fontSize = 11.sp) }
                                                )
                                            }
                                        }
                                        }

                                        CollapsibleSettingsGroup(
                                            title = "API-ключ и безопасность",
                                            summary = if (settings.geminiApiKey.isBlank()) "Не задан — требуется для ИИ" else "Сохранён (Android Keystore)",
                                            initiallyExpanded = settings.geminiApiKey.isBlank()
                                        ) {
                                        OutlinedTextField(
                                            value = settings.geminiApiKey,
                                            onValueChange = { update(settings.copy(geminiApiKey = it)) },
                                            label = { Text("Gemini API-ключ (личная квота ИИ)") },
                                            placeholder = { Text("AIza...") },
                                            singleLine = true,
                                            visualTransformation = if (showApiKey) VisualTransformation.None else PasswordVisualTransformation(),
                                            trailingIcon = {
                                                TextButton(onClick = { showApiKey = !showApiKey }) {
                                                    Text(if (showApiKey) "Скрыть" else "Показ.", fontSize = 11.sp)
                                                }
                                            },
                                            modifier = Modifier.fillMaxWidth()
                                        )

                                        val keyStorageStatus = remember(settings.geminiApiKey) {
                                            BerryPrefs.getGeminiKeyStorageStatus(context)
                                        }
                                        val keyStorageHint = when (keyStorageStatus) {
                                            "encrypted" -> "Ключ зашифрован локально (Android Keystore, AES-256-GCM)"
                                            "legacy" -> "Ожидает шифрования в Android Keystore — сохраните ключ повторно"
                                            "error" -> "Не удалось зашифровать ключ через Android Keystore — введите его заново"
                                            else -> "После ввода ключ шифруется локально (Android Keystore, AES-256-GCM) и не попадает в резервные копии"
                                        }
                                        Text(
                                            text = keyStorageHint,
                                            fontSize = 10.sp,
                                            color = if (keyStorageStatus == "error") {
                                                MaterialTheme.colorScheme.error
                                            } else {
                                                MaterialTheme.colorScheme.onSurfaceVariant
                                            }
                                        )

                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                                        ) {
                                            Button(
                                                onClick = { testGeminiKey() },
                                                enabled = !aiTesting,
                                                modifier = Modifier.weight(1f)
                                            ) {
                                                Text(
                                                    text = if (aiTesting) "Проверка…" else "Проверить ИИ-ключ",
                                                    fontSize = 12.sp
                                                )
                                            }
                                            OutlinedButton(
                                                onClick = {
                                                    update(settings.copy(geminiApiKey = ""))
                                                    aiTestStatus = "Ключ удалён"
                                                },
                                                enabled = settings.geminiApiKey.isNotEmpty()
                                            ) {
                                                Text("Очистить", fontSize = 12.sp)
                                            }
                                        }

                                        if (aiTestStatus != null) {
                                            Text(
                                                text = aiTestStatus ?: "",
                                                fontSize = 11.sp,
                                                color = MaterialTheme.colorScheme.primary
                                            )
                                        }
                                        }

                                        CollapsibleSettingsGroup(
                                            title = "Голосовой ввод (Pixel-режим)",
                                            summary = (if (settings.voiceMode == "gemini_audio") "Gemini Аудио" else "Речь + ИИ") +
                                                " · " + (if (audioGranted) "микрофон разрешён" else "нужен доступ"),
                                            initiallyExpanded = false
                                        ) {
                                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                            listOf(
                                                "smart" to "Речь + ИИ",
                                                "gemini_audio" to "Gemini Аудио"
                                            ).forEach { (modeId, label) ->
                                                FilterChip(
                                                    selected = settings.voiceMode == modeId,
                                                    onClick = { update(settings.copy(voiceMode = modeId)) },
                                                    label = { Text(label, fontSize = 11.sp) }
                                                )
                                            }
                                        }
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.SpaceBetween
                                        ) {
                                            Text(
                                                text = if (audioGranted) {
                                                    "Микрофон: разрешён (диктовка в поле готова)"
                                                } else {
                                                    "Микрофон: нужен доступ для диктовки"
                                                },
                                                fontSize = 12.sp,
                                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                                modifier = Modifier.weight(1f)
                                            )
                                            if (!audioGranted) {
                                                TextButton(
                                                    onClick = {
                                                        if (audioDeniedOnce) {
                                                            val appIntent = Intent(
                                                                Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                                                                Uri.fromParts("package", context.packageName, null)
                                                            )
                                                            context.startActivity(appIntent)
                                                        } else {
                                                            audioPermLauncher.launch(Manifest.permission.RECORD_AUDIO)
                                                        }
                                                    }
                                                ) {
                                                    Text(if (audioDeniedOnce) "Настройки →" else "Разрешить →", fontSize = 12.sp)
                                                }
                                            }
                                        }
                                        if (audioStatusMsg != null) {
                                            Text(
                                                text = audioStatusMsg ?: "",
                                                fontSize = 11.sp,
                                                color = MaterialTheme.colorScheme.primary
                                            )
                                        }
                                        }
                                    }

                                    6 -> {
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.SpaceBetween,
                                            verticalAlignment = Alignment.Top
                                        ) {
                                            Column(modifier = Modifier.weight(1f).padding(end = 8.dp)) {
                                                Text(
                                                    text = "BerryType — BlackBerry Keyboard",
                                                    fontSize = 14.sp,
                                                    fontWeight = FontWeight.SemiBold
                                                )
                                                Text(
                                                    text = "XT9 + T9 (3×4) · Словари 15 000+ RU/EN · 2-стр. меню ?123 · Джойстик курсора",
                                                    fontSize = 11.sp,
                                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                                    lineHeight = 15.sp
                                                )
                                            }
                                            Column(horizontalAlignment = Alignment.End) {
                                                Text(
                                                    text = "v\${BuildConfig.VERSION_NAME}",
                                                    fontSize = 14.sp,
                                                    fontWeight = FontWeight.Bold,
                                                    color = MaterialTheme.colorScheme.primary
                                                )
                                                Text(
                                                    text = "код \${BuildConfig.VERSION_CODE}",
                                                    fontSize = 11.sp,
                                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                                )
                                            }
                                        }

                                        val autoUpdateLabel = if (settings.autoUpdateIntervalHours > 0) {
                                            "авто \${BerryEngine.formatAutoUpdateIntervalLabel(settings.autoUpdateIntervalHours)}"
                                        } else {
                                            "вручную"
                                        }
                                        val hasNewUpdate = BerryEngine.isNewerVersion(latestTag, BuildConfig.VERSION_NAME)
                                        CollapsibleSettingsGroup(
                                            title = "Обновление с GitHub",
                                            summary = (normalizeGithubRepo(settings.githubRepo).ifBlank { "ypBa4ev/BerryType" }) +
                                                " · $autoUpdateLabel" +
                                                (if (hasNewUpdate) " · есть \${latestTag ?: ""}" else ""),
                                            initiallyExpanded = true
                                        ) {
                                        Text(
                                            text = "Обновление без переустановки",
                                            fontSize = 11.sp,
                                            fontWeight = FontWeight.Medium,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant
                                        )
                                        Text(
                                            text = "Сборка подписана постоянным ключом — все следующие APK с GitHub устанавливаются поверх с сохранением настроек, словаря и биграмм.",
                                            fontSize = 11.sp,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                                            lineHeight = 15.sp
                                        )
                                        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                            Row(
                                                modifier = Modifier.fillMaxWidth(),
                                                horizontalArrangement = Arrangement.SpaceBetween,
                                                verticalAlignment = Alignment.CenterVertically
                                            ) {
                                                Text(
                                                    text = "Автопроверка обновлений",
                                                    fontSize = 12.sp,
                                                    fontWeight = FontWeight.Medium
                                                )
                                                Text(
                                                    text = "Проверка: \${BerryEngine.formatLastCheckedRelative(lastUpdateCheckedAtMs)}",
                                                    fontSize = 10.5.sp,
                                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                                )
                                            }
                                            Row(
                                                modifier = Modifier.horizontalScroll(rememberScrollState()),
                                                horizontalArrangement = Arrangement.spacedBy(6.dp)
                                            ) {
                                                BerryEngine.AUTO_UPDATE_INTERVAL_OPTIONS.forEach { hours ->
                                                    FilterChip(
                                                        selected = settings.autoUpdateIntervalHours == hours,
                                                        onClick = { update(settings.copy(autoUpdateIntervalHours = hours)) },
                                                        label = {
                                                            Text(
                                                                text = BerryEngine.formatAutoUpdateIntervalLabel(hours),
                                                                fontSize = 11.sp,
                                                                maxLines = 1
                                                            )
                                                        }
                                                    )
                                                }
                                            }
                                        }
                                        SettingSwitchRow(
                                            title = "Только по Wi-Fi",
                                            subtitle = "Фоновая проверка через WorkManager только в безлимитных сетях (без пробуждения клавиатуры)",
                                            checked = settings.autoUpdateWifiOnly,
                                            enabled = settings.autoUpdateIntervalHours > 0
                                        ) {
                                            update(settings.copy(autoUpdateWifiOnly = it))
                                        }
                                        OutlinedTextField(
                                            value = settings.githubRepo,
                                            onValueChange = { update(settings.copy(githubRepo = it)) },
                                            label = { Text("GitHub репозиторий (owner/repo)") },
                                            placeholder = { Text("ypBa4ev/BerryType") },
                                            singleLine = true,
                                            modifier = Modifier.fillMaxWidth()
                                        )
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                                        ) {
                                            Button(
                                                onClick = { checkGitHubRelease() },
                                                enabled = !updateChecking && !updateInstalling,
                                                modifier = Modifier.weight(1f)
                                            ) {
                                                Text(
                                                    text = if (updateChecking) "Поиск…" else "Проверить релиз",
                                                    fontSize = 12.sp
                                                )
                                            }
                                            OutlinedButton(
                                                onClick = {
                                                    val repo = normalizeGithubRepo(settings.githubRepo)
                                                    val url = if (repo.isNotEmpty()) "https://github.com/$repo/actions" else "https://github.com"
                                                    runCatching { context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url))) }
                                                },
                                                modifier = Modifier.weight(1f)
                                            ) {
                                                Text("GitHub Actions", fontSize = 12.sp)
                                            }
                                        }
                                        if (latestApkUrl != null) {
                                            Button(
                                                onClick = { latestApkUrl?.let { downloadAndInstallApk(it) } },
                                                enabled = !updateInstalling,
                                                modifier = Modifier.fillMaxWidth()
                                            ) {
                                                Text(
                                                    if (updateInstalling) "Загрузка APK…"
                                                    else "Скачать и обновить (\${latestTag ?: "APK"})"
                                                )
                                            }
                                        }
                                        if (updateStatus != null) {
                                            Text(
                                                text = updateStatus ?: "",
                                                fontSize = 11.sp,
                                                color = MaterialTheme.colorScheme.primary
                                            )
                                        }
                                        if (latestReleaseNotes.isNotEmpty()) {
                                            Surface(
                                                modifier = Modifier.fillMaxWidth(),
                                                shape = RoundedCornerShape(10.dp),
                                                color = MaterialTheme.colorScheme.secondaryContainer.copy(alpha = 0.55f)
                                            ) {
                                                Column(
                                                    modifier = Modifier.padding(10.dp),
                                                    verticalArrangement = Arrangement.spacedBy(3.dp)
                                                ) {
                                                    Text(
                                                        text = "Что нового в \${latestTag ?: "релизе"}:",
                                                        fontSize = 11.5.sp,
                                                        fontWeight = FontWeight.SemiBold,
                                                        color = MaterialTheme.colorScheme.onSecondaryContainer
                                                    )
                                                    latestReleaseNotes.forEach { note ->
                                                        Text(
                                                            text = "• $note",
                                                            fontSize = 11.sp,
                                                            color = MaterialTheme.colorScheme.onSecondaryContainer,
                                                            lineHeight = 14.sp
                                                        )
                                                    }
                                                }
                                            }
                                        }
                                        }

                                        CollapsibleSettingsGroup(
                                            title = "Резервная копия (JSON)",
                                            summary = "Слов: \${backupSummaryCounts.first} · Биграмм: \${backupSummaryCounts.second} · Шаблонов: \${backupSummaryCounts.third}",
                                            initiallyExpanded = false
                                        ) {
                                        Text(
                                            text = "Локальный перенос настроек, словаря, биграмм, сокращений, фраз и закреплённых шаблонов без облака.",
                                            fontSize = 11.sp,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                                            lineHeight = 15.sp
                                        )
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                                        ) {
                                            val summaryItems = listOf(
                                                backupSummaryCounts.first.toString() to "личных слов",
                                                backupSummaryCounts.second.toString() to "биграмм",
                                                backupSummaryCounts.third.toString() to "шаблонов"
                                            )
                                            summaryItems.forEach { (num, lbl) ->
                                                Surface(
                                                    modifier = Modifier.weight(1f),
                                                    shape = RoundedCornerShape(12.dp),
                                                    color = MaterialTheme.colorScheme.surfaceContainerHigh
                                                ) {
                                                    Column(
                                                        modifier = Modifier.padding(vertical = 8.dp, horizontal = 4.dp),
                                                        horizontalAlignment = Alignment.CenterHorizontally
                                                    ) {
                                                        Text(num, fontSize = 14.sp, fontWeight = FontWeight.Bold)
                                                        Text(
                                                            lbl,
                                                            fontSize = 10.sp,
                                                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                                                            maxLines = 1
                                                        )
                                                    }
                                                }
                                            }
                                        }
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.SpaceBetween,
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            Text("Режим импорта:", fontSize = 12.sp)
                                            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                                FilterChip(
                                                    selected = backupModeMerge,
                                                    onClick = { recomputeBackupPreview(true) },
                                                    label = { Text("Объединить", fontSize = 11.sp) }
                                                )
                                                FilterChip(
                                                    selected = !backupModeMerge,
                                                    onClick = { recomputeBackupPreview(false) },
                                                    label = { Text("Заменить", fontSize = 11.sp) }
                                                )
                                            }
                                        }
                                        val activePreview = pendingBackupPreview
                                        if (activePreview != null) {
                                            Surface(
                                                modifier = Modifier.fillMaxWidth(),
                                                shape = RoundedCornerShape(14.dp),
                                                color = MaterialTheme.colorScheme.secondaryContainer.copy(alpha = 0.55f)
                                            ) {
                                                Column(
                                                    modifier = Modifier.padding(12.dp),
                                                    verticalArrangement = Arrangement.spacedBy(8.dp)
                                                ) {
                                                    Row(
                                                        modifier = Modifier.fillMaxWidth(),
                                                        horizontalArrangement = Arrangement.SpaceBetween,
                                                        verticalAlignment = Alignment.CenterVertically
                                                    ) {
                                                        Text(
                                                            text = "Предпросмотр: \$pendingBackupFileName",
                                                            fontSize = 12.sp,
                                                            fontWeight = FontWeight.SemiBold,
                                                            maxLines = 1,
                                                            overflow = TextOverflow.Ellipsis,
                                                            modifier = Modifier.weight(1f)
                                                        )
                                                        Text(
                                                            text = "v\${activePreview.appVersion}",
                                                            fontSize = 10.sp,
                                                            color = MaterialTheme.colorScheme.onSecondaryContainer.copy(alpha = 0.8f)
                                                        )
                                                    }
                                                    Text(
                                                        text = activePreview.shortSummary,
                                                        fontSize = 12.sp,
                                                        fontWeight = FontWeight.Bold,
                                                        color = if (activePreview.hasChanges) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant
                                                    )
                                                    val changedRows = activePreview.metrics.filter { it.added > 0 || it.removed > 0 || it.updated > 0 }
                                                    if (changedRows.isNotEmpty()) {
                                                        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                                            changedRows.forEach { m ->
                                                                val deltaParts = mutableListOf<String>()
                                                                if (m.added > 0) deltaParts.add("+\${m.added}")
                                                                if (m.updated > 0) deltaParts.add("~\${m.updated}")
                                                                if (m.removed > 0) deltaParts.add("−\${m.removed}")
                                                                Row(
                                                                    modifier = Modifier.fillMaxWidth(),
                                                                    horizontalArrangement = Arrangement.SpaceBetween
                                                                ) {
                                                                    Text(
                                                                        text = m.label,
                                                                        fontSize = 11.sp,
                                                                        color = MaterialTheme.colorScheme.onSurface
                                                                    )
                                                                    Text(
                                                                        text = "\${m.current} → \${m.result}  (\${deltaParts.joinToString(" ")})",
                                                                        fontSize = 11.sp,
                                                                        fontWeight = FontWeight.Medium,
                                                                        color = if (m.removed > 0 && m.added == 0 && m.updated == 0) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSecondaryContainer
                                                                    )
                                                                }
                                                            }
                                                        }
                                                    }
                                                    if (activePreview.changedSettingsCount > 0) {
                                                        Row(
                                                            modifier = Modifier.fillMaxWidth(),
                                                            horizontalArrangement = Arrangement.SpaceBetween
                                                        ) {
                                                            Text(
                                                                text = "Настройки",
                                                                fontSize = 11.sp,
                                                                color = MaterialTheme.colorScheme.onSurface
                                                            )
                                                            Text(
                                                                text = "\${activePreview.changedSettingsCount} \${BerryEngine.ruPlural(activePreview.changedSettingsCount, "параметр", "параметра", "параметров")} изменятся",
                                                                fontSize = 11.sp,
                                                                fontWeight = FontWeight.Medium,
                                                                color = MaterialTheme.colorScheme.onSecondaryContainer
                                                            )
                                                        }
                                                    }
                                                    val totalRemoved = activePreview.metrics.sumOf { it.removed }
                                                    if (!activePreview.isMerge && totalRemoved > 0) {
                                                        Text(
                                                            text = "Внимание: в режиме замены будут удалены \$totalRemoved локальных элементов (незакреплённая история буфера и API-ключ Gemini сохранятся).",
                                                            fontSize = 10.sp,
                                                            color = MaterialTheme.colorScheme.error,
                                                            lineHeight = 14.sp
                                                        )
                                                    }
                                                    Row(
                                                        modifier = Modifier.fillMaxWidth(),
                                                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                                                    ) {
                                                        FilledTonalButton(
                                                            onClick = { confirmPendingBackupImport() },
                                                            modifier = Modifier.weight(1.3f)
                                                        ) {
                                                            Text(
                                                                text = if (activePreview.isMerge) "Применить (Объединить)" else "Применить (Заменить)",
                                                                fontSize = 11.sp,
                                                                maxLines = 1
                                                            )
                                                        }
                                                        OutlinedButton(
                                                            onClick = {
                                                                pendingBackupRawJson = null
                                                                pendingBackupPreview = null
                                                            },
                                                            modifier = Modifier.weight(0.7f)
                                                        ) {
                                                            Text("Отмена", fontSize = 11.sp, maxLines = 1)
                                                        }
                                                    }
                                                }
                                            }
                                        }
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                                        ) {
                                            FilledTonalButton(
                                                onClick = {
                                                    val today = java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.US).format(java.util.Date())
                                                    backupExportLauncher.launch("berrytype-backup-v\${BuildConfig.VERSION_NAME}-\$today.json")
                                                },
                                                modifier = Modifier.weight(1f)
                                            ) {
                                                Text("Экспорт JSON", fontSize = 12.sp)
                                            }
                                            OutlinedButton(
                                                onClick = {
                                                    backupImportLauncher.launch(arrayOf("application/json", "text/plain", "*/*"))
                                                },
                                                modifier = Modifier.weight(1f)
                                            ) {
                                                Text("Импорт JSON", fontSize = 12.sp)
                                            }
                                        }
                                        if (backupStatusMsg != null) {
                                            Text(
                                                text = backupStatusMsg ?: "",
                                                fontSize = 11.sp,
                                                color = if (backupStatusIsError) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.primary
                                            )
                                        }
                                        Text(
                                            text = "Для безопасности API-ключ Gemini и незакреплённая история буфера обмена в файл не включаются.",
                                            fontSize = 10.sp,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                                            lineHeight = 14.sp
                                        )
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

`;
