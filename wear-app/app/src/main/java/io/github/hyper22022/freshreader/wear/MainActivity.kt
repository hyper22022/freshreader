package io.github.hyper22022.freshreader.wear

import android.app.RemoteInput
import android.content.BroadcastReceiver
import android.content.IntentFilter
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import androidx.wear.compose.foundation.lazy.ScalingLazyColumn
import androidx.wear.compose.foundation.lazy.ScalingLazyListScope
import androidx.wear.compose.foundation.lazy.ScalingLazyListState
import androidx.wear.compose.foundation.lazy.items
import androidx.wear.compose.foundation.lazy.rememberScalingLazyListState
import androidx.wear.compose.material.Button
import androidx.wear.compose.material.ButtonDefaults
import androidx.wear.compose.material.Card
import androidx.wear.compose.material.Chip
import androidx.wear.compose.material.ChipDefaults
import androidx.wear.compose.material.CircularProgressIndicator
import androidx.wear.compose.material.Colors
import androidx.wear.compose.material.CompactChip
import androidx.wear.compose.material.ListHeader
import androidx.wear.compose.material.MaterialTheme
import androidx.wear.compose.material.PositionIndicator
import androidx.wear.compose.material.Scaffold
import androidx.wear.compose.material.Text
import androidx.wear.compose.material.TimeText
import androidx.wear.compose.navigation.SwipeDismissableNavHost
import androidx.wear.compose.navigation.composable
import androidx.wear.compose.navigation.rememberSwipeDismissableNavController
import androidx.wear.input.RemoteInputIntentHelper
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

private val Teal = Color(0xFF6FE0CC)
private val Danger = Color(0xFFB3261E)
private val Muted = Color(0xFF9AA3AB)

class MainActivity : ComponentActivity() {
    private val resumeTick = mutableIntStateOf(0)
    private var updReceiver: BroadcastReceiver? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        updReceiver = Updater.receiver().also {
            ContextCompat.registerReceiver(this, it, IntentFilter(Updater.ACTION), ContextCompat.RECEIVER_NOT_EXPORTED)
        }
        val store = Store(this)
        Lang.setting = store.lang
        WearPrefs.aiStarAuto = store.aiStarAuto
        val api = Api(store)
        setContent { FreshTheme { App(store, api, resumeTick.intValue) } }
    }

    override fun onDestroy() {
        updReceiver?.let { try { unregisterReceiver(it) } catch (_: Exception) { } }
        super.onDestroy()
    }

    override fun onResume() {
        super.onResume()
        resumeTick.intValue++ // beim Zurückkehren in die App neu laden
    }
}

@Composable
fun FreshTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colors = Colors(
            primary = Teal, primaryVariant = Color(0xFF3FB3A0), secondary = Teal,
            onPrimary = Color(0xFF062A24), onSecondary = Color(0xFF062A24),
            surface = Color(0xFF1C2024), onSurface = Color(0xFFE8EAED), onSurfaceVariant = Muted,
            background = Color.Black, onBackground = Color.White, error = Color(0xFFFF8A80),
        ),
        content = content,
    )
}

/** Was gerade ausgewählt ist (gemeinsam für alle Bildschirme). */
class AppState(val scope: CoroutineScope, area: String, group: String) {
    var area by mutableStateOf(area)
    var group by mutableStateOf(group)          // "all" | "folder" | "feed"
    var feed by mutableStateOf<Feed?>(null)      // gewählter Feed bzw. gewählte Rubrik
    var itemId by mutableStateOf<String?>(null)
    // Zwischenspeicher, damit beim Zurückgehen nichts flackert
    var feedLists by mutableStateOf<Map<String, FeedList>>(emptyMap())
    var items by mutableStateOf<List<Item>?>(null)
    var itemsKey by mutableStateOf("")
    var itemsTick by mutableIntStateOf(-1)
    var itemsNonce by mutableIntStateOf(0)       // erhöhen = Artikelliste neu laden
    var itemsLoadedNonce by mutableIntStateOf(-1)

    fun setRead(id: String) { items = items?.map { if (it.id == id) it.copy(read = true) else it } }
    fun setStar(id: String, on: Boolean) { items = items?.map { if (it.id == id) it.copy(starred = on) else it } }
}

