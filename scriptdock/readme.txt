=== ScriptDock ===
Contributors: scriptdock
Tags: code snippets, header footer, custom css, custom javascript, php
Requires at least: 6.3
Tested up to: 7.1
Requires PHP: 7.4
Stable tag: 2.0.2
License: GPLv2 or later
License URI: https://www.gnu.org/licenses/gpl-2.0.html

Add PHP, HTML, CSS and JavaScript anywhere: site-wide, per page or by rules. Crash protection, tamper protection, revisions, no upsells.

== Description ==

ScriptDock is a complete, free code manager for WordPress. Everything that other snippet plugins sell as "Pro" is included, with no locked features, no ads and no tracking.

= Add code anywhere =

* **Five code types:** PHP, HTML, CSS, JavaScript and Universal (HTML with embedded PHP).
* **30+ locations:** site header, after `<body>`, footer, before/after content, before/after paragraph N, between posts, excerpts, admin screens, the login page, the block editor, WooCommerce (shop, product, cart, checkout, thank-you page, account), any custom action hook, or only where you place a shortcode or the ScriptDock block.
* **Run PHP** everywhere, on the front end only, in the admin only, or on demand with a "Run now" button for one-off tasks.

= Per-page code =

Every page, post, product and category can have its own code in four places: Head, Body open, Content (before or after the content) and Footer. Edit it from the Pages screen, from a Page code link in WordPress's Pages, Posts and Products lists, or in a box under the content in the block editor, where the ScriptDock sidebar shows everything that runs on the page, in order. The classic editor keeps a meta box. Code edited in the editor is saved when you update the page.

The Pages screen shows everything that runs on a page, in the order it prints: snippets, Header & Footer code and the page's own code, with what is skipped there and why. A site-wide snippet can be turned off for one page from there.

= Conditional logic =

Show or hide snippets with AND/OR rule groups: page type, post type, specific posts, child pages, categories/tags/terms, page template, author, custom fields, URL (contains, wildcard, regex), URL parameters, referrer, cookies, login status, user role, user meta, device, browser, operating system, day of week, time of day, date, language (Polylang and WPML aware), your own PHP function, and WooCommerce cart total or contents.

In the snippet editor, "Where it runs" picks the placement and the pages (everywhere, only these, or all except these) and says the result in plain language — "Runs in the site header on Pricing and Contact, for logged-out visitors, on mobile" — with a count of how many pages match. Addon Modules add tabs for Audience, Devices, Schedule and URL rules when you want them. The full rule builder and the step-by-step wizard are still there under Advanced rules.

= Made to be lived in =

* **Overview:** what is running, what needs attention, what you edited last, and the one thing worth doing next.
* **Pages:** the load order of any page, with its own code edited in place.
* **Command palette:** press Cmd K or Ctrl K anywhere in ScriptDock to jump to a screen, a snippet or a page, or run an action.
* **Guided setup** on the first visit, which saves your safe mode link and offers to bring snippets over from another plugin.
* **History:** every save is a version you can compare side by side and restore.

= Safety first =

* **Crash protection:** PHP is syntax-checked while you type and before saving, and snippets that run everywhere are test-run before they are switched on. A snippet that causes a fatal error, even inside a hook it registered earlier, is identified precisely and switched off automatically, with an optional email to the site admin.
* **Safe mode:** a secret recovery link (for your browser only), a switch that stops snippets for every visitor, and a `wp-config.php` constant stop all snippets while you fix things.
* **Tamper protection:** snippets are signed with a secret key from `wp-config.php`. Code injected straight into the database (a common way malware hides in snippet plugins) does not run until an administrator reviews it.
* **Permissions:** managing snippets requires `manage_options` and `unfiltered_html`; PHP additionally requires `edit_plugins`, so `DISALLOW_FILE_EDIT` also locks PHP snippets. Settings can let Editors and Shop managers manage HTML, CSS and JavaScript, never PHP. On multisite only super admins can manage code.

= Fast and privacy-friendly loading =

