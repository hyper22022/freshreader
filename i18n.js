/*
 * FreshReader – Übersetzungen (Deutsch → Englisch)
 *
 * Die Oberfläche ist auf Deutsch geschrieben. Ist Englisch gewählt, übersetzt der Browser alle sichtbaren Texte
 * anhand dieser Tabelle (exakte Texte und Muster mit {} als Platzhalter). Der Server nutzt dieselbe Tabelle für
 * Fehlermeldungen an Uhr, Android- und Windows-App.
 *
 * Neue Texte: deutschen Text als Schlüssel, englische Übersetzung als Wert eintragen. Platzhalter {} werden der Reihe
 * nach übernommen; mit {1}, {2} … lässt sich die Reihenfolge ändern.
 */
(function (root) {
  'use strict';

  const EN = {
    /* ---------- Allgemein ---------- */
    'Einstellungen': 'Settings',
    'Abbrechen': 'Cancel',
    'Hinzufügen': 'Add',
    'Speichern': 'Save',
    'Schließen': 'Close',
    'Löschen': 'Delete',
    'Löschen …': 'Delete …',
    'Entfernen': 'Remove',
    'Kopieren': 'Copy',
    'Kopiert': 'Copied',
    'Fertig': 'Done',
    'Zurück': 'Back',
    'Öffnen': 'Open',
    'Neu': 'New',
    'Aktiv': 'Active',
    'Status': 'Status',
    'Version': 'Version',
    'Version {}': 'Version {}',
    'Lädt …': 'Loading …',
    'Bitte warten …': 'Please wait …',
    'Unbekannter Fehler': 'Unknown error',
    'Fehler {}': 'Error {}',
    'Fehler: {}': 'Error: {}',
    'Ja': 'Yes',
    'Nein': 'No',
    'Aus': 'Off',
    'An': 'On',
    'aus': 'off',
    'Menü': 'Menu',
    'Desktop': 'Desktop',
    'Smartphone/Tablet': 'Phone/tablet',
    'Admin': 'Admin',
    'Administrator': 'Administrator',
    '(Administrator)': '(administrator)',
    '(du)': '(you)',
    '(Standard)': '(default)',
    '– keine –': '– none –',
    'Sprache': 'Language',
    'Sprache / Language': 'Language / Sprache',
    'Automatisch (Gerätesprache)': 'Automatic (device language)',
    'Deutsch': 'Deutsch',
    'English': 'English',

    /* ---------- Kopfleiste, Seitenleiste ---------- */
    'Bilder ein/aus': 'Images on/off',
    'Feedtext in der Übersicht ein/aus': 'Feed text in overview on/off',
    'Schrift kleiner': 'Smaller text',
    'Schrift größer': 'Larger text',
    'Übersicht: Rubriken nebeneinander (Taste 1)': 'Overview: categories side by side (key 1)',
    'Übersicht: Feeds nebeneinander (Taste 2)': 'Overview: feeds side by side (key 2)',
    'Aktualisieren (r)': 'Refresh (r)',
    'Aktualisieren': 'Refresh',
    'Aktualisiert': 'Refreshed',
    'Feed hinzufügen': 'Add feed',
    'Breite ziehen · Doppelklick: zurücksetzen': 'Drag to resize · double-click: reset',
    'Zum vorherigen Feed': 'Previous feed',
    'Vorheriger Feed': 'Previous feed',
    'Zum nächsten Feed': 'Next feed',
    'Nächster Feed': 'Next feed',
    'Alle in dieser Ansicht als gelesen markieren': 'Mark all in this view as read',
    'Alle als gelesen markieren': 'Mark all as read',
    'Feedliste und Artikel tauschen': 'Swap feed list and article',
    'Seitenleiste öffnen': 'Open sidebar',
    'Ungelesen': 'Unread',
    'Favoriten': 'Favorites',
    'Alle gelesen': 'All read',
    'Alle Feeds': 'All feeds',
    'Labels': 'Labels',
    'Label': 'Label',
    'Rubrik': 'Category',
    'Rubriken': 'Categories',
    'Feed': 'Feed',
    'Feeds': 'Feeds',
    'Sonstige': 'Other',
    'Unkategorisiert': 'Uncategorized',
    'Unbekannter Feed': 'Unknown feed',
    'Ohne Rubrik': 'No category',
    'Neues Label anlegen': 'Create new label',
    'Neues Label anlegen …': 'Create new label …',
    'Noch keine Labels – mit + anlegen.': 'No labels yet – create one with +.',
    'Noch keine Favoriten.': 'No favorites yet.',
    'Alles gelesen.': 'All caught up.',
    'Keine Abonnements gefunden.': 'No subscriptions found.',
    'Ein-/Ausklappen': 'Collapse/expand',
    'Alle Feeds einklappen': 'Collapse all feeds',
    'Alle ausklappen': 'Expand all',
    'Abmelden': 'Sign out',
    'Angemeldet als': 'Signed in as',

    /* ---------- Anmeldung ohne Server (klassischer Modus) ---------- */
    'FreshReader': 'FreshReader',
    'Verbindung zu deiner FreshRSS-Instanz über die Google-Reader-API.': 'Connect to your FreshRSS instance via the Google Reader API.',
    'API-URL': 'API URL',
    'FreshRSS-URL,': 'FreshRSS URL,',
    'oder': 'or',
    '(gleiche Domain)': '(same domain)',
    'Benutzername': 'User name',
    'API-Passwort': 'API password',
    'In FreshRSS unter Einstellungen → Profil → „API-Passwort“ festlegen.': 'Set it in FreshRSS under Settings → Profile → "API password".',
    'Anmelden': 'Sign in',
    'Verbinde …': 'Connecting …',
    'Benutzername oder API-Passwort falsch (oder API-Zugriff in FreshRSS deaktiviert).': 'Wrong user name or API password (or API access disabled in FreshRSS).',
    'Server nicht erreichbar oder Anfrage durch CORS blockiert. Siehe README → „Verbindung“.': 'Server unreachable or request blocked by CORS.',
    'Sitzung abgelaufen – bitte neu anmelden.': 'Session expired – please sign in again.',
    'Kein FreshRSS-Konto verbunden.': 'No FreshRSS account connected.',
    'Serverfehler {} ({})': 'Server error {} ({})',
    'Unerwartete Antwort vom Server.': 'Unexpected response from the server.',

    /* ---------- Feed hinzufügen ---------- */
    'Feed- oder Website-URL': 'Feed or website URL',
    'Kategorie': 'Category',
    'Feed konnte nicht hinzugefügt werden.': 'Could not add the feed.',
    'Feed hinzugefügt': 'Feed added',

    /* ---------- Artikelliste ---------- */
    'Nur ungelesene Artikel anzeigen': 'Show unread articles only',
    'Nur ungelesene': 'Unread only',
    'nur ungelesene': 'unread only',
    'Alle': 'All',
    'alle Artikel': 'all articles',
    'Für diese Ansicht gespeichert – klicken, um wieder den Standard zu verwenden': 'Saved for this view – click to use the default again',
    'Aktuellen Filter („': 'Save current filter ("',
    '“) für diese Ansicht speichern': '") for this view',
    'Ansicht gespeichert': 'View saved',
    'Speichere Ansicht': 'Save view',
    'ungelesenen Artikeln': 'unread articles',
    'Zum vorherigen Feed mit {} springen': 'Jump to previous feed with {}',
    'Zum nächsten Feed mit {} springen': 'Jump to next feed with {}',
    'Keine Favoriten in dieser Rubrik.': 'No favorites in this category.',
    'Alles gelesen – keine ungelesenen Artikel.': 'All caught up – no unread articles.',
    'Keine Artikel.': 'No articles.',
    'Keine Artikel': 'No articles',
    '(ohne Titel)': '(untitled)',
    '· nach Rubrik und Feed gruppiert': '· grouped by category and feed',
    'nach Rubrik und Feed gruppiert': 'grouped by category and feed',
    'gelesen/ungelesen': 'read/unread',
    'aktualisieren': 'refresh',
    'Rubrik öffnen': 'Open category',
    'Feed öffnen': 'Open feed',
    '· Label': '· label',
    '· Rubrik': '· category',
    'Kein weiterer Feed mit neuen Artikeln': 'No further feed with new articles',
    'Kein vorheriger Feed mit neuen Artikeln': 'No previous feed with new articles',
    'gerade eben': 'just now',
    'vor {} Min.': '{} min ago',
    'vor {} Std.': '{} h ago',
    'vor {} Tag': '{} day ago',
    'vor {} Tagen': '{} days ago',
    'gestern': 'yesterday',
    '{} ungelesen': '{} unread',
    '{} Favoriten': '{} favorites',
    '{} Artikel': '{} articles',
    '{} Feed': '{} feed',
    '{} Feeds': '{} feeds',
    '{} Rubrik': '{} category',
    '{} Rubriken': '{} categories',

    /* ---------- Leseansicht ---------- */
    'Wähle einen Artikel aus': 'Select an article',
    'Originalquelle öffnen': 'Open original',
    '{} Originalquelle öffnen': '{} Open original',
    'Originalquelle {} öffnen': 'Open original {}',
    'Originalquelle {} öffnen{}': 'Open original {}{}',
    'Originalquelle öffnen (gedrückt halten: Browser-Menü)': 'Open original (long press: browser menu)',
    'Originalquelle {} öffnen (Standard aus den Einstellungen; Rechtsklick auf den Artikel: alle Varianten)': 'Open original {} (default from settings; right-click the article for all options)',
    'Original': 'Original',
    'Original öffnen': 'Open original',
    'Favorisiert': 'Favorited',
    'Favorit': 'Favorite',
    'Gelesen': 'Read',
    'Teilen': 'Share',
    'Teilen …': 'Share …',
    'Link kopieren': 'Copy link',
    'Link kopieren (c)': 'Copy link (c)',
    'Link kopiert': 'Link copied',
    'Favorit (s)': 'Favorite (s)',
    'Gelesen/Ungelesen (m)': 'Read/unread (m)',
    'Labels setzen (t)': 'Set labels (t)',
    'Volltext für diesen Feed ein/aus (f)': 'Full text for this feed on/off (f)',
    'Volltext': 'Full text',
    'Kein Inhalt im Feed – öffne die Originalquelle.': 'No content in the feed – open the original.',
    'Volltext wird geladen …': 'Loading full text …',
    '{} Volltext wird geladen …': '{} Loading full text …',
    'Volltext nicht verfügbar: {}': 'Full text not available: {}',
    'Volltext für „{}“ aktiviert': 'Full text enabled for "{}"',
    'Volltext für „{}“ deaktiviert': 'Full text disabled for "{}"',
    'Volltext für „{}“ ausschalten': 'Turn off full text for "{}"',
    'Volltext für „{}“ einschalten': 'Turn on full text for "{}"',
    'kein Originallink vorhanden.': 'no original link available.',
    'Server nicht erreichbar.': 'Server unreachable.',
    'Anmeldung abgelaufen – bitte neu anmelden.': 'Sign-in expired – please sign in again.',
    'benötigt den FreshReader-Server (server.js bzw. Docker).': 'requires the FreshReader server (server.js or Docker).',
    'Originalseite lieferte HTTP {}.': 'Original page returned HTTP {}.',
    'kein Artikeltext erkannt (evtl. Paywall oder Login nötig).': 'no article text found (paywall or login required?).',
    'Eingebetteten Inhalt öffnen': 'Open embedded content',
    '(Standard, Taste v)': '(default, key v)',

    /* ---------- KI ---------- */
    'KI': 'AI',
    'KI-Zusammenfassung': 'AI summary',
    'KI-Kurzzusammenfassung mit Google Gemini (z)': 'AI short summary (z)',
    'KI-Kurzzusammenfassung (z)': 'AI short summary (z)',
    'KI-Zusammenfassung gibt es nur mit Benutzerverwaltung (server.js).': 'AI summaries require the FreshReader server (server.js).',
    'Bitte zuerst unter „Konto & Sicherheit“ Gemini oder ein lokales Modell einrichten.': 'Please set up Gemini or a local model under "Account & security" first.',
    'Ausblenden': 'Hide',
    'Erstellt {}': 'Created {}',
    'Automatisch erstellt – kann Fehler enthalten.': 'Generated automatically – may contain errors.',
    'Neu erstellen': 'Regenerate',
    '{} (lokal)': '{} (local)',
    'Zusammenfassung wird geladen …': 'Loading summary …',
    'Zusammenfassung wird erstellt …': 'Creating summary …',

    /* ---------- Labels ---------- */
    'Label suchen oder neues anlegen …': 'Search label or create new …',
    'Neues Label: Namen eintippen und': 'New label: type a name and press',
    'drücken': ' ',
    '„{}“ anlegen': 'Create "{}"',
    '{}„{}“ anlegen': '{}Create "{}"',
    'Noch keine Labels – Namen eingeben und Enter drücken.': 'No labels yet – type a name and press Enter.',
    'Name des neuen Labels:': 'Name of the new label:',
    'Label „{}“ gibt es schon': 'Label "{}" already exists',
    'Label „{}“ angelegt – über das Label-Symbol am Artikel zuweisen': 'Label "{}" created – assign it via the label icon on an article',
    'Neuer Name für das Label:': 'New name for the label:',
    'Label umbenannt in „{}“': 'Label renamed to "{}"',
    'Label „{}“ löschen? Die Artikel selbst bleiben erhalten, nur das Label wird entfernt.': 'Delete label "{}"? The articles are kept, only the label is removed.',
    'Label „{}“ gelöscht': 'Label "{}" deleted',
    'Label „{}“ gesetzt': 'Label "{}" set',
    'Label „{}“ entfernt': 'Label "{}" removed',
    'Labels …': 'Labels …',
    'Umbenennen …': 'Rename …',
    'Labels öffnen': 'Open labels',

    /* ---------- Kontextmenüs ---------- */
    'Als gelesen markieren': 'Mark as read',
    'Als ungelesen markieren': 'Mark as unread',
    'Aus Favoriten entfernen': 'Remove from favorites',
    'Zu Favoriten hinzufügen': 'Add to favorites',
    'Zu Favoriten hinzugefügt': 'Added to favorites',
    'Aus Favoriten entfernt': 'Removed from favorites',
    'Alle darüber als gelesen markieren': 'Mark all above as read',
    'Alle darunter als gelesen markieren': 'Mark all below as read',
    'Alle in dieser Liste als gelesen markieren': 'Mark all in this list as read',
    'Rubrik (gilt auch für ihre Feeds)': 'Category (also applies to its feeds)',
    'Standardansicht für diese {}': 'Default view for this {}',
    'Standardansicht für diese Rubrik (gilt auch für ihre Feeds)': 'Default view for this category (also applies to its feeds)',
    'Standardansicht für diese Label': 'Default view for this label',
    'Standardansicht für diese Feed': 'Default view for this feed',
    'Nur ungelesene anzeigen': 'Show unread only',
    'Alle anzeigen': 'Show all',
    'Auf Standard zurücksetzen': 'Reset to default',
    'Volltext für diesen Feed ausschalten': 'Turn off full text for this feed',
    'Volltext für diesen Feed einschalten': 'Turn on full text for this feed',
    'Website im Hintergrund öffnen': 'Open website in background',
    'Feed-Adresse kopieren': 'Copy feed address',
    'Nichts zu markieren': 'Nothing to mark',
    '{} Artikel als gelesen markiert': '{} articles marked as read',
    '„{}“ als gelesen markieren': 'Mark "{}" as read',
    'Alle Artikel in „{}“ als gelesen markieren?': 'Mark all articles in "{}" as read?',
    '„{}“ als gelesen markiert': '"{}" marked as read',
    'Gespeicherte Ansicht entfernt – Standard wird verwendet': 'Saved view removed – using the default',
    '„{}“ zeigt jetzt immer: {}': '"{}" now always shows: {}',

    /* ---------- Wischgesten / Aktionen ---------- */
    'Keine Aktion': 'No action',
    'Favorit umschalten': 'Toggle favorite',
    'Favorit entfernen': 'Remove favorite',
    'Gelesen/Ungelesen umschalten': 'Toggle read/unread',
    'Originalquelle öffnen (Standard aus Einstellungen)': 'Open original (default from settings)',
    'Originalquelle im Hintergrund-Tab': 'Original in background tab',
    'Originalquelle im Vordergrund-Tab': 'Original in foreground tab',
    'Originalquelle in neuem Fenster': 'Original in new window',
    'Volltext für den Feed umschalten': 'Toggle full text for the feed',
    'im Hintergrund-Tab': 'in background tab',
    'im Vordergrund-Tab': 'in foreground tab',
    'in neuem Fenster': 'in new window',
    'Hintergrund': 'Background',
    'Vordergrund': 'Foreground',
    'Fenster': 'Window',
    'Wie Artikelliste': 'Same as article list',

    /* ---------- Übersicht (Board) ---------- */
    'Übersicht': 'Overview',
    'Übersicht: eine Spalte pro Rubrik, Feeds darin gruppiert (Taste 1)': 'Overview: one column per category, feeds grouped inside (key 1)',
    'Übersicht: eine Spalte pro Feed, nebeneinander (Taste 2)': 'Overview: one column per feed, side by side (key 2)',
    'Übersicht schließen': 'Close overview',
    'Übersicht anzeigen (1 = Rubriken, 2 = Feeds)': 'Show overview (1 = categories, 2 = feeds)',
    'Feed öffnen': 'Open feed',
    '{} öffnen': 'Open {}',
    '{} öffnen {}': 'Open {} {}',
    'Spaltenbreite ziehen (gilt für alle Spalten) · Doppelklick: zurücksetzen': 'Drag column width (applies to all columns) · double-click: reset',
    'Seitlich scrollen': 'Scroll sideways',

    /* ---------- Einstellungen: Lesen ---------- */
    'Lesen': 'Reading',
    'Artikel beim Öffnen als gelesen markieren': 'Mark articles as read when opened',
    'Bei „Alle gelesen“ nachfragen': 'Confirm "Mark all as read"',
    'Beim Scrollen als gelesen markieren': 'Mark as read on scroll',
    'Ein Artikel wird gelesen, sobald du ihn in der Liste oben herausgescrollt hast.': 'An article is marked as read once you scroll it out of the top of the list.',
    'Beim Öffnen der Originalquelle als gelesen markieren': 'Mark as read when opening the original',
    'Originalquelle standardmäßig öffnen als': 'Open the original by default in',
    'Hintergrund-Tab': 'Background tab',
    'Vordergrund-Tab': 'Foreground tab',
    'Neues Fenster': 'New window',
    'In der App: Originalquelle': 'In the app: original source',
    'im Standardbrowser öffnen (normaler Tab mit Add-ons)': 'open in the default browser (normal tab with add-ons)',
    'in der App öffnen (Zurück führt wieder zum Feed)': 'open in the app (Back returns to the feed)',
    'in der App öffnen (neue App-Version nötig)': 'open in the app (new app version required)',
    'Standardbrowser: neuer Tab z. B. in Firefox mit uBlock Origin. In der App: Seite öffnet sich direkt hier (ohne Browser-Add-ons), oben „Browser“ öffnet sie doch noch im Standardbrowser.': 'Default browser: new tab, e.g. in Firefox with uBlock Origin. In the app: the page opens right here (without browser add-ons); "Browser" at the top still opens it in the default browser.',
    'Auf dem Smartphone / Tablet: Originalquelle': 'On phone / tablet: original source',
    'im Browser öffnen (zurück mit der Zurück-Geste)': 'open in the browser (return with the back gesture)',
    'Teilen-Menü öffnen (z. B. an Firefox/Edge senden)': 'open the share menu (e.g. send to Firefox/Edge)',
    'nur Link kopieren': 'copy link only',
    'Hintergrund-Tabs erlaubt Android Webseiten nicht. Alternative: Original-Symbol': 'Android doesn\'t allow background tabs for websites. Alternative: long-press the original icon',
    'gedrückt halten': ' ',
    '→ „In neuem Tab öffnen“ (öffnet im Browser im Hintergrund). Teilen benötigt HTTPS.': '→ "Open in new tab" (opens in the browser in the background). Sharing requires HTTPS.',
    'Gilt für Taste': 'Applies to key',
    ', das Original-Symbol in Liste und Übersicht, den Titel-Link, „Originalquelle öffnen“ unter dem Artikel und die Wischgeste „Standard“. In der Artikelleiste und im Rechtsklick-Menü stehen immer alle drei Varianten zur Auswahl.': ', the original icon in list and overview, the title link, "Open original" below the article and the "default" swipe gesture. The article toolbar and the context menu always offer all three options.',

    /* ---------- Einstellungen: App ---------- */
    'App': 'App',
    'Server:': 'Server:',
    'Server-Adresse ändern': 'Change server address',
    'Nach App-Update suchen': 'Check for app update',
    'Ungelesen-Zähler am App-Symbol anzeigen': 'Show unread count on the app icon',
    'Im Hintergrund aktualisieren': 'Refresh in background',
    'alle 5 Minuten': 'every 5 minutes',
    'alle 10 Minuten': 'every 10 minutes',
    'alle 15 Minuten': 'every 15 minutes',
    'alle 30 Minuten': 'every 30 minutes',
    'alle 45 Minuten': 'every 45 minutes',
    'jede Stunde': 'every hour',
    'alle 2 Stunden': 'every 2 hours',
    'alle 4 Stunden': 'every 4 hours',
    'Gilt nur für dieses Gerät. Die App holt im eingestellten Abstand die Zahl der ungelesenen Artikel vom Server, auch wenn sie geschlossen ist. Angezeigt wird sie als stille Benachrichtigung, daraus bildet Android die Zahl am App-Symbol. Im Energiesparmodus kann Android die Abfrage verzögern.': 'Applies to this device only. At the chosen interval the app fetches the number of unread articles from the server, even when it is closed. It is shown as a silent notification, which Android turns into the number on the app icon. In battery saver mode Android may delay the refresh.',
    'Dafür ist die neue App-Version nötig.': 'This requires the new app version.',
    'Windows-App': 'Windows app',
    'Originalartikel und Links öffnen in der Windows-App immer im Standardbrowser (z. B. Firefox mit uBlock Origin).': 'In the Windows app, original articles and links always open in the default browser (e.g. Firefox with uBlock Origin).',
    'Autostart, Tastenkürzel, Server-Adresse und Updates': 'Autostart, hotkey, server address and updates',
    'App-Einstellungen öffnen': 'Open app settings',

    /* ---------- Einstellungen: Darstellung ---------- */
    'Darstellung': 'Appearance',
    'Farbschema (gilt für dieses Gerät:': 'Color scheme (applies to this device:',
    'Wie System (dunkel: AMOLED auf Smartphone/Tablet, Dunkel am Desktop)': 'Follow system (dark: AMOLED on phone/tablet, Dark on desktop)',
    'Dunkel': 'Dark',
    'AMOLED (echtes Schwarz – spart Akku auf OLED-Displays)': 'AMOLED (true black – saves battery on OLED displays)',
    'Hell': 'Light',
    'Aufgeklapptes Foldable / Tablet (App und PWA)': 'Unfolded foldable / tablet (app and PWA)',
    'Knöpfe und Seitenleiste folgen der Feedliste (links oder rechts)': 'Buttons and sidebar follow the feed list (left or right)',
    'Geteilt: Artikel links, Feedliste rechts': 'Split: article left, feed list right',
    'Geteilt: Feedliste links, Artikel rechts': 'Split: feed list left, article right',
    'Nicht teilen (wie auf dem Smartphone)': 'No split (like on a phone)',
    'Vorschaubilder anzeigen': 'Show thumbnails',
    'Feedtext in der Übersicht ausblenden (nur Überschrift)': 'Hide feed text in the overview (headline only)',
    'Knopf „Alle gelesen“ und „Ziehen zum Aktualisieren“ auch im Browser (nicht nur in der App)': '"All read" button and "pull to refresh" in the browser too (not just in the app)',
    'Seitenleiste: nur Feeds mit ungelesenen Artikeln anzeigen': 'Sidebar: show only feeds with unread articles',
    'Vollständig gelesene Feeds und Rubriken werden ausgeblendet und erscheinen wieder, sobald es Neues gibt.': 'Fully read feeds and categories are hidden and reappear as soon as there is something new.',
    '„Alle Feeds“ und „Ungelesen“ nach Feed gruppieren (ein-/ausklappbar)': 'Group "All feeds" and "Unread" by feed (collapsible)',
    'Volltext standardmäßig für alle Feeds verwenden': 'Use full text for all feeds by default',
    'Einzelne Feeds lassen sich weiterhin über „Volltext“ oder per Rechtsklick ein- und ausschalten.': 'Individual feeds can still be switched on and off via "Full text" or by right-clicking.',
    'Die Sprache gilt für dein Konto auf allen Geräten.': 'The language applies to your account on all devices.',

    /* ---------- Einstellungen: KI ---------- */
    'Automatisch zusammenfassen': 'Summarize automatically',
    'Sprache der Zusammenfassung': 'Summary language',
    'Wie die Oberfläche': 'Same as the interface',
    'Immer Deutsch': 'Always German',
    'Immer Englisch': 'Always English',
    'Sprache des Artikels': 'Language of the article',
    'Neue Favoriten sofort im Hintergrund zusammenfassen': 'Summarize new favorites right away in the background',
    'Beim Favorisieren (auch auf der Uhr) erstellt der Server die Zusammenfassung schon vorab – beim Öffnen ist sie dann sofort da.': 'When you favorite an article (also on the watch), the server creates the summary in advance – it is ready instantly when you open it.',
    'Aus – nur auf Knopfdruck': 'Off – only on request',
    'Nur für ausgewählte Feeds (Liste unten)': 'Only for selected feeds (list below)',
    'Alle Artikel beim Öffnen': 'All articles when opened',
    'Nur Favoriten (beim Öffnen und beim Favorisieren)': 'Favorites only (when opened and when favorited)',
    'Jede neue Zusammenfassung ist eine Anfrage an die KI (Gemini gratis: ca. 500 pro Tag mit Flash-Lite; lokal: unbegrenzt, braucht aber einige Sekunden). Bereits erstellte Zusammenfassungen werden wiederverwendet.': 'Every new summary is a request to the AI (Gemini free tier: about 500 per day with Flash-Lite; local: unlimited, but takes a few seconds). Existing summaries are reused.',
    'lokales Modell': 'local model',
    'Google Gemini': 'Google Gemini',
    'Aktiv: {} ({}) – ändern unter „Konto & Sicherheit“.': 'Active: {} ({}) – change under "Account & security".',
    'Noch keine KI eingerichtet – unter „Konto & Sicherheit“ Gemini oder ein lokales Modell eintragen.': 'No AI set up yet – add Gemini or a local model under "Account & security".',
    'Keine Feeds gefunden.': 'No feeds found.',

    /* ---------- Einstellungen: Wischgesten, Tastenkürzel ---------- */
    'Wischgesten': 'Swipe gestures',
    'Wischgesten aktivieren': 'Enable swipe gestures',
    'Im geöffneten Artikel seitlich wischen: nach links nächster, nach rechts vorheriger Artikel (App/Touch)': 'Swipe sideways in an open article: left for next, right for previous article (app/touch)',
    'Kein weiterer Artikel': 'No further article',
    'Kein vorheriger Artikel': 'No previous article',
    'Weitere Artikel werden geladen …': 'Loading more articles …',
    'Auch mit der Maus ziehen (gedrückt halten und zur Seite ziehen)': 'Also drag with the mouse (hold and drag sideways)',
    '← nach links': '← left',
    'nach rechts →': 'right →',
    'Artikelliste': 'Article list',
    'Artikelliste links': 'Article list left',
    'Artikelliste rechts': 'Article list right',
    'Übersicht Rubriken (1)': 'Overview categories (1)',
    'Übersicht Feeds (2)': 'Overview feeds (2)',
    'Übersicht Rubriken': 'Overview categories',
    'Übersicht Feeds': 'Overview feeds',
    'Übersicht Rubriken links': 'Overview categories left',
    'Übersicht Rubriken rechts': 'Overview categories right',
    'Übersicht Feeds links': 'Overview feeds left',
    'Übersicht Feeds rechts': 'Overview feeds right',
    'Tastenkürzel': 'Keyboard shortcuts',
    'nächster/vorheriger': 'next/previous',
    'Volltext (Feed)': 'Full text (feed)',
    'Originalquelle (Hintergrund)': 'Original (background)',
    'Übersicht scrollen': 'Scroll overview',
    'Rechtsklick: Artikel-/Feed-Menü (Umschalt+Rechtsklick: Browser-Menü)': 'Right-click: article/feed menu (Shift+right-click: browser menu)',
    'Einstellungen konnten nicht geöffnet werden: {}': 'Could not open settings: {}',

    /* ---------- Konto & Anmeldung (account.js) ---------- */
    'Ersteinrichtung:': 'Initial setup:',
    'Lege das Administrator-Konto an. Weitere Benutzer legst du danach in der Benutzerverwaltung an.': 'Create the administrator account. You can add more users afterwards in the user management.',
    'Passwort': 'Password',
    'Mindestens 10 Zeichen.': 'At least 10 characters.',
    'Passwort wiederholen': 'Repeat password',
    'Administrator anlegen': 'Create administrator',
    'Die Passwörter stimmen nicht überein.': 'The passwords don\'t match.',
    'Melde dich mit deinem FreshReader-Konto an.': 'Sign in with your FreshReader account.',
    'Zwei-Faktor-Anmeldung:': 'Two-factor authentication:',
    'Gib den 6-stelligen Code aus deiner Authenticator-App ein.': 'Enter the 6-digit code from your authenticator app.',
    'Code': 'Code',
    'Kein Zugriff aufs Handy? Einen Wiederherstellungscode (xxxx-xxxx) eingeben.': 'No access to your phone? Enter a recovery code (xxxx-xxxx).',
    'Bestätigen': 'Confirm',
    'Zurück zur Anmeldung': 'Back to sign-in',
    'Bitte ändere dein Startpasswort,': 'Please change your initial password,',
    'Passwort ändern': 'Change password',
    'Aktuelles Passwort': 'Current password',
    'Neues Passwort': 'New password',
    'Neues Passwort wiederholen': 'Repeat new password',
    'Neues Passwort (mind. 10 Zeichen)': 'New password (min. 10 characters)',
    'Passwort speichern': 'Save password',
    'Die neuen Passwörter stimmen nicht überein.': 'The new passwords don\'t match.',
    'Passwort geändert': 'Password changed',
    'Hallo': 'Hello',
    '! Verbinde jetzt dein FreshRSS-Konto. In FreshRSS unter': '! Now connect your FreshRSS account. In FreshRSS, under',
    'Einstellungen → Profil': 'Settings → Profile',
    'ein API-Passwort': 'set an API password',
    'festlegen und hier eintragen.': 'and enter it here.',
    'FreshRSS-Adresse': 'FreshRSS address',
    'Adresse von FreshRSS –': 'Address of FreshRSS –',
    'wird automatisch ergänzt.': 'is added automatically.',
    'FreshRSS-Benutzername': 'FreshRSS user name',
    'Das API-Passwort wird nicht gespeichert – nur ein verschlüsseltes Zugriffstoken.': 'The API password is not stored – only an encrypted access token.',
    'Verbinden': 'Connect',
    'FreshRSS verbunden': 'FreshRSS connected',
    'FreshRSS hat die Anmeldung abgelehnt (API-Passwort geändert?). Bitte neu verbinden.': 'FreshRSS rejected the sign-in (API password changed?). Please reconnect.',
    'Benutzerverwaltung': 'User management',
    'Konto & Sicherheit': 'Account & security',
    'Konto': 'Account',
    'Benutzer': 'User',
    'FreshRSS: {}': 'FreshRSS: {}',
    'Andere angemeldete Geräte werden dabei abgemeldet.': 'Other signed-in devices will be signed out.',
    'Auf allen anderen Geräten abmelden': 'Sign out on all other devices',
    'Andere Geräte abgemeldet': 'Other devices signed out',
    'Zwei-Faktor-Anmeldung (TOTP)': 'Two-factor authentication (TOTP)',
    'Aktueller 6-stelliger Code': 'Current 6-digit code',
    '{} Wiederherstellungscodes übrig': '{} recovery codes left',
    'Neue Wiederherstellungscodes erzeugen': 'Generate new recovery codes',
    'Neue Codes erzeugen': 'Generate new codes',
    'Die alten Codes werden ungültig.': 'The old codes become invalid.',
    'Nicht aktiv': 'Not active',
    'Mit 2FA brauchst du beim Anmelden zusätzlich einen Code aus einer Authenticator-App (z. B. Aegis, 2FAS, Google oder Microsoft Authenticator).': 'With 2FA you also need a code from an authenticator app when signing in (e.g. Aegis, 2FAS, Google or Microsoft Authenticator).',
    '2FA einrichten': 'Set up 2FA',
    '2FA deaktivieren': 'Disable 2FA',
    'Authenticator-App öffnen und den QR-Code scannen.': 'Open your authenticator app and scan the QR code.',
    'Oder den Schlüssel manuell eingeben:': 'Or enter the key manually:',
    'Den angezeigten 6-stelligen Code eingeben:': 'Enter the 6-digit code shown:',
    'Aktivieren': 'Activate',
    '2FA ist jetzt aktiv': '2FA is now active',
    '2FA wirklich deaktivieren?': 'Really disable 2FA?',
    '2FA deaktiviert': '2FA disabled',
    'Deine Wiederherstellungscodes': 'Your recovery codes',
    'Jetzt sicher aufbewahren (z. B. im Passwort-Manager). Jeder Code funktioniert einmal, falls du keinen Zugriff auf dein Handy hast. Sie werden nur jetzt angezeigt.': 'Store them safely now (e.g. in your password manager). Each code works once if you have no access to your phone. They are shown only now.',
    'Als Datei speichern': 'Save as file',
    'Codes kopiert': 'Codes copied',
    'Schlüssel kopiert': 'Key copied',
    'FreshRSS-Verbindung': 'FreshRSS connection',
    'Verbindung ändern': 'Change connection',
    'FreshRSS-Verbindung trennen': 'Disconnect FreshRSS',
    'FreshRSS-Verbindung wirklich trennen?': 'Really disconnect FreshRSS?',
    'Uhr verbinden (Wear OS)': 'Connect watch (Wear OS)',
    'In der FreshReader-App auf der Uhr „Verbinden“ wählen und den angezeigten Code hier eingeben.': 'In the FreshReader app on the watch, choose "Connect" and enter the code shown here.',
    'Verbundene Geräte werden geladen …': 'Loading connected devices …',
    'Noch keine Uhr verbunden.': 'No watch connected yet.',
    'Geräte konnten nicht geladen werden: {}': 'Could not load devices: {}',
    'verbunden {} · zuletzt {}': 'connected {} · last seen {}',
    '„{}“ wirklich trennen? Die Uhr muss danach neu verbunden werden.': 'Really disconnect "{}"? The watch will have to be connected again.',
    'Gerät getrennt': 'Device disconnected',
    '„{}“ verbunden – die Uhr lädt jetzt deine Feeds.': '"{}" connected – the watch is now loading your feeds.',
    'Lokales Modell': 'Local model',
    'Keine KI eingerichtet': 'No AI set up',
    'Gemini': 'Gemini',
    'Zu Gemini wechseln': 'Switch to Gemini',
    'Zu lokalem Modell wechseln': 'Switch to local model',
    'Verbunden': 'Connected',
    'Schlüssel {} · {}': 'Key {} · {}',
    'Kein Schlüssel': 'No key',
    'Kostenlosen Schlüssel erstellen:': 'Create a free key:',
    '→ „Create API key“. Der Schlüssel wird verschlüsselt auf dem Server gespeichert und nie an den Browser zurückgegeben. Hinweis: Im Gratis-Tarif darf Google die gesendeten Artikeltexte zur Verbesserung seiner Dienste verwenden.': '→ "Create API key". The key is stored encrypted on the server and never sent back to the browser. Note: on the free tier, Google may use the submitted article texts to improve its services.',
    'Schlüssel oder Modell ändern': 'Change key or model',
    'Schlüssel hinterlegen': 'Add key',
    'Neuer API-Schlüssel (leer lassen = bisherigen behalten)': 'New API key (leave empty = keep current)',
    'Gemini-API-Schlüssel (beginnt mit „AQ.“ oder „AIza“)': 'Gemini API key (starts with "AQ." or "AIza")',
    'Modell': 'Model',
    'Speichern & testen': 'Save & test',
    'Verfügbare Modelle laden': 'Load available models',
    'Schlüssel entfernen': 'Remove key',
    'Gemini-Schlüssel wirklich entfernen?': 'Really remove the Gemini key?',
    'Schlüssel entfernt': 'Key removed',
    'Gemini verbunden': 'Gemini connected',
    'Gemini ist jetzt aktiv': 'Gemini is now active',
    'Gemini Flash-Lite (aktuell) – schnell, größtes Gratis-Kontingent': 'Gemini Flash-Lite (latest) – fast, largest free quota',
    'Gemini Flash (aktuell) – etwas besser, kleineres Gratis-Kontingent': 'Gemini Flash (latest) – a bit better, smaller free quota',
    'Gemini Flash-Lite (aktuell) – schnell, größtes Gratis-Kontingent ({})': 'Gemini Flash-Lite (latest) – fast, largest free quota ({})',
    'Gemini Flash (aktuell) – etwas besser, kleineres Gratis-Kontingent ({})': 'Gemini Flash (latest) – a bit better, smaller free quota ({})',
    '{} Modelle gefunden': '{} models found',
    'Lokales Modell (LM Studio)': 'Local model (LM Studio)',
    'Eingerichtet': 'Set up',
    'Nicht eingerichtet': 'Not set up',
    '· Token {}': '· token {}',
    'Läuft auf deinem eigenen PC (z. B. LM Studio mit Qwen3.5-9B) – Artikeltexte verlassen dein Netz nicht. Der PC muss dafür eingeschaltet sein und LM Studio im Netzwerk erreichbar.': 'Runs on your own PC (e.g. LM Studio with Qwen3.5-9B) – article texts never leave your network. The PC must be switched on and LM Studio reachable on the network.',
    'Lokales Modell ändern': 'Change local model',
    'Lokales Modell einrichten': 'Set up local model',
    'Adresse von LM Studio': 'LM Studio address',
    'API-Token (nur wenn in LM Studio „Require Authentication“ an ist)': 'API token (only if "Require Authentication" is on in LM Studio)',
    'leer lassen = bisherigen behalten': 'leave empty = keep current',
    'optional': 'optional',
    '– erst „Modelle laden“ –': '– "Load models" first –',
    'Modelle laden': 'Load models',
    'Speichern & als aktiv setzen': 'Save & make active',
    'Lokales Modell entfernen': 'Remove local model',
    'Lokales Modell wirklich entfernen?': 'Really remove the local model?',
    'Lokales Modell entfernt': 'Local model removed',
    'Lokales Modell ist jetzt aktiv': 'Local model is now active',
    'Lokales Modell verbunden und aktiv': 'Local model connected and active',
    '– keine Modelle gefunden –': '– no models found –',
    'LM Studio erreichbar, aber kein Modell vorhanden': 'LM Studio reachable, but no model available',
    'App-Updates (Android, Wear OS & Windows)': 'App updates (Android, Wear OS & Windows)',
    'Quelle': 'Source',
    'Token {}': 'Token {}',
    'ohne Token (nur bei öffentlichem Repository)': 'without token (public repository only)',
    'Android-, Uhr- und Windows-App fragen diesen Server nach neuen Versionen; der Server holt die Datei aus dem neuesten GitHub-Release. Solange das Repository privat ist, braucht er dafür einen Lese-Token: GitHub → Settings → Developer settings → Fine-grained tokens → „Generate new token“, nur dieses Repository auswählen, Berechtigung': 'The Android, watch and Windows apps ask this server for new versions; the server fetches the file from the latest GitHub release. While the repository is private, it needs a read token for this: GitHub → Settings → Developer settings → Fine-grained tokens → "Generate new token", select only this repository, permission',
    '. Der Token wird verschlüsselt gespeichert und nie angezeigt.': '. The token is stored encrypted and never shown.',
    'Token oder Repository ändern': 'Change token or repository',
    'Token hinterlegen': 'Add token',
    'Repository': 'Repository',
    'GitHub-Token': 'GitHub token',
    'besitzer/name': 'owner/name',
    'Token entfernen': 'Remove token',
    'GitHub-Token wirklich entfernen? Bei privatem Repository finden die Apps dann keine Updates mehr.': 'Really remove the GitHub token? With a private repository the apps will no longer find updates.',
    'Token entfernt': 'Token removed',
    'Verbindung klappt – neuestes Release: {}': 'Connection works – latest release: {}',
    'FreshReader – Wiederherstellungscodes für {}': 'FreshReader – recovery codes for {}',
    'Jeder Code funktioniert genau einmal.': 'Each code works exactly once.',

    /* ---------- Benutzerverwaltung ---------- */
    'Startpasswort': 'Initial password',
    '2FA zurücksetzen': 'Reset 2FA',
    'Zu Benutzer': 'Make user',
    'Zu Admin': 'Make admin',
    'FreshRSS trennen': 'Disconnect FreshRSS',
    'Neues Startpasswort vergeben': 'Assign new initial password',
    'Neues Passwort erzeugen': 'Generate new password',
    'Rolle': 'Role',
    'FreshRSS': 'FreshRSS',
    'Letzte Anmeldung': 'Last sign-in',
    'Neuen Benutzer anlegen': 'Create new user',
    'Anlegen': 'Create',
    'Der neue Benutzer muss das Startpasswort bei der ersten Anmeldung ändern und verbindet danach sein eigenes FreshRSS-Konto.': 'The new user must change the initial password at first sign-in and then connects their own FreshRSS account.',
    'Benutzer angelegt': 'User created',
    'Neues Startpasswort': 'New initial password',
    'Benutzer: {}': 'User: {}',
    'Passwort: {}': 'Password: {}',
    'Adresse: {}': 'Address: {}',
    'Gib diese Zugangsdaten sicher weiter. Das Passwort muss bei der ersten Anmeldung geändert werden und wird nur jetzt angezeigt.': 'Pass on these credentials securely. The password must be changed at first sign-in and is shown only now.',
    'Neues Startpasswort für „{}“ erzeugen? Der Benutzer wird überall abgemeldet.': 'Generate a new initial password for "{}"? The user will be signed out everywhere.',
    '2FA für „{}“ zurücksetzen? Der Benutzer kann sich dann nur mit Passwort anmelden und 2FA neu einrichten.': 'Reset 2FA for "{}"? The user can then sign in with the password only and set up 2FA again.',
    '2FA zurückgesetzt': '2FA reset',
    'Rolle geändert': 'Role changed',
    'FreshRSS-Verbindung von „{}“ trennen?': 'Disconnect FreshRSS for "{}"?',
    'Verbindung getrennt': 'Disconnected',
    'Benutzer „{}“ endgültig löschen?': 'Permanently delete user "{}"?',
    'Benutzer gelöscht': 'User deleted',
    'nie': 'never',
    'ja': 'yes',
    'nein': 'no',

    /* ---------- Server-Meldungen ---------- */
    'Das Passwort muss mindestens 10 Zeichen lang sein.': 'The password must be at least 10 characters long.',
    'Das Passwort ist zu lang.': 'The password is too long.',
    'Anfrage zu groß': 'Request too large',
    'Ungültige Anfrage': 'Invalid request',
    'Ungültig': 'Invalid',
    'Nur http/https erlaubt': 'Only http/https allowed',
    'FreshRSS: Benutzername oder API-Passwort falsch (oder API-Zugriff deaktiviert).': 'FreshRSS: wrong user name or API password (or API access disabled).',
    'FreshRSS antwortet mit HTTP {}.': 'FreshRSS responds with HTTP {}.',
    'FreshRSS antwortet mit HTTP {}': 'FreshRSS responds with HTTP {}',
    'Unerwartete Antwort von FreshRSS – stimmt die Adresse?': 'Unexpected response from FreshRSS – is the address correct?',
    'Kein FreshRSS-Konto verbunden': 'No FreshRSS account connected',
    'FreshRSS nicht erreichbar: {}': 'FreshRSS unreachable: {}',
    'FreshRSS nicht erreichbar': 'FreshRSS unreachable',
    'Interne Adressen sind für Volltext nicht erlaubt': 'Internal addresses are not allowed for full text',
    'Zeitüberschreitung': 'Timeout',
    'Zu viele Kopplungsversuche – bitte später erneut versuchen.': 'Too many pairing attempts – please try again later.',
    'Zu viele offene Kopplungen – bitte später erneut versuchen.': 'Too many open pairings – please try again later.',
    'Code abgelaufen – bitte neu starten.': 'Code expired – please start again.',
    'Code abgelaufen – bitte neu starten': 'Code expired – please start again',
    'Zu viele falsche Codes – bitte in einigen Minuten erneut versuchen.': 'Too many wrong codes – please try again in a few minutes.',
    'Code nicht gefunden oder abgelaufen. Bitte den Code auf der Uhr prüfen.': 'Code not found or expired. Please check the code on the watch.',
    'GitHub ist nicht erreichbar.': 'GitHub is unreachable.',
    'Kein Release gefunden oder der Token hat keinen Zugriff auf dieses Repository.': 'No release found, or the token has no access to this repository.',
    'Kein Release gefunden. Ist das Repository privat, muss ein Administrator unter „Konto → App-Updates“ einen GitHub-Token hinterlegen.': 'No release found. If the repository is private, an administrator must add a GitHub token under "Account & security → App updates".',
    'GitHub verweigert den Zugriff (Token ungültig oder abgelaufen).': 'GitHub denies access (token invalid or expired).',
    'GitHub antwortet mit Fehler {}.': 'GitHub responds with error {}.',
    'Nicht angemeldet': 'Not signed in',
    'Unbekannte App': 'Unknown app',
    'Nicht gefunden': 'Not found',
    'Im neuesten Release liegt keine passende APK.': 'The latest release contains no matching file.',
    'Download von GitHub fehlgeschlagen ({}).': 'Download from GitHub failed ({}).',
    'Kein FreshRSS-Konto verbunden – bitte im Reader unter „Konto & Sicherheit“ verbinden.': 'No FreshRSS account connected – please connect one in the reader under "Account & security".',
    'FreshRSS-Anmeldung abgelaufen – bitte im Reader neu verbinden.': 'FreshRSS sign-in expired – please reconnect in the reader.',
    'Artikel nicht gefunden': 'Article not found',
    'Uhr nicht (mehr) verbunden – bitte neu koppeln.': 'Watch no longer connected – please pair again.',
    'Feed fehlt': 'Feed missing',
    'Kein Artikel': 'No article',
    'Keine KI eingerichtet (Reader → Konto & Sicherheit).': 'No AI set up (reader → Account & security).',
    'Bitte kurz warten – zu viele Anfragen.': 'Please wait a moment – too many requests.',
    'Zu wenig Text für eine Zusammenfassung.': 'Not enough text for a summary.',
    'Die Einrichtung ist bereits abgeschlossen.': 'Setup has already been completed.',
    'Benutzername: 3–32 Zeichen, nur Buchstaben, Ziffern, . _ -': 'User name: 3–32 characters, only letters, digits, . _ -',
    'Zu viele Fehlversuche. Bitte in {} Min. erneut versuchen.': 'Too many failed attempts. Please try again in {} min.',
    'Benutzername oder Passwort falsch.': 'Wrong user name or password.',
    'Anmeldung abgelaufen – bitte erneut anmelden.': 'Sign-in expired – please sign in again.',
    'Zu viele falsche Codes. Bitte in {} Min. erneut versuchen.': 'Too many wrong codes. Please try again in {} min.',
    'Code ungültig.': 'Invalid code.',
    'Gerät nicht gefunden': 'Device not found',
    'Das aktuelle Passwort ist falsch.': 'The current password is wrong.',
    '2FA ist bereits aktiv.': '2FA is already active.',
    'Zu viele Fehlversuche, bitte später erneut versuchen.': 'Too many failed attempts, please try again later.',
    'Einrichtung abgelaufen – bitte neu starten.': 'Setup expired – please start again.',
    'Code stimmt nicht. Uhrzeit von Handy und Server prüfen.': 'Wrong code. Check the time on your phone and the server.',
    '2FA ist nicht aktiv.': '2FA is not active.',
    'Passwort falsch.': 'Wrong password.',
    '2FA-Code ungültig.': 'Invalid 2FA code.',
    'Bitte Adresse, Benutzername und API-Passwort angeben.': 'Please enter address, user name and API password.',
    'Die FreshRSS-Adresse ist ungültig.': 'The FreshRSS address is invalid.',
    'Bitte einen Gemini-API-Schlüssel eingeben.': 'Please enter a Gemini API key.',
    'Der Schlüssel sieht nicht wie ein Gemini-API-Schlüssel aus.': 'The key doesn\'t look like a Gemini API key.',
    'Das Modell „{}“ ist für diesen Schlüssel nicht verfügbar. Bitte „Verfügbare Modelle laden“ und ein anderes wählen.': 'The model "{}" is not available for this key. Please use "Load available models" and choose another one.',
    'Dieser Anbieter ist noch nicht eingerichtet.': 'This provider is not set up yet.',
    'Ein lokales Modell können nur Administratoren einrichten.': 'Only administrators can set up a local model.',
    'Bitte die Adresse im Format http://IP-ADRESSE:1234/v1 eingeben.': 'Please enter the address in the format http://IP-ADDRESS:1234/v1.',
    'Der API-Token enthält ungültige Zeichen.': 'The API token contains invalid characters.',
    'Bitte ein Modell auswählen („Modelle laden“).': 'Please select a model ("Load models").',
    'Das Modell „{}“ ist in LM Studio nicht vorhanden. Bitte „Modelle laden“ und neu wählen.': 'The model "{}" does not exist in LM Studio. Please use "Load models" and choose again.',
    'Nur Administratoren können das einstellen.': 'Only administrators can change this.',
    'Repository bitte im Format besitzer/name angeben.': 'Please enter the repository as owner/name.',
    'Der Token sieht nicht wie ein GitHub-Token aus (beginnt mit „github_pat_“ oder „ghp_“).': 'The token doesn\'t look like a GitHub token (starts with "github_pat_" or "ghp_").',
    'Kein Gemini-Schlüssel hinterlegt.': 'No Gemini key stored.',
    'Keine gespeicherte Zusammenfassung': 'No stored summary',
    'Keine KI eingerichtet. Bitte unter „Konto & Sicherheit“ Gemini oder ein lokales Modell eintragen.': 'No AI set up. Please add Gemini or a local model under "Account & security".',
    'Bitte kurz warten – zu viele Zusammenfassungen in kurzer Zeit.': 'Please wait a moment – too many summaries in a short time.',
    'Zu wenig Text für eine Zusammenfassung – ggf. erst „Volltext“ laden.': 'Not enough text for a summary – try loading "Full text" first.',
    'Nur für Administratoren': 'Administrators only',
    'Diesen Benutzernamen gibt es schon.': 'This user name already exists.',
    'Benutzer nicht gefunden': 'User not found',
    'Du kannst dich nicht selbst löschen.': 'You can\'t delete yourself.',
    'Der letzte Administrator kann nicht gelöscht werden.': 'The last administrator can\'t be deleted.',
    'Es muss mindestens einen Administrator geben.': 'There must be at least one administrator.',
    'Unbekannte Anfrage': 'Unknown request',
    'Gemini lehnt den API-Schlüssel ab (ungültig oder gelöscht).': 'Gemini rejects the API key (invalid or deleted).',
    'Gratis-Kontingent von Gemini erschöpft – bitte später erneut versuchen (das Tageslimit setzt sich um 9 Uhr deutscher Zeit zurück).': 'Gemini free quota exhausted – please try again later (the daily limit resets at midnight Pacific time).',
    'Das gewählte Gemini-Modell ist nicht (mehr) verfügbar – bitte unter „Konto & Sicherheit“ ein anderes wählen.': 'The selected Gemini model is no longer available – please choose another under "Account & security".',
    'Gemini verweigert den Zugriff (Schlüssel gesperrt oder Region nicht unterstützt).': 'Gemini denies access (key blocked or region not supported).',
    'Gemini-Fehler {}': 'Gemini error {}',
    'Gemini nicht erreichbar: {}': 'Gemini unreachable: {}',
    'Gemini hat keine Zusammenfassung geliefert ({}).': 'Gemini returned no summary ({}).',
    'keine Antwort (Zeitüberschreitung)': 'no response (timeout)',
    'Lokales Modell nicht erreichbar ({}). Läuft der PC mit LM Studio und ist der Server gestartet?': 'Local model unreachable ({}). Is the PC with LM Studio running and the server started?',
    'LM Studio verlangt einen gültigen API-Token (Developer → Server Settings → Require Authentication).': 'LM Studio requires a valid API token (Developer → Server Settings → Require Authentication).',
    'Lokales Modell meldet Fehler {}': 'Local model reports error {}',
    'Das Modell hat nur „nachgedacht“ und keine Antwort geliefert. Bitte in LM Studio beim Modell das Denken (Thinking/Reasoning) ausschalten.': 'The model only "thought" and gave no answer. Please turn off thinking/reasoning for the model in LM Studio.',
    'Das lokale Modell hat keine Zusammenfassung geliefert.': 'The local model returned no summary.',
    'Keine KI eingerichtet.': 'No AI set up.',
    'Anfrage abgelehnt (Herkunft)': 'Request rejected (origin)',
    'Passwort ändern erforderlich': 'Password change required',
  };

  /* ---------- Muster vorbereiten ---------- */
  const esc = (s) => s.replace(/[.*+?^$()|[\]\\]/g, '\\$&');
  const PATTERNS = [];
  for (const [k, v] of Object.entries(EN)) {
    if (!k.includes('{}')) continue;
    const parts = k.split('{}');
    if (!parts.some((p) => /[A-Za-zÄÖÜäöüß]{2}/.test(p))) continue; // nur Platzhalter → zu allgemein
    PATTERNS.push({ re: new RegExp('^' + parts.map(esc).join('([\\s\\S]+?)') + '$'), to: v, lit: parts.join('').length, dot: k.includes('·') });
  }
  PATTERNS.sort((a, b) => b.lit - a.lit); // spezifischere Muster zuerst

  function fill(to, groups) {
    let n = 0;
    return to.replace(/\{(\d*)\}/g, (_, d) => { const i = d ? +d - 1 : n++; return groups[i] != null ? groups[i] : ''; });
  }
  /** Text ins Englische übersetzen; unbekannte Texte bleiben unverändert. */
  function tr(text, depth) {
    if (text == null) return text;
    const s = String(text);
    const raw = s.trim();
    if (!raw || raw.length > 900 || !/[A-Za-zÄÖÜäöüß]/.test(raw)) return s;
    const lead = s.slice(0, s.indexOf(raw)); const tail = s.slice(s.indexOf(raw) + raw.length);
    const t = raw.replace(/\s+/g, ' ');
    const out = trCore(t, depth || 0);
    return out == null ? s : lead + out + tail;
  }
  function trCore(t, depth) {
    if (Object.prototype.hasOwnProperty.call(EN, t)) return EN[t];
    if (depth > 3) return null;
    const dot = t.includes(' · ');
    const tryPatterns = (withDot) => {
      for (const p of PATTERNS) {
        if (dot && p.dot !== withDot) continue;
        const m = p.re.exec(t);
        if (m) return fill(p.to, m.slice(1).map((g) => tr(g, depth + 1)));
      }
      return null;
    };
    let r = tryPatterns(true);
    if (r != null) return r;
    // zusammengesetzte Texte: „A · B“, „A: B“, „5 Feeds“
    if (dot) {
      const parts = t.split(' · '); const tp = parts.map((x) => tr(x, depth + 1));
      if (tp.some((x, i) => x !== parts[i])) return tp.join(' · ');
      r = tryPatterns(false);
      if (r != null) return r;
    }
    const num = /^(\d[\d.,]*\+?)\s+(.+)$/.exec(t);
    if (num) { const r = trCore(num[2], depth + 1); if (r != null) return num[1] + ' ' + r; }
    const colon = /^([^:]{2,60}):\s+(.+)$/.exec(t);
    if (colon && Object.prototype.hasOwnProperty.call(EN, colon[1])) return EN[colon[1]] + ': ' + tr(colon[2], depth + 1);
    return null;
  }

  const api = { EN, tr };
  if (typeof module === 'object' && module.exports) { module.exports = api; return; }

  /* =====================================================================
   * Browser: Sprache bestimmen und Oberfläche übersetzen
   * ===================================================================== */
  const KEY = 'freshreader.lang';
  let setting = 'auto';
  try { setting = JSON.parse(localStorage.getItem(KEY) || '"auto"') || 'auto'; } catch { setting = 'auto'; }
  const sys = /^de\b/i.test((navigator.languages && navigator.languages[0]) || navigator.language || 'de') ? 'de' : 'en';
  const lang = setting === 'de' || setting === 'en' ? setting : sys;
  // Für den Server (Fehlermeldungen, KI-Sprache) und die Apps
  try { document.cookie = 'fr_lang=' + lang + '; Path=/; Max-Age=31536000; SameSite=Lax'; } catch { /* egal */ }
  document.documentElement.lang = lang;

  // Inhalte aus Feeds und Namen nie übersetzen
  const SKIP = [
    '.r-content', '.reader-article h1', '.r-meta .feed', '.r-meta time', '.ai-box ul', '.row-title', '.row-snip',
    '.sec-title', '.feed-item .label', 'span.feed', '.lchip', '.pop-item', '.ctx-head', '.bcol-title', '.bcol-super', '.btitle',
    '.bbody', '.bfeed', '.fh-title', '.ai-cat', '.codes', 'code', 'pre', 'script', 'style', 'textarea', '[data-no-tr]',
  ].join(',');
  const ATTRS = ['title', 'placeholder', 'aria-label', 'alt', 'label'];
  const done = new WeakMap(); // Textknoten → zuletzt gesetzter Text

  function skip(el) { return !el || (el.closest && el.closest(SKIP)); }
  function doText(n) {
    const v = n.nodeValue;
    if (done.get(n) === v) return;
    if (skip(n.parentElement)) return;
    const t = tr(v);
    if (t !== v) n.nodeValue = t;
    done.set(n, n.nodeValue);
  }
  function doEl(el) {
    if (skip(el)) return;
    for (const a of ATTRS) {
      const v = el.getAttribute(a);
      if (v) { const t = tr(v); if (t !== v) el.setAttribute(a, t); }
    }
    if ((el.tagName === 'INPUT' && /^(button|submit)$/i.test(el.type)) && el.value) { const t = tr(el.value); if (t !== el.value) el.value = t; }
  }
  function walk(rootNode) {
    if (rootNode.nodeType === 3) { doText(rootNode); return; }
    if (rootNode.nodeType !== 1 && rootNode.nodeType !== 11) return;
    if (rootNode.nodeType === 1) { if (skip(rootNode)) return; doEl(rootNode); }
    const it = document.createTreeWalker(rootNode, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
      acceptNode: (x) => (x.nodeType === 1 && x.matches(SKIP) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
    });
    let x; while ((x = it.nextNode())) { if (x.nodeType === 3) doText(x); else doEl(x); }
  }

  if (lang === 'en') {
    const start = () => {
      walk(document.body);
      document.title = tr(document.title);
      new MutationObserver((list) => {
        for (const m of list) {
          if (m.type === 'characterData') doText(m.target);
          else if (m.type === 'attributes') { if (!skip(m.target)) { const v = m.target.getAttribute(m.attributeName); if (v) { const t = tr(v); if (t !== v) m.target.setAttribute(m.attributeName, t); } } }
          else m.addedNodes.forEach(walk);
        }
      }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
    };
    if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
    // Native Dialoge
    const wrap = (fn) => function (msg, ...rest) {
      if (msg == null) return fn.call(window, msg, ...rest);
      const m = String(msg); const whole = tr(m.replace(/\s*\n+\s*/g, ' '));
      return fn.call(window, whole !== m.replace(/\s*\n+\s*/g, ' ') ? whole : m.split('\n').map((l) => tr(l)).join('\n'), ...rest);
    };
    window.alert = wrap(window.alert); window.confirm = wrap(window.confirm); window.prompt = wrap(window.prompt);
  }

  root.FRI18N = Object.assign(api, {
    lang, setting, locale: lang === 'en' ? 'en-GB' : 'de-DE',
    /** Neue Einstellung speichern; true = Seite muss neu geladen werden */
    set(v) {
      v = v === 'de' || v === 'en' ? v : 'auto';
      try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* egal */ }
      const next = v === 'auto' ? sys : v;
      return v !== setting && next !== lang;
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