fun groupLabel(group: String, area: String) = when (group) {
    "all" -> if (area == "fav") t("Alle Favoriten", "All favorites") else t("Alle ungelesenen", "All unread")
    "folder" -> t("Rubriken", "Categories")
    else -> "Feeds"
}

@Composable
fun App(store: Store, api: Api, tick: Int) {
    val nav = rememberSwipeDismissableNavController()
    val scope = rememberCoroutineScope()
    val st = remember { AppState(scope, store.area, store.group) }
    val start = remember { if (store.server != null && store.token != null) "feeds" else "setup" }
    val gone: () -> Unit = {
        store.token = null
        nav.navigate("setup") { popUpTo(nav.graph.id) { inclusive = true } }
    }
    val openItem: (Item) -> Unit = { x ->
        st.itemId = x.id
        if (!x.read && st.area == "unread") { // gelesen beim Antippen
            st.setRead(x.id)
            scope.launch { try { api.markRead(listOf(x.id)) } catch (_: ApiException) { } }
        }
        nav.navigate("article")
    }

    SwipeDismissableNavHost(navController = nav, startDestination = start) {
        composable("setup") {
            SetupScreen(store, api) { nav.navigate("feeds") { popUpTo("setup") { inclusive = true } } }
        }
        composable("feeds") {
            FeedsScreen(api, store, st, tick, onGone = gone,
                onOpen = { f -> st.feed = f; nav.navigate("items") },
                onOpenItem = openItem,
                onMode = { nav.navigate("mode") },
                onLogout = { scope.launch { api.logout(); gone() } })
        }
        composable("mode") {
            ModeScreen(st) { g -> st.group = g; store.group = g; nav.popBackStack() }
        }
        composable("items") {
            ItemsScreen(api, st, tick, onGone = gone, onBack = { nav.popBackStack() }, onOpen = openItem)
        }
        composable("article") { ArticleScreen(api, st, onGone = gone) }
    }
}

/* ---------------- Bausteine ---------------- */

@Composable
fun Screen(state: ScalingLazyListState, content: ScalingLazyListScope.() -> Unit) {
    Scaffold(
        timeText = { TimeText() },
        positionIndicator = { PositionIndicator(scalingLazyListState = state) },
    ) {
        ScalingLazyColumn(
            modifier = Modifier.fillMaxSize(),
            state = state,
            autoCentering = null,
            contentPadding = PaddingValues(start = 10.dp, end = 10.dp, top = 30.dp, bottom = 48.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp),
            content = content,
        )
    }
}

@Composable
fun Loading() {
    Row(Modifier.fillMaxWidth().padding(12.dp), horizontalArrangement = Arrangement.Center) {
        CircularProgressIndicator(modifier = Modifier.size(28.dp), strokeWidth = 3.dp)
    }
}

@Composable
fun Info(text: String, color: Color = Muted) {
    Text(text, modifier = Modifier.fillMaxWidth().padding(horizontal = 8.dp), textAlign = TextAlign.Center,
        style = MaterialTheme.typography.body2, color = color)
}

/** Zweistufige Bestätigung: erst tippen → „Wirklich?“, nochmal tippen → ausführen. */
@Composable
fun ConfirmChip(label: String, confirmLabel: String, onConfirm: () -> Unit) {
    var armed by remember { mutableStateOf(false) }
    LaunchedEffect(armed) { if (armed) { delay(4000); armed = false } }
    Chip(
        onClick = { if (armed) { armed = false; onConfirm() } else armed = true },
        label = { Text(if (armed) confirmLabel else label, maxLines = 1, overflow = TextOverflow.Ellipsis) },
        colors = if (armed) ChipDefaults.primaryChipColors(backgroundColor = Danger, contentColor = Color.White)
        else ChipDefaults.secondaryChipColors(),
        modifier = Modifier.fillMaxWidth(),
    )
}

fun ago(sec: Long): String {
    if (sec <= 0) return ""
    val d = System.currentTimeMillis() / 1000 - sec
    return when {
        d < 60 -> t("gerade eben", "just now")
        d < 3600 -> t("vor ${d / 60} Min.", "${d / 60} min ago")
        d < 86400 -> t("vor ${d / 3600} Std.", "${d / 3600} h ago")
        d < 7 * 86400 -> t("vor ${d / 86400} Tg.", "${d / 86400} d ago")
        else -> SimpleDateFormat(if (Lang.en) "d MMM yy" else "dd.MM.yy", if (Lang.en) Locale.UK else Locale.GERMANY).format(Date(sec * 1000))
    }
}