* Active snippets are compiled into one cached, signed option: no extra database queries on page loads.
* CSS and JavaScript can load as cached files; CSS can be minified.
* Load strategies for JavaScript and tracking codes: normal, defer, async, when idle, or on first user interaction (scroll, tap, click, key press).
* Cookie consent: hold any script until the visitor consents to a category, using the WP Consent API supported by Complianz, CookieYes, Cookiebot and others.

= Everything else =

* Smart tags such as `{{post_title}}`, `{{page_url}}`, `{{user_role}}` and WooCommerce order data (`{{wc_order_total}}`, `{{wc_order_items|json}}`) for conversion tracking. The order-received page verifies the order key, so order data never leaks.
* 49 ready-made snippets, set up in one step: Google Analytics 4, Google Tag Manager, Meta Pixel, TikTok, LinkedIn, Pinterest, Microsoft Clarity and UET, Hotjar, Plausible, Fathom, Matomo, GA4 and Meta purchase events, performance and security tweaks, and more. Tracking IDs are validated before they are inserted.
* Scheduling (start and end dates), test mode (only administrators see a snippet), priorities, tags, notes, duplicate, bulk actions.
* Header & Footer screen for quick site-wide code, printed first in the head and body and last in the footer.
* Site Files: edit ads.txt, app-ads.txt, llms.txt, security.txt and robots.txt from the dashboard, each with its own on/off switch.
* Admin bar inspector that shows which snippets run on the current page.
* Import and export JSON, with a preview of what an import will do; migrate from WPCode, Insert Headers and Footers, Code Snippets, Header Footer Code Manager and Simple Custom CSS and JS.
* WP-CLI: `wp scriptdock list|activate|deactivate|approve|export|import|run|rebuild|safe-mode-url`.
* Site Health test and debug information.
* Translation ready, with a template in `languages/scriptdock.pot`.

== Installation ==

1. Upload the `scriptdock` folder to `/wp-content/plugins/`, or upload the zip under Plugins > Add New > Upload Plugin.
2. Activate ScriptDock.
3. Setup opens the first time you visit ScriptDock. It takes a minute: save the safe mode link somewhere outside WordPress, and bring your snippets over from another plugin if you have one.

You can skip setup and do the same things later under ScriptDock > Settings and ScriptDock > Import & Export.

== Frequently Asked Questions ==

= A snippet broke my site. What now? =

ScriptDock switches off a snippet that causes a fatal error automatically, so reloading the page is usually enough. If you are still locked out, open your safe mode link (ScriptDock > Settings), or add `define( 'SCRIPTDOCK_SAFE_MODE', true );` to `wp-config.php`.

= Why does a snippet say "Needs review"? =

Its code changed without going through ScriptDock, for example directly in the database, by a search-and-replace during a migration, or because your WordPress security keys changed. Open it, check the code and save it to approve it. To keep signatures valid when you rotate salts, define a dedicated `SCRIPTDOCK_SIGNING_KEY` in `wp-config.php`.

= Can editors use it? =

Only if you allow it. Under Settings > Access you can let Editors, and Shop managers on WooCommerce sites, manage HTML, CSS and JavaScript snippets. Their role must have the `unfiltered_html` capability, and they never get PHP, Settings or Addon Modules. Both are off by default. Anyone who can edit a post can still place snippets that use the "Shortcode or block only" location.

= Does it work with page caching? =

Yes. Rules based on the page, post type, URL and schedule work with full-page caching. Rules that change per visitor (device, browser, cookies, referrer, login status) need a cache that varies by those, as noted in the editor.

= How do I harden it? =

* `define( 'SCRIPTDOCK_DISABLE_PHP', true );` switches off all PHP snippets.
* `DISALLOW_FILE_EDIT` stops PHP snippet editing, like the core file editors. `SCRIPTDOCK_ALLOW_PHP_WITHOUT_FILE_EDIT` overrides that.
* `DISALLOW_UNFILTERED_HTML` stops all snippet management.

= What happens to [scriptdock] shortcodes if I delete ScriptDock? =