/* ---------------- Einrichtung: Server-Adresse + Kopplung per Code ---------------- */

private fun normalizeServer(input: String): String? {
    var s = input.trim().replace(" ", "")
    if (s.isEmpty()) return null
    if (s.startsWith("http://", ignoreCase = true)) return null
    if (!s.startsWith("https://", ignoreCase = true)) s = "https://$s"
    return s.trimEnd('/')
}

@Composable
fun SetupScreen(store: Store, api: Api, onDone: () -> Unit) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var server by remember { mutableStateOf(store.server ?: "") }
    var code by remember { mutableStateOf<String?>(null) }
    var msg by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    val state = rememberScalingLazyListState()

    val input = rememberLauncherForActivityResult(ActivityResultContracts.StartActivityForResult()) { r ->
        val data = r.data ?: return@rememberLauncherForActivityResult
        val v = RemoteInput.getResultsFromIntent(data)?.getCharSequence("server")?.toString()
        if (!v.isNullOrBlank()) { server = v.trim(); msg = null; code = null }
    }
    fun askServer() {
        val intent = RemoteInputIntentHelper.createActionRemoteInputIntent()
        val ri = RemoteInput.Builder("server").setLabel(t("Server-Adresse, z. B. reader.example.de", "Server address, e.g. reader.example.com")).build()
        RemoteInputIntentHelper.putRemoteInputsExtra(intent, listOf(ri))
        input.launch(intent)
    }
    fun connect() {
        val base = normalizeServer(server)
        if (base == null) { msg = t("Bitte eine https-Adresse eingeben.", "Please enter an https address."); return }
        busy = true; msg = null; code = null
        scope.launch {
            try {
                api.checkServer(base)
                val name = Settings.Global.getString(ctx.contentResolver, Settings.Global.DEVICE_NAME) ?: Build.MODEL ?: "Uhr"
                val p = api.startPairing(base, name)
                code = p.code
                val until = System.currentTimeMillis() + p.expiresIn * 1000L
                while (System.currentTimeMillis() < until) {
                    delay(p.interval * 1000L)
                    val t = try { api.pollPairing(base, p.poll) } catch (e: ApiException) { if (e.code == 410) throw e else null }
                    if (t != null) {
                        store.server = base
                        store.token = t
                        onDone()
                        return@launch
                    }
                }
                throw ApiException(410, t("Code abgelaufen – bitte neu starten", "Code expired – please start again"))
            } catch (e: ApiException) {
                code = null; msg = e.message
            } finally {
                busy = false
            }
        }
    }

    Screen(state) {
        item { ListHeader { Text("FreshReader") } }
        val c = code
        if (c != null) {
            item { Info(t("Im Reader eingeben:\nKonto & Sicherheit → Uhr verbinden", "Enter it in the reader:\nAccount & security → Connect watch")) }
            item {
                Text(c, modifier = Modifier.fillMaxWidth(), textAlign = TextAlign.Center, color = Teal,
                    fontSize = 24.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.sp)
            }
            item { Loading() }
            item { Info(t("Warte auf Bestätigung …", "Waiting for confirmation …")) }
        } else {
            item {
                Chip(
                    onClick = { askServer() },
                    label = { Text(t("Server-Adresse", "Server address")) },
                    secondaryLabel = { Text(server.ifBlank { t("antippen zum Eingeben", "tap to enter") }, maxLines = 2, overflow = TextOverflow.Ellipsis) },
                    colors = ChipDefaults.secondaryChipColors(),
                    modifier = Modifier.fillMaxWidth(),
                )
            }
            item {
                Chip(
                    onClick = { if (!busy) connect() },
                    label = { Text(if (busy) t("Verbinde …", "Connecting …") else t("Verbinden", "Connect")) },
                    enabled = server.isNotBlank() && !busy,
                    modifier = Modifier.fillMaxWidth(),
                )
            }
        }
        msg?.let { m -> item { Info(m, MaterialTheme.colors.error) } }
    }
}