They stop working, and WordPress shows them as plain text on the page, for example `[scriptdock id="12"]`. Snippet blocks placed in the block editor simply print nothing. Before deleting ScriptDock, find the posts that use them: search for `scriptdock` under Posts, Pages and Products (the search covers post content), or run `wp db search '[scriptdock' --all-tables` with WP-CLI. Remove the shortcodes or replace them with the code itself. If you only deactivate ScriptDock, the shortcodes show as text too until you activate it again.

= Does it contact external servers? =

Only to check for updates: WordPress asks GitHub's releases API whether github.com/onlee-agency/scriptdock has a newer version, a few times a day. Nothing about your site is sent beyond what any web request carries. To switch this off, add `define( 'SCRIPTDOCK_UPDATE_REPO', '' );` to `wp-config.php`. Snippets you add, such as analytics tags, load their own third-party services.

== Credits ==

ScriptDock's screens use two fonts that ship with the plugin, so the admin never loads anything from a font service: Plus Jakarta Sans (The Plus Jakarta Sans Project Authors) and JetBrains Mono (The JetBrains Mono Project Authors). Both are licensed under the SIL Open Font License 1.1; the licence texts are in assets/fonts/.

== Changelog ==

= 2.0.2 =
* Changed: the code editor's dark theme has new colours: a neutral grey background with blue keywords and HTML tags, orange strings, light-blue variables and attributes, and green comments.
* Fixed: selected code was hard to read, because coloured code turned pale lavender when selected. Selected code now keeps its colours on a blue-grey highlight, in both themes.
* Fixed: HTML indented with spaces got a yellow warning underline while the editor said "No problems". Indentation is no longer flagged, and real warnings, such as an image without alt text, now show in the status as "Line N: …" in amber with a warning count. Warnings never stop a save; errors still do.

= 2.0.1 =
* Fixed: when the site stopped answering, a save could spin for minutes, and a module switch could stay stuck mid-way. Saves now stop waiting after 30 seconds (two minutes for imports, bulk actions, exports and test emails) and say so, with Retry, and the switch goes back to where it was.
* A site that installed an early copy of 2.0.0 also gets the finishing touches of the 2.0.0 release: no lines around the code when you click into the editor, no buttons or cards that move on hover, dividers between the sections on Pages, a level dot in the admin bar, and the snippet's own shortcode with a Copy button in the editor.

= 2.0.0 =
A redesigned admin, a Pages screen that shows the load order of any page, Addon Modules, and a Library that sets templates up in one step. Before upgrading, read the three "Changed" notes on page code and Header & Footer: code that prints in the same place as your snippets may now print in a different order.