/* ---------------- Artikellisten (gemeinsam für „Alle“ und einzelne Feeds/Rubriken) ---------------- */

/** Lädt die Artikel eines Streams in den Zwischenspeicher – nur wenn nötig. */
@Composable
fun LoadItems(api: Api, st: AppState, area: String, stream: String, tick: Int, onGone: () -> Unit, onError: (String?) -> Unit) {
    val key = "$area|$stream"
    LaunchedEffect(key, tick, st.itemsNonce) {
        // Beim Zurückkommen vom Artikel bleibt die Liste (gelesene abgeblendet); neu geladen wird bei
        // anderem Feed, beim erneuten Öffnen der App oder auf Wunsch (itemsNonce).
        if (st.itemsKey == key && st.itemsTick == tick && st.itemsLoadedNonce == st.itemsNonce && st.items != null) return@LaunchedEffect
        if (st.itemsKey != key) st.items = null
        try {
            st.items = api.items(area, stream)
            st.itemsKey = key; st.itemsTick = tick; st.itemsLoadedNonce = st.itemsNonce
            onError(null)
        } catch (e: ApiException) {
            if (e.deviceGone) onGone() else onError(e.message)
        }
    }
}

private val ItemTitle = Color(0xFFFFFFFF)
private val ItemMeta = Color(0xFFC3CAD0)

fun ScalingLazyListScope.itemCards(list: List<Item>, area: String, showFeed: Boolean, onOpen: (Item) -> Unit) {
    items(list, key = { it.id }) { x ->
        val dim = x.read && area == "unread"
        Card(
            onClick = { onOpen(x) },
            contentColor = ItemTitle,
            modifier = Modifier.fillMaxWidth().alpha(if (dim) 0.5f else 1f),
        ) {
            Text(x.title, style = MaterialTheme.typography.button, color = ItemTitle, maxLines = 4, overflow = TextOverflow.Ellipsis)
            val meta = listOfNotNull(
                if (x.starred) "★" else null,
                if (showFeed && x.feed.isNotBlank()) x.feed else null,
                ago(x.time).ifBlank { null },
            ).joinToString(" · ")
            Text(meta, style = MaterialTheme.typography.caption2, color = ItemMeta, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
    }
}

/* ---------------- Übersicht ---------------- */

@Composable
fun AreaChip(text: String, selected: Boolean, onClick: () -> Unit) {
    CompactChip(
        onClick = onClick,
        label = { Text(text, maxLines = 1) },
        colors = if (selected) ChipDefaults.primaryChipColors() else ChipDefaults.secondaryChipColors(),
    )
}

@Composable
fun FeedsScreen(
    api: Api, store: Store, st: AppState, tick: Int, onGone: () -> Unit,
    onOpen: (Feed) -> Unit, onOpenItem: (Item) -> Unit, onMode: () -> Unit, onLogout: () -> Unit,
) {
    var error by remember { mutableStateOf<String?>(null) }
    var reload by remember { mutableIntStateOf(0) }
    var loading by remember { mutableStateOf(false) }
    val area = st.area
    val group = st.group
    val unread = area == "unread"
    val state = rememberScalingLazyListState()
    val listKey = "$area|$group"

    // Gruppen (Feeds/Rubriken) bzw. bei „Alle“ die Gesamtzahl laden
    LaunchedEffect(listKey, tick, reload) {
        loading = true
        try {
            val r = api.feeds(area, if (group == "folder") "folder" else "feed")
            st.feedLists = st.feedLists + (listKey to r)
            error = null
        } catch (e: ApiException) {
            if (e.deviceGone) onGone() else error = e.message
        } finally { loading = false }
    }
    val ctx = LocalContext.current
    LaunchedEffect(Unit) { Updater.check(ctx, api, store, manual = false) } // höchstens alle 12 Stunden
    if (group == "all") LoadItems(api, st, area, "all", tick, onGone) { error = it }
    val data = st.feedLists[listKey]
    val allItems = if (group == "all" && st.itemsKey == "$area|all") st.items else null

    Screen(state) {
        item {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(4.dp, Alignment.CenterHorizontally)) {
                AreaChip(t("Ungelesen", "Unread"), unread) { st.area = "unread"; store.area = "unread" }
                AreaChip(t("Favoriten", "Favorites"), !unread) { st.area = "fav"; store.area = "fav" }
            }
        }
        item {
            // Auswahlmenü: Alle / Rubriken / Feeds
            Chip(
                onClick = onMode,
                label = { Text(groupLabel(group, area) + "  ▾", maxLines = 1, overflow = TextOverflow.Ellipsis) },
                secondaryLabel = {
                    Text(
                        when {
                            data == null -> t("Ansicht wählen", "Choose view")
                            unread -> t("${data.total} ungelesen", "${data.total} unread")
                            else -> t("${data.total} Favoriten", "${data.total} favorites")
                        }
                    )
                },
                colors = ChipDefaults.secondaryChipColors(),
                modifier = Modifier.fillMaxWidth(),
            )
        }
        val err = error
        if (err != null) item { Info(err, MaterialTheme.colors.error) }
        UpdateState.available?.let { v ->
            item {
                Chip(
                    onClick = { if (!UpdateState.busy) st.scope.launch { Updater.install(ctx, store) } },
                    label = { Text(t("Update auf $v", "Update to $v"), maxLines = 1) },
                    secondaryLabel = { Text(UpdateState.status ?: t("Antippen zum Installieren", "Tap to install"), maxLines = 2) },
                    colors = ChipDefaults.primaryChipColors(),
                    modifier = Modifier.fillMaxWidth(),
                )
            }
        }

        if (group == "all") {
            if (allItems == null) {
                if (err == null) item { Loading() }
            } else {
                if (allItems.isEmpty()) item { Info(if (unread) t("Alles gelesen 🎉", "All caught up 🎉") else t("Keine Favoriten", "No favorites")) }
                itemCards(allItems, area, showFeed = true, onOpen = onOpenItem)
                if (unread && allItems.any { !it.read }) {
                    item {
                        ConfirmChip(t("Alle als gelesen", "Mark all as read"), t("Wirklich alle?", "Really all?")) {
                            st.scope.launch {
                                try { api.readAll(null); st.itemsNonce++; reload++ }
                                catch (e: ApiException) { if (e.deviceGone) onGone() else error = e.message }
                            }
                        }
                    }
                }
            }
        } else if (data == null) {
            if (err == null) item { Loading() }
        } else {
            if (data.feeds.isEmpty()) item { Info(if (unread) t("Alles gelesen 🎉", "All caught up 🎉") else t("Keine Favoriten", "No favorites")) }
            items(data.feeds, key = { it.id }) { f ->
                Chip(
                    onClick = { onOpen(f) },
                    label = {
                        Text(f.title, maxLines = 2, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
                        Spacer(Modifier.width(6.dp))
                        Text("${f.count}", color = if (unread) Teal else Color(0xFFF2C94C), fontWeight = FontWeight.Bold)
                    },
                    colors = ChipDefaults.secondaryChipColors(),
                    modifier = Modifier.fillMaxWidth(),
                )
            }
            if (unread && data.total > 0) {
                item {
                    ConfirmChip(t("Alle als gelesen", "Mark all as read"), t("Wirklich alle?", "Really all?")) {
                        st.scope.launch {
                            try { api.readAll(null); st.itemsNonce++; reload++ }
                            catch (e: ApiException) { if (e.deviceGone) onGone() else error = e.message }
                        }
                    }
                }
            }
        }
        item {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.Center) {
                CompactChip(onClick = { st.itemsNonce++; reload++ }, label = { Text(if (loading) t("Lädt …", "Loading …") else t("Aktualisieren", "Refresh")) },
                    colors = ChipDefaults.secondaryChipColors())
            }
        }
        item { Spacer(Modifier.size(8.dp)) }
        item {
            // Sprache: Automatisch → Deutsch → English
            Chip(
                onClick = { val n = Lang.next(Lang.setting); Lang.setting = n; store.lang = n; st.itemsNonce++; reload++ },
                label = { Text(t("Sprache", "Language"), maxLines = 1) },
                secondaryLabel = { Text(Lang.label(Lang.setting), maxLines = 1) },
                colors = ChipDefaults.secondaryChipColors(),
                modifier = Modifier.fillMaxWidth(),
            )
        }
        item {
            // Favoriten: KI-Zusammenfassung beim Öffnen direkt anzeigen (an/aus)
            Chip(
                onClick = { val on = !WearPrefs.aiStarAuto; WearPrefs.aiStarAuto = on; store.aiStarAuto = on },
                label = { Text(t("KI bei Favoriten", "AI for favorites"), maxLines = 1) },
                secondaryLabel = { Text(if (WearPrefs.aiStarAuto) t("Direkt anzeigen", "Show right away") else t("Aus", "Off"), maxLines = 1) },
                colors = if (WearPrefs.aiStarAuto) ChipDefaults.primaryChipColors() else ChipDefaults.secondaryChipColors(),
                modifier = Modifier.fillMaxWidth(),
            )
        }
        item { ConfirmChip(t("Abmelden", "Sign out"), t("Uhr wirklich trennen?", "Really disconnect?")) { onLogout() } }
        item {
            // Version und manuelle Update-Prüfung
            Chip(
                onClick = { if (!UpdateState.busy) st.scope.launch { Updater.check(ctx, api, store, manual = true) } },
                label = { Text(t("Nach Update suchen", "Check for update"), maxLines = 1) },
                secondaryLabel = {
                    Text(if (UpdateState.available == null && UpdateState.status != null) UpdateState.status!!
                        else "Version ${Updater.installedVersion(ctx)}", maxLines = 2)
                },
                colors = ChipDefaults.secondaryChipColors(),
                modifier = Modifier.fillMaxWidth(),
            )
        }
    }
}

/* ---------------- Auswahl der Ansicht ---------------- */

@Composable
fun ModeScreen(st: AppState, onPick: (String) -> Unit) {
    val state = rememberScalingLazyListState()
    Screen(state) {
        item { ListHeader { Text(t("Anzeigen", "Show")) } }
        listOf("all", "folder", "feed").forEach { g ->
            item {
                Chip(
                    onClick = { onPick(g) },
                    label = { Text(groupLabel(g, st.area), maxLines = 1, overflow = TextOverflow.Ellipsis) },
                    colors = if (st.group == g) ChipDefaults.primaryChipColors() else ChipDefaults.secondaryChipColors(),
                    modifier = Modifier.fillMaxWidth(),
                )
            }
        }
    }
}

/* ---------------- Artikel eines Feeds bzw. einer Rubrik ---------------- */

@Composable
fun ItemsScreen(api: Api, st: AppState, tick: Int, onGone: () -> Unit, onBack: () -> Unit, onOpen: (Item) -> Unit) {
    val feed = st.feed ?: return
    val area = st.area
    val key = "$area|${feed.id}"
    var error by remember { mutableStateOf<String?>(null) }
    val state = rememberScalingLazyListState()
    LoadItems(api, st, area, feed.id, tick, onGone) { error = it }
    val list = if (st.itemsKey == key) st.items else null
    val multiFeed = !feed.id.startsWith("feed/")

    Screen(state) {
        item { ListHeader { Text(feed.title, maxLines = 2, overflow = TextOverflow.Ellipsis, textAlign = TextAlign.Center) } }
        val err = error
        if (err != null) item { Info(err, MaterialTheme.colors.error) }
        if (list == null) {
            if (err == null) item { Loading() }
        } else {
            if (list.isEmpty()) item { Info(if (area == "unread") t("Keine ungelesenen Artikel", "No unread articles") else t("Keine Favoriten", "No favorites")) }
            itemCards(list, area, showFeed = multiFeed, onOpen = onOpen)
            if (area == "unread" && list.any { !it.read }) {
                item {
                    ConfirmChip(t("Alle als gelesen", "Mark all as read"), t("Wirklich alle?", "Really all?")) {
                        st.scope.launch {
                            try { api.readAll(feed.id); st.items = null; st.itemsKey = ""; onBack() }
                            catch (e: ApiException) { if (e.deviceGone) onGone() else error = e.message }
                        }
                    }
                }
            }
        }
    }
}

/* ---------------- Einzelner Artikel: Kurztext, Favorit, KI ---------------- */

@Composable
fun ArticleScreen(api: Api, st: AppState, onGone: () -> Unit) {
    val id = st.itemId ?: return
    var art by remember(id) { mutableStateOf<Article?>(null) }
    var error by remember(id) { mutableStateOf<String?>(null) }
    var starred by remember(id) { mutableStateOf(false) }
    var ai by remember(id) { mutableStateOf<List<String>?>(null) }
    var aiBusy by remember(id) { mutableStateOf(false) }
    var aiError by remember(id) { mutableStateOf<String?>(null) }
    val state = rememberScalingLazyListState()

    LaunchedEffect(id) {
        try {
            val a = api.article(id)
            art = a; starred = a.starred
            // Favorit: KI-Zusammenfassung gleich anzeigen (meist schon im Hintergrund auf dem Server erstellt)
            if (a.starred && WearPrefs.aiStarAuto) {
                val cached = a.ai
                if (cached != null) ai = cached
                else if (a.aiAvailable) {
                    aiBusy = true
                    try { ai = api.aiSummary(id) }
                    catch (e: ApiException) { if (e.deviceGone) onGone() else aiError = e.message }
                    finally { aiBusy = false }
                }
            }
        } catch (e: ApiException) {
            if (e.deviceGone) onGone() else error = e.message
        }
    }

    Screen(state) {
        val a = art
        val err = error
        if (a == null) {
            if (err != null) item { Info(err, MaterialTheme.colors.error) } else item { Loading() }
            return@Screen
        }
        item {
            Text(a.title, modifier = Modifier.fillMaxWidth(), textAlign = TextAlign.Center,
                style = MaterialTheme.typography.title3)
        }
        item {
            Text(listOf(a.feed, ago(a.time)).filter { it.isNotBlank() }.joinToString(" · "),
                modifier = Modifier.fillMaxWidth(), textAlign = TextAlign.Center,
                style = MaterialTheme.typography.caption2, color = Muted)
        }
        item {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp, Alignment.CenterHorizontally)) {
                Button(
                    onClick = {
                        val on = !starred
                        starred = on; st.setStar(id, on)
                        st.scope.launch {
                            try { api.star(id, on) } catch (e: ApiException) { starred = !on; st.setStar(id, !on); if (e.deviceGone) onGone() }
                        }
                    },
                    colors = if (starred) ButtonDefaults.primaryButtonColors(backgroundColor = Color(0xFFF2C94C), contentColor = Color.Black)
                    else ButtonDefaults.secondaryButtonColors(),
                ) { Text(if (starred) "★" else "☆", fontSize = 22.sp) }
                if (a.aiAvailable || a.ai != null) {
                    Button(
                        onClick = {
                            if (ai != null || aiBusy) return@Button
                            val cached = a.ai
                            if (cached != null) { ai = cached; return@Button }
                            aiBusy = true; aiError = null
                            st.scope.launch {
                                try { ai = api.aiSummary(id) }
                                catch (e: ApiException) { if (e.deviceGone) onGone() else aiError = e.message }
                                finally { aiBusy = false }
                            }
                        },
                        colors = if (ai != null) ButtonDefaults.primaryButtonColors() else ButtonDefaults.secondaryButtonColors(),
                    ) { Text(t("KI", "AI"), fontWeight = FontWeight.Bold) }
                }
            }
        }
        if (aiBusy) item { Loading() }
        aiError?.let { m -> item { Info(m, MaterialTheme.colors.error) } }
        ai?.let { pts ->
            item {
                Column(
                    Modifier.fillMaxWidth()
                        .background(Color(0xFF12302B), RoundedCornerShape(16.dp))
                        .padding(horizontal = 12.dp, vertical = 10.dp),
                    verticalArrangement = Arrangement.spacedBy(4.dp),
                ) {
                    Text(t("KI-Zusammenfassung", "AI summary"), style = MaterialTheme.typography.caption2, color = Teal)
                    pts.forEach { p -> Text("• $p", style = MaterialTheme.typography.body2) }
                }
            }
        }
        val paras = a.text.split("\n\n").map { it.trim() }.filter { it.isNotEmpty() }
        if (paras.isEmpty()) item { Info(t("Der Feed liefert keinen Text – den Artikel im Reader öffnen.", "The feed provides no text – open the article in the reader.")) }
        items(paras) { p -> Text(p, style = MaterialTheme.typography.body2, modifier = Modifier.fillMaxWidth()) }
    }
}