* New: Pages shows everything that runs on a page, post, product or category, in the order it prints, with the page's own code edited in place. A site-wide snippet can be turned off for one page from there.
* New: WordPress's Pages, Posts and Products lists have a Code column ("1 page code · 2 snippets") and a Page code link under each title that edits that page's code in a window, without leaving the list.
* New: Addon Modules. Audience, Devices, Schedule and URL rules can each add a tab under Where it runs in the snippet editor. They start off; switching one off hides its tab, and rules already set keep running.
* New: the Library sets a template up in one step. Fill in the IDs, choose where it runs and on which pages, and add it. Templates with two parts, such as Google Tag Manager, add two linked snippets. New templates: Organization schema and Smooth scrolling.
* New: Site files lists every file with whether it is live, and each has its own "Serve this file" switch. Files that already had contents stay live.
* New: Import & Export shows what a file would do before importing it: ready, needs review or skipped. It reads WPCode export files and offers a sample. Export lets you pick snippets and add the settings and Header & Footer code (never the safe mode link).
* New: Import & Export can also apply the settings and Header & Footer code in an export file. The Header & Footer code it replaces is kept and can be restored from Header & Footer.
* New: Settings is organised as Safety, Editor, Access and Data, with the older settings under Advanced. It adds a safe mode switch that stops snippets for every visitor (turning it on asks first), an alert address with Send a test, starting new snippets in test mode, line wrapping and code size.
* New: Settings can let Editors and Shop managers use ScriptDock for HTML, CSS and JavaScript only. They never get PHP, Settings or Addon Modules, and their role needs the unfiltered_html capability (otherwise the switch is locked and says why). Both are off by default.
* New: a translation template, languages/scriptdock.pot. Translations in the plugin's languages folder are loaded too.
* Changed: page code now has four places: Head, Body open, Content (before or after the content) and Footer. Existing page code moves over by itself, and a copy of the old code is kept. CSS goes into Head and JavaScript into Footer, each in its own tag. A page that used both "before content" and "after content" keeps the after part; the before part becomes a snippet that runs only on that page, and ScriptDock lists those pages once.
* Changed: page code prints at new priorities: Head at 50 (was 12), Body open at 20 (was 12), Content at 10 (was 21) and Footer at 21 (was 12; page JavaScript was already at 21). So page code now prints after snippets in the same place whose priority is from the old number up to the new one: head snippets at 12 to 49, body snippets at 12 to 19, and footer snippets at 12 to 20, plus CSS and JavaScript snippets served as files in the footer. (At the same priority, page code prints first.) Before- and after-content code used to wrap the content snippets and now sits inside them, so before-content code prints after them and after-content code before them. ScriptDock tells you once which pages this affects, and Pages shows the exact order for any page.
* Changed: Header & Footer code now always prints first in the head and after the opening body tag, and last in the footer, after every snippet and page code. Its priority setting is gone. If you had changed it, that code may now print in a different place relative to your snippets, and ScriptDock tells you once which areas this affects.
* Changed: in the block editor, the ScriptDock sidebar now shows what runs on the page, in order, and the page's own code moved to a "ScriptDock: page code" box under the content, with a larger editor. It still saves when you update the page. Switching a site-wide snippet off for one page is done in Pages.
* Changed: the snippet editor's targeting is a "Where it runs" card: a placement, then everywhere, only these pages or all except these. The step-by-step wizard and the rule builder are under Advanced rules.
* Changed: the Library checks IDs more strictly for Google Analytics 4, Google Tag Manager, Microsoft Clarity, Meta Pixel and LinkedIn, and Google Analytics 4 and Google Tag Manager now wait for statistics consent by default. You can change that before adding.
* Changed: snippets imported from the Import & Export screen always arrive switched off and tagged "imported". Ones the site already has (same name and code) are skipped; one with the same name but different code comes in as "Name (imported)"; code that loads scripts from a domain ScriptDock does not know waits for review.
* Changed: first-run setup is one window in four steps: welcome, save your safe mode link, choose where your snippets come from, and what to do next. Imports from setup now go through the Import & Export preview and arrive switched off.
* Changed: the Cmd K / Ctrl K command palette is grouped Go to, Actions, Snippets and Pages. It reaches every screen, switches safe mode for every visitor (asking first), and finds pages, posts, products and categories by title.
* Changed: the "Approve all" button for snippets waiting for review is gone. Review them from the Snippets list instead.
* Changed: the Snippets list drops the density toggle, quick view and old filters, in favour of status pills, type and tag filters, sorting and a bulk bar with Export.
* Fixed: the Pages list and search could fail when a draft page was in the results.

= 1.0.0 =
* First release.
* Add PHP, HTML, CSS, JavaScript and Universal code in 33 places, site-wide or on one page.
* Five-step targeting wizard with a plain-language summary, a live page count and a URL tester; 33 conditional rules.
* Crash protection: syntax checks, a test run before activation, automatic switch-off on a fatal error, and an email saying which snippet, which line and which page.
* Safe mode by secret link, admin bar or wp-config.php constant.
* Tamper protection: signed snippets, so code changed in the database waits for review.
* History with side-by-side comparison and restore.
* 47-snippet library, smart tags, Header & Footer screen, site files editor, admin bar inspector.
* Importers for WPCode, Insert Headers and Footers, Code Snippets, Header Footer Code Manager and Simple Custom CSS and JS.
* Cached compiled runtime, CSS/JS as files, defer/async/idle/on-interaction loading, WP Consent API gating.
* WP-CLI commands and a Site Health check.
