# Handoff v2: ScriptDock WordPress plugin admin UI

> **Status: matches ScriptDock 2.0.0.** Every screen, overlay and WordPress-side surface below is built. Where the build had to differ from the prototype, this file was updated to say what was built: see the "as built" notes in §4 and the decisions in §10 (items 6–9).

This replaces the earlier handoff. Read this file first. `reference/ORIGINAL HANDOFF README.md` still holds the full token tables, the accessibility rules and the original screen specs. **Where the two disagree, this file wins.**

---

## 1. What to build from

| Priority | File | What it is |
|---|---|---|
| **1. Source of truth** | `ScriptDock App.dc.html` | A clickable prototype of the whole plugin, with every screen, overlay and state wired to shared data. Open it in a browser and click through. |
| 2 | `ScriptDock S22 Pages.dc.html` | The standalone final Pages screen. It has the same row design as the App, plus a v1/v2 switch that was kept for history. Build **v2 with the 3a rows**. |
| 3 | `ScriptDock S04b Editor Simple Targeting.dc.html` | The snippet editor with the simple "Where it runs" panel, and Addon Modules. |
| 4 | `ScriptDock Foundations.dc.html`, `ScriptDock Components.dc.html` | Tokens, icons, logo, and component states. |
| Reference only (S08 is superseded, see §5.6) | `reference/*.dc.html` | The original S01–S21 artboards. Use them for states the App doesn't show (mobile 390/1024 variants, RTL, dark editor theme, skeletons, the S05 advanced-rules wizard). |
| Decision record | `reference/ScriptDock S22 Pages Calm Blocks.dc.html` | Rounds 1–3 of the Pages row exploration. **3a was chosen.** |

The `.dc.html` files are **design references in HTML**, not production code. Recreate them in the plugin's own stack (WordPress admin, React via `@wordpress/element`, PHP). Open the files in a browser with `support.js` next to them.

When you build:
- **Don't build the fake WordPress frame:** the 32px toolbar, the 160px sidebar, and the "Prototype map" dropdown. These exist only in the prototype. WordPress provides the real chrome.
- **Don't build the dark "Prototype map" toolbar menu.** It's a navigation aid for reviewers.
- **Use a real stylesheet.** Inline styles are a side effect of the prototyping tool. Ship CSS custom properties scoped under `.sd-app` (tokens in §8).

**Fidelity: high.** Colours, type, spacing, radii and copy are final. Use the copy verbatim.

---

## 2. Global rules (unchanged, must not break)

1. **The WordPress frame isn't ours.** The content area background is `#F9F8F6`.
2. **Leave a notice zone** under the ScriptDock top bar.
3. **Orange is an accent.**
   - Orange fills (`#FF6400`) take ink text (`#111111`) only.
   - Orange *text* on white is `#C2410C`.
   - Never put white text on orange.
4. **WCAG 2.2 AA.**
   - Text ≥ 4.5:1, controls ≥ 3:1.
   - Focus ring is `0 0 0 2px #111111, 0 0 0 4px #FFCDA8` on every interactive element. The one exception is the code editor's typing area, where the caret shows focus (2.0.0 review: the clipped ring read as two stray lines).
   - Colour is never the only signal.
5. **Never dim with `opacity`.** Show disabled and skipped states with gray tokens and a dashed border.
6. **WordPress-owned surfaces** (Gutenberg sidebar, admin list tables, Plugins screen, admin bar) use WordPress styling: system font, `#DDDDDD`/`#E0E0E0` borders, 2–4px radii, 13px text. They take only our dot, type chips and switches.
7. **Minimum desktop width is 1180px** for ScriptDock's own screens. Below that, use the 1024 and 390 variants in `reference/`.

---

## 3. Navigation map

**ScriptDock top bar:** a white pill, 64px tall, radius 999px, shadow `0 8px 24px rgba(17,17,17,.06)`.
- Logo (the "scriptdock" wordmark, with the gradient dot as the "o").
- Tabs: **Overview · Snippets · Pages · Header & Footer · Library · More ▾**.
  - More ▾ holds Site files · Import & Export · Addon Modules · Settings, each with a one-line subtitle.
  - The active tab is 700 weight, ink, with a 5px gradient dot underneath.
- ⌘K search pill.
- **New snippet**: the primary button, an ink pill with a gradient-dot circle holding a dark "+".

**WordPress submenu** under ScriptDock, in this order:
Overview · Snippets · Pages · Header & Footer · Library · Site files · Import & Export · Addon Modules · Settings.

**Entry points outside ScriptDock** (all built in the App):
- **Pages / Posts / Products list tables:** a "Code" column, plus a **Page code** row action that opens the Page code modal.
- **Block editor:**
  - A ScriptDock toggle in the header opens a sidebar with stats and the load-order list.
  - A **"ScriptDock: page code" box under the content area** holds the per-page code editor.
- **Plugins screen:**
  - ScriptDock row actions: Open ScriptDock · Settings · Open safe mode link · Deactivate.
  - WPCode row notice: "ScriptDock found 6 snippets in WPCode. Copy them over".
- **Admin bar on the live site:** a "ScriptDock N" menu that lists every block on the current URL with its status. It also has "Open in ScriptDock Pages" and a safe-mode toggle.
- **Safe mode landing:** shown after opening the secret link.
- **Alert email:** a fatal error triggers it; Settings has "Send a test".

---

## 4. Screens: final specifications

Each screen below lists what changed since v1. Anything not listed matches `reference/ORIGINAL HANDOFF README.md`.

### 4.1 Overview
Contents, top to bottom:
- **Greeting:** a 40/44 800-weight display line with the gradient-headline span on "in control".
- **Attention line:** a status dot plus a sentence.
- **Issue cards:** danger cards with "Fix it" / "Review changes" and Dismiss.
- **Four stat tiles**, each linking to a filtered Snippets list: Running, Inactive, Errors, Page scripts.
  - Only the Errors tile turns red, and only when the count is above 0.
- **Recently edited table:** 5 rows with type chip, name, badge, where, updated and switch.
- **Safe mode card:** switch plus the secret link with Copy.
- **Quick actions list.**

### 4.2 Snippets
- **Status pills:** All · Active · Inactive · Needs review · Errors · Trash.
  - Needs review and Errors turn red when their count is above 0.
- **Toolbar:** search over name, description, tags and code · type segmented control (All types / HTML / CSS / JS / PHP) · tag filter chip · sort (Last modified / Name / Priority).
- **Table columns:** checkbox · status switch · snippet (name, sub-line, tag chips) · type · where it runs · badges · priority · updated · ⋯ menu.
- **Row menu:**
  - Edit · Duplicate · See it on <first page> · Move to trash.
  - In Trash it becomes Restore · Delete permanently, with a confirm dialog.
- **Bulk bar:** an ink pill reading "N selected" with Turn on / Turn off / Move to trash, or Restore when in Trash, plus Clear.
- **Switch behaviour:**
  - Toggling a snippet in error or review state opens the editor instead.
  - Every toggle shows a toast with **Undo**.
- **Manage tags dialog:** filter by tag, delete a tag, add a tag.

### 4.3 Snippet editor (S04b is final, S04 is reference)
- **Editor bar:** back · inline name field · type select (the coloured pill) · Active switch · status text · trash · **Save snippet**.
  - The status text reads "Unsaved changes" (ember), "Can't save: …" (red), or "Saved …".
- **Banners:**
  - Fatal-error (danger).
  - Paused-for-review (warning), with **Approve and turn on** · **Remove the added line** · Keep paused.
  - Test mode (gray).
  - **Library group:** "Part of Google Tag Manager" with buttons to jump between the linked parts.
  - **Unfilled placeholder** (warning): "Fill in the highlighted values. Replace %%CONTAINER_ID%% …".
- **Code card:**
  - Toolbar: file name, lint status, `{ } Smart tags` popover, History.
  - The gutter is gray-700 on gray-50. The error line has red text in the gutter and a `#FCF0F1` wash.
  - Lint status: **No problems** (green), **Line N: message** (red, an error, blocks saving), or **Line N: message** (amber, a warning such as a missing `alt`, does not block saving). Errors win over warnings. Both are buttons that jump to the line, and the status bar adds "N problems" or "N warnings". An underline in the code always has a matching status; HTML indentation with spaces is not a warning.
  - **Dark theme (QA round 2, replaces the warm palette in the .dc.html files):** background `#1E1E1E`, toolbar and status `#252526`, border `#333`, text `#D4D4D4`, line numbers `#858585`. Keywords and HTML tags `#569CD6`, strings `#CE9178`, variables, HTML attributes and CSS properties `#9CDCFE`, numbers `#B5CEA8`, `true`/`false`/`null` `#569CD6`, comments `#6A9955` italic, function names plain text. Selection `#2C3E55` on every token, so selected code stays readable (each colour keeps 3.3:1 or more on it). The cursor stays ember.
- **Where it runs card:**
  - Placement on the left (230–270px): radio cards, then "More placements…", then Priority, then the hook line.
    - For "Shortcode or block only" the hook line is the snippet's own shortcode as a copy chip (`[scriptdock id="12"]` · Copy · icon). A click shows "Copied ✓" over it for two seconds, at the same width. Before the first save it reads "You place this one by hand. The shortcode appears once the snippet is saved."
  - Pages & content on the right: Everywhere / Only these / All except.
  - The list has Pages · Posts · Products · Categories tabs with picked counts, search, tick rows, and the selected pages as chips with Clear all.
  - With modules on, it gains tabs: Audience, Devices, Schedule, URL rules.
- **Details card:** description, tags input, test mode switch.
- **Right rail (310px):**
  - **In plain language:** a sentence with bold parts, plus "N pages match today" and "See in Pages".
  - Modules on.
  - History.
- **History drawer:** 720px, from the right. Revision list on the left, highlighted code on the right, **Restore this version**.
- **Leaving with unsaved changes:** a confirm dialog with "Discard changes" (destructive) and "Keep editing".

### 4.4 Pages: final (3a column table)
**Layout:** the code map is on the left (flex). The content picker is on the right, 370px.

**Picker**
- **Stats header:** a 4-up grid of Running / Conditional / Skipped / Editable counts. Running includes the Conditional blocks; hovering or focusing its number shows "Includes N conditional".
- **Type tabs** as pills, then search, then the "Only with code" switch with an "N of M" count.
- **Rows:** title plus mono path, Draft chip, and a code label such as "2 page · 3 snippets".
  - Selected row: `#FFF4EC` fill with a `#FF6400` border.

**Header**
- Crumb · title (28/34, 800) · type chip · mono path.
- Buttons: **Edit in WordPress**, **View page ↗**.
- Jump pills: Head · Body open · Content · Footer, each with its count. The active pill is ink, and a dot shows unsaved changes.
- Switches: **Show skipped** (off by default, the user's call in the 2.0.0 review; a row turned off on the page stays in view until the page changes, and the block editor's "Change in Pages" link opens with it on) · **Show code** (off = compact rows).

**Sections.** No gray panels and no black labels. A `1px solid #D9D8D4` line with 20px of space below it separates each section from the one before; Head has none.
- **Section header:** mono index `01` (11px `#8F8E8A`) · LABEL (13px 800, +0.06em, uppercase) · mono tag (12px `#6B6C69`) · "N blocks" on the right.
- **Body:** one white card, `1px solid #E7E5E1`, radius 16px.
  - **Header row:** 34px tall, background `#F9F8F6`, 10px 700 uppercase +0.08em `#6B6C69` labels, bottom border `#E7E5E1`, top radius 16px.
  - **Columns:** `26px | minmax(0,1fr) | 96px | 92px | 112px | 14px`, gap 12px, padding 0 16px.
  - **Labels:** # · BLOCK · TYPE · SOURCE · STATUS · (chevron).

**Block row** (min-height 48px, divider `1px solid #F3F2EF`, the last row gets bottom radius 16px)
- **#:** mono 11px `#8F8E8A`.
- **Name:** 14px 600 ink, or `#8F8E8A` if skipped.
  - Single line, with `overflow: hidden; text-overflow: ellipsis; white-space: nowrap`.
  - **On hover, and only when truncated** (`scrollWidth > clientWidth`), show a tooltip with the full name:
    - `#111111` background, white 12px 600, padding 7px 10px, radius 8px, max-width 420px.
    - Shadow `0 8px 24px rgba(17,17,17,.18)`, 8px above the name, `role="tooltip"`.
  - Unsaved edits add a 7px `#FF6400` dot after the name.
- **Type:** the only coloured element. A pill 20px tall, 10px 700, padding 0 8px:
  - HTML: `#BE2D48` on `#FDECEF`
  - CSS: `#1B63B0` on `#E8F2FC`
  - JavaScript: `#8A6A00` on `#FFF6D6`
  - PHP: `#5B4BC4` on `#EFEDFB`
- **Source:** 12px plain text: Global / Snippet in `#6B6C69` 500, or **This page** in `#C2410C` 700.
- **Status:** a 7px dot plus 12px 600 text:
  - Runs: `#00A32A` dot, `#4F504D` text
  - Conditional: `#DBA617` dot, `#8A6100` text
  - Skipped: `#D9D8D4` dot, `#6B6C69` text
- **Chevron:** 12px `#8F8E8A`, rotates 180° when open.
- **Clicking the row toggles it open.** The row stays open while it has unsaved changes or a lint error.

**Open row** (background `#F9F8F6`, padding `6px 16px 16px 54px`, gap 10px, so there's space between the row and the code)
1. **Meta line (12px `#6B6C69`):** mono hook · priority · scope. A shared snippet's scope is a link reading "Used on N more pages ▾" that expands to page chips.
2. A **skip reason** ("Not running here: <reason>." in bold, then detail), or a **condition** ("Runs only for: …" in `#8A6100`).
3. **Code**, in one of two forms:
   - **Editable** (page code, or a snippet used only on this page): a white box, radius 10px, 40px gutter, mono 12/22 textarea. The border is `#E7E5E1`, `#FF6400` when dirty, `#D63638` on error.
   - **Read-only:** a highlighted view in a white box with a `#E7E5E1` border.
4. **Lint error:** 12px 600 `#B32D2E`.
5. **Footer:** a note plus, where there is one, a 30px outline button:
   - Page code: "Saves with this page." and **no button**, because it is edited in place.
   - A snippet used only on this page: "Only used on this page, so you can edit it here. Saving updates the snippet." and **Snippet settings**.
   - Other snippets: "Edit it in the snippet." and **Edit snippet**.
   - Header & Footer code: "Edit it in Header & Footer." and **Edit in Header & Footer**.

**Empty slot** (replaces the old orange dashed card)
- A row inside the table, with margin 6px, min-height 44px, a `1px dashed #D9D8D4` border and radius 10px.
- It holds an 8px hollow ring (`1.5px #FF6400`), "No body open code for this page" (13px `#4F504D`), the mono hook (11px `#8F8E8A`), and **+ Add code** on the right (13px 700 `#C2410C`).
- **Clicking Add code turns it into an open, editable block with the textarea focused.**

**Content marker:** a 36px striped bar reading "Page content renders here", between before-content and after-content blocks.

**Content slot position:** when the open block is this page's **Content code**, a **Position** row appears above the meta line:
- "Position" (12px 700) and a segmented control (`#F3F2EF` track, 28px buttons, selected = ink fill, white text) with **Before content** and **After content**.
- Switching moves the block to that side of the content marker straight away.
- The hook changes to `the_content · before · 10` or `the_content · after · 10`.
- The default for new Content code is **After content**.

**Save bar:** the sticky pill described in the original handoff.
- States: All page code saved / N unsaved changes + Discard / Fix N problems before saving.
- On the right: ⌘S hint · Test as me · **Save page code**.

### 4.5 Header & Footer
Three code cards: Header (`wp_head · 1`), Body opening (`wp_body_open · 1`), Footer (`wp_footer · last`).
- The hook line shows the fixed priority: Header & Footer code prints first in the head and after the opening body tag, and last in the footer. There is no priority control.
- Each card uses the full code editor (highlighting, full screen), the same as the snippet editor, not a plain text box.
- Each card has an Unsaved tag and its own lint check.
- The sticky save bar has Discard and **Save global code**.
- "See it in Pages" goes to Pages → Home.

### 4.6 Library: final setup modal (replaces "preview, then editor")
**Library contents:** 49 templates in 8 categories: Analytics & pixels · SEO · Performance · Security · Admin · Content & design · Login page · WooCommerce, behind an **All** pill. SEO holds Organization schema and Search Console verification. (The App's five categories only fitted its 11 sample templates.) "Noindex search results" is left out because WordPress already noindexes search results.

**Cards**
- Type chip and category, name, description, then a footer with placement and **Use**.
- Clicking the card or Use opens the same modal.
- **Added:** when the site already has a snippet from this template, the top row ends with "Added" (12px 600 `#007017`). Use still works, to add it again. A snippet set up through "Open in the editor instead" counts once it is saved.
- **Can't be used here** (WooCommerce isn't active, or PHP isn't allowed for this user): the card gets a dashed `#D9D8D4` edge and the reason replaces Use in the footer. It is never faded.

**Empty search:** "Nothing matches "<q>"" with **New snippet** and **Clear search**.

**Modal** (1120px wide, max 94vw / 90vh, radius 24px)
- **Header (76px):** name, then type chip · "From the library · <category>", then close.
- **Left column (flex):**
  - "THE CODE IT ADDS" overline and a "Read-only preview" padlock.
  - One code block per part. Placeholder tokens are highlighted: `#913C05` 700 text on `#FFE6D5`.
    - Unfilled tokens show as `%%CONTAINER_ID%%`.
    - As the user types a valid value, the value replaces the token in place.
  - Hint text under the code.
  - **The "Where it runs" card sits under the code:**
    - **Collapsed:** a summary such as "Site header + After opening body, entire site", with "The recommended setup" (or "Customized") and **Customize**.
    - **Customize:** opens the **same layout as the snippet editor's Where it runs**:
      - Placement radio cards plus More placements on the left.
      - Pages & content segmented control plus the tabbed checklist on the right.
      - Multi-part templates show **part tabs** above, such as "Tag Manager (head) · Site header", so each part gets its own placement. The page scope is shared by both parts.
      - The content-type tabs wrap, and search sits on its own full-width line.
      - "Use recommended" resets everything; **Done** collapses the card.
- **Right column (340px):**
  - Multi-part summary: "This adds 2 snippets:" plus the rows and a note.
  - Required fields, each with:
    - A label and a red `*`.
    - A mono input whose border is gray, then `#00A32A` once valid, or `#D63638` on error.
    - An error line and a hint.
  - **Wait for cookie consent** select: Not required / Statistics / Marketing, with a hint sentence.
    - Analytics templates (Google Analytics 4, Google Tag Manager, Microsoft Clarity, Hotjar, Matomo) start on **Statistics**. Ad pixels (Meta, LinkedIn, Google Ads, TikTok, Pinterest, Microsoft UET, and the WooCommerce Meta purchase event) start on **Marketing**. Templates that set no cookies have no select.
    - Hints: "Runs for every visitor, without waiting for consent." / "Waits until the visitor accepts statistics cookies in your consent plugin." (or "marketing cookies"). With no consent plugin using the WP Consent API: "No consent plugin with the WP Consent API was found, so code runs straight away."
  - **Activate now** switch, with a sub-line.
- **Footer (76px, `#F9F8F6`):**
  - "This adds N snippet(s)."
  - **Open in the editor instead.** For multi-part templates this reads "Open both in the editor instead": it creates both linked snippets switched off and opens the first.
  - Cancel.
  - **Add snippet / Add 2 snippets**, disabled (gray) until every field is valid.
- **Adding** creates the snippet(s) with the chosen placement, scope, consent and active state, then shows a toast with Undo.
- **Field validation:**

Placements follow the plugin's templates where they differ from the App. Meta Pixel goes in **Site header**, as Meta recommends.

Placeholders read in capitals (`%%CONTAINER_ID%%`). Snippets added before 2.0 may still have lower-case ones (`%%words%%`). The editor's "Fill in the highlighted values" warning recognises both, and saved code is never rewritten.

| Template | Field | Rule |
|---|---|---|
| GA4 | Measurement ID | `^G-[A-Z0-9]{6,12}$` |
| GTM | Container ID | `^GTM-[A-Z0-9]{4,9}$` |
| Clarity | Project ID | `^[a-z0-9]{8,12}$` |
| Meta Pixel | Pixel ID | `^\d{15,16}$` |
| LinkedIn | Partner ID | `^\d{5,8}$` |
| Org schema | Company name | non-empty |
| Org schema | Website address | `^https://\S+\.\S+$` |

### 4.7 Site files · Import & Export · Settings · Addon Modules
- **Site files:** a list on the left (Live/Off status, unsaved dot), and an editor on the right with a "Serve this file" switch, Discard and Save file.
  - Five files, in this order: robots.txt, ads.txt, app-ads.txt, security.txt (`/.well-known/security.txt`), llms.txt.
  - **Each file has its own switch,** which applies straight away with a toast: "<name> is now live at <path>" / "<name> turned off. WordPress default is used." An empty file cannot be switched on: "Write the file first, then turn it on." On upgrade, files that already had contents stay live.
  - Save file saves only the open file (toast "<name> saved"). ⌘S saves it. Leaving with unsaved edits asks first.
  - The status line reads "Live at <site address><path>" (with a View link), "Off. Turn it on to serve this file." or "Unsaved changes".
  - **robots.txt** has a mode: "Add to WordPress rules" / "Replace them".
  - **Server file:** when a real file at that path answers instead, the list status reads "Server file" (warning dot), with a note in the editor.
  - The text box has line numbers, like the App. Insert example appears while a file is empty.
- **Import & Export:**
  - **Import:** a drop zone (reads ScriptDock, WPCode or Code Snippets JSON), "Copy them over" from another snippet plugin on the site, and a sample.
    - "Copy them over" rows: "<Plugin> is installed on this site" / "N snippets can be copied over. <Plugin> keeps working until you remove it." When that plugin is switched off but its snippets remain: "Snippets from <Plugin> are still on this site" / "N snippets can be copied over."
    - The results modal ("Ready to import", "From <file> · N ready · N need review · N skipped") lists each snippet:
      - **Ready** (green): it comes in switched off. A snippet with the same name as one on the site but different code comes in as "<Name> (imported)", with the note "Same name as an existing snippet · renamed".
      - **Needs review** (red): it loads a script or frame from a domain that is neither the site nor one the library's templates use. It comes in paused, the way code changed outside ScriptDock does. In the list it reads "Imported · loads code from an unknown domain · paused", and the editor banner names the domain. Approving clears it.
      - **Skipped** (gray): the site already has it (same name, ignoring case and spacing, and the same code; trashed snippets don't count), or it is PHP the user may not add.
    - When the file has settings or Header & Footer code: a checkbox, off by default, "Also apply settings and Header & Footer code from this file", and under it a gray line such as "Replaces: Settings, Header, Footer". Only areas with code in the file are replaced. The safe mode key is never imported. The Header & Footer code it replaces is kept, and Header & Footer shows "An import replaced this code" with **Restore the code from before**.
    - Imported snippets always arrive **switched off** and tagged `imported`. Adding them opens Snippets filtered to that tag, with the toast "N snippets imported, all switched off".
  - **Export:** a checklist ("N of M selected", All snippets), an "Include settings and Header & Footer code" switch (never the safe mode key), and **Download N snippets** (JSON). The command-line equivalent is shown under it.
- **Settings:** four groups (Safety, Editor, Access, Data), then **Advanced**, closed until opened. A sticky bar ("All settings saved" / "Unsaved changes", Discard, **Save settings**, ⌘S) saves everything except the Safe mode switch.
  - **Safety**
    - **Safe mode** stops snippets for every visitor. It applies straight away, outside the save bar.
      - Turning it on asks first: "Stop all snippets for every visitor?" / "Analytics and other tracking stop too." with **Turn on safe mode** (destructive) and Cancel.
      - Turning it off needs no confirm; the toast reads "Safe mode is off. Snippets are running again."
      - While it is on, every admin screen shows a notice with a link back here. When wp-config.php forces safe mode, the switch is locked and says so.
    - **Secret safe mode link:** the link, "Opens the site with snippets off for your browser only…", then **Try the link** (new tab) and **Copy link**.
    - Switch off snippets that cause a fatal error.
    - **Email me when something breaks**, with **Send a test** and an address field. With no address, alerts go to the WordPress admin email, shown as the placeholder. Send a test uses the address typed, even before saving.
  - **Editor:** start new snippets in test mode (snippets made in the editor; Library adds keep "Activate now"), wrap long lines, and code size Small / Medium / Large (12 / 13 / 15px). Wrapping and code size apply to **every code editor**: snippets, Pages and Header & Footer, for everyone.
  - **Access:**
    - Administrators: "Always on".
    - **Editors:** "Can edit HTML, CSS and JavaScript. Never PHP."
    - **Shop managers:** "The same as editors: HTML, CSS and JavaScript. Never PHP." Shown only when WooCommerce's role exists.
    - Both are off by default and need `unfiltered_html`. When the role can't post unfiltered HTML on the site (or on a network), its switch is locked with a gray line saying why.
    - The group ends with "Settings and Addon Modules stay with administrators."
  - **What stays admin-only:** Settings, Addon Modules, the setup tour, and applying settings from an import. Editors and shop managers don't see those screens in the top bar or menu.
  - **Data:** keep snippets if ScriptDock is deleted; Welcome tour **Start again**.
  - **Advanced:** admin bar inspector, which content types get page code, serve CSS/JS as files, minify CSS, editor theme default, versions to keep, a new safe mode link (with the wp-config constant), tamper protection (with **Review** when snippets wait; the old "Approve all" button is gone), PHP snippets status, and the version.
- **Addon Modules:** cards for Audience, Devices, Schedule and URL rules, all off by default. Turning one on adds its tab to the editor straight away.
  - Card descriptions: Audience "Show code only to logged-in or logged-out visitors." · Devices "Run code only on desktop, or on mobile and tablet." (the App's "desktop, tablet or mobile" is replaced to match the tab's two choices) · Schedule "Run code on certain days of the week." · URL rules "Also match pages by URL, including ones outside WordPress."
  - Turning a module off hides its tab only; its rules keep running. When N > 0 snippets carry those rules, an Off card adds a gray line under the status: "Rules in **N snippets** keep running." (12px `#6B6C69`; the link is 600 `#C2410C`). The link opens Snippets filtered to those snippets, with a "Module: <name>" chip to clear the filter.

### 4.8 WordPress-side surfaces
- **List table "Code" column** (Pages, Posts, Products, and any other type that has page code):
  - A gradient dot plus a label such as "1 page code · 2 snippets", or "—".
  - **What it counts:** "N page code" is the page code slots with code in them. "N snippets" is non-PHP snippets set to "Only these" that include this page, whether switched on or off (not trashed).
  - Row actions: Edit | **Page code** (`#C2410C`, 600) | then WordPress's own Quick Edit, Trash and View. Clicking the Code cell opens the same modal.
- **Page code modal:**
  - 1000px wide, 600px tall, radius 24px.
  - Slot pills (**Head / Body open / Content / Footer**, with a dot when a slot has code). On Content, a **Position** row (Before content / After content) appears above the editor, with "Prints above or below the page content."
  - Editor (its toolbar shows the code check), "Runs <where> on <title> only" with the hook, "See everything that runs here", and Cancel / the main button.
  - **Save page code vs Done:**
    - From a list, the button reads **Save page code** and saves straight away. The row's Code column updates.
    - From the block editor ("Larger editor"), it reads **Done**: the code goes back into the post and saves with the post's Update, like the box.
  - Saving is blocked while the code has a problem.
- **Block editor:**
  - **Header toggle:** a 36px button with a gradient dot. It opens a 340px sidebar with:
    - the 4 stats, then **Edit page code** (opens the Meta Boxes pane and scrolls to the ScriptDock box);
    - a "Runs on this page, in order" list. The dot is ember for page code and gray otherwise. A page-code row opens that tab in the box (opening the pane first when it is closed); snippets and Header & Footer open in a new tab.
    - Site-wide code **turned off on this page** (including "everything off" from before 2.0) is listed in gray with "Off on this page" and **Change in Pages**.
    - "This page's own code is in the ScriptDock box under the content." and **Full code map in ScriptDock**.
    - The list shows what is saved, and refreshes after each Update.
  - **Bottom meta box: "ScriptDock: page code".** From WordPress 7 meta boxes live in the collapsible **Meta Boxes** pane at the foot of the editor, so the box is there.
    - The box's own first line reads "Runs on <title> only", with an unsaved count.
    - It has WordPress-style tabs (**Head / Body open / Content / Footer**, with dots) plus the hook, the editor, and **Larger editor**. The Content tab adds the same Before content / After content switch above the editor.
    - Under the editor: "N unsaved page code change(s). Update the page to save." or "Page code saves when you update the page."
    - **The code saves with the post's Update button.**
  - **Per-page turn-offs now live in Pages** ("Turn off on this page" / "Turn back on"). The block editor no longer switches site-wide snippets off for one page, and turn-offs made before 2.0 are kept and respected.
- **Classic editor:** keeps its own box, titled "ScriptDock: page code", with the same four tabs and position.
- **Live site with the admin bar:** the snippets' real effects show on the page (promo bar, trust badges, chat bubble, cookie banner, reading-progress bar), and they disappear when a snippet is turned off or safe mode is on.
  - Admin bar menu (400px, dark): a header reading "Code on /path/", the summary, rows with a status dot that link to the editor, "Open in ScriptDock Pages", and the safe-mode toggle.
- **Safe mode landing:** a 600px card with a warning box, "Go to ScriptDock" and "Turn off safe mode".
- **Alert email:** a 520px card with the error block and **Fix it in ScriptDock**. There's also a weekly-summary variant.

### 4.9 Global overlays
- **⌘K command palette:** 640px, grouped into Go to / Actions / Snippets / Pages. ↑↓ moves and ↵ opens.
- **Onboarding:** 720px, 4 steps: Welcome · Save your safe mode link · Bring your snippets (WPCode / file / fresh) · You're ready. It shows on first run and can be restarted from Settings.
  - In the plugin it is a page of its own (the first visit to ScriptDock opens it; Settings → Start again reopens it), drawn as the 720px window on the warm canvas.
  - Step 3 lists each snippet plugin found on the site ("N snippets found on this site"), then "A file from another site" / "JSON export from ScriptDock, WPCode or Code Snippets", then "Start fresh" / "Skip importing for now".
  - Setup never imports by itself: "Review imported snippets" opens Import & Export with that plugin's "Ready to import" list open, and everything arrives switched off.
  - "I've saved it" is always available and records the link as saved for the Overview checklist. "Email it to me at <address>" sits under the link.
- **⌘K palette (as built):** Go to (every screen this person can open), Actions (New snippet; Turn on / Turn off safe mode for every visitor, administrators only, with the same confirm as Settings; Exit safe mode for this browser when the secret link is in use; Export snippets), Snippets, and Pages (pages, posts, products and categories, once something is typed). At most 14 rows.
- **Toast:** an ink pill, bottom-centre, 4s, with an optional **Undo**, `role="status"`.
- **Confirm dialog:** 460px. The destructive button is `#B32D2E`.
- **Esc** closes the top-most overlay. **⌘S** saves the current screen.

---

## 5. Decisions made in this round

1. **Pages rows use 3a, the column table.** Code type is the only coloured label. The old blue, purple and ember source strips, the coloured block borders and the gray section panels are **removed**.
2. **Empty slots are quiet dashed rows** with a "+ Add code" link, not the orange dashed card.
3. **Long names truncate** with an ellipsis and show a full-name tooltip only when truncated.
4. **Block editor:** the per-page code editor is a **bottom meta box**. The sidebar only summarises.
5. **Library:** cards open a **setup modal** (fields, placement, consent, activate) instead of dropping straight into the editor. Customizing uses the editor's Where-it-runs layout. Multi-part templates create **linked snippets** (`group` id), which the editor shows as "Part of …".
6. **Page code has 4 slots, one per section.** This is final and replaces both the earlier 4-slot list (which had "Body closing") and S08's 7 slots.

   | Slot | Section | Hook · priority | Notes |
   |---|---|---|---|
   | Head | Head | `wp_head` · 50 | CSS and JS can go here as `<style>` / `<script>` |
   | Body open | Body open | `wp_body_open` · 20 | |
   | Content | Content | `the_content` · before or after · 10 | One slot with a **Before content / After content** switch (default After) |
   | Footer | Footer | `wp_footer` · 15 | Late scripts go here. There's no separate "Body closing" slot |

   The same 4 slots and the same Content switch appear in every place page code is edited: the Pages screen, the block editor's bottom box, the Page code modal and the list-table row action. S08's separate CSS and JS slots are dropped.

---

## 6. State model (as implemented in the App prototype)

```ts
Snippet {
  id; name; desc; type: 'HTML'|'CSS'|'JavaScript'|'PHP';
  place: 'head'|'body'|'footer'|'before'|'after'|'everywhere'|'front'|'admin';
  scope: 'all'|'pick'|'except'; pages: string[]; prio: number;
  active: boolean; test: boolean;
  status: 'ok'|'error'|'review'; errLine?; errMsg?; errWhere?; reviewLine?;
  tags: string[]; code: string; consent?: 'Statistics'|'Marketing'|null;
  group?: string; groupName?: string;            // linked library parts
  aud?; devices?; sched?; days?; url?;           // module rules
  revs: { when, by, note, code }[]; trashed?: boolean; upd: number;
}
PageCode = Record<itemId, Partial<Record<'header'|'body'|'content'|'footer', string>>>
PagePos  = Record<itemId, 'before'|'after'>        // Content slot position, default 'after'
Globals  = { header, body, footer }
Settings = { safeMode, autoDisable, emailAlerts, email, testDefault, lineWrap, fontSize, roleEditor, roleShop, keepData }
Modules  = { audience, devices, schedule, url }
SiteFile = { id, name, path, on, code }
```

Resolved page plan, one block per row in Pages:
`{ source: 'global'|'snippet'|'page', id, name, type, section, hook, priority, status: 'runs'|'conditional'|'skipped', reason?, condition?, scopeText, sharedWith[], editable, code }`.
Sort by section (head → body → content → footer), then by priority.

Skip reasons, in order of precedence:
1. safe mode on
2. excluded by an "All except" rule
3. paused for review
4. snippet turned off

**Lint rules used in the prototype:** HTML checks `<script>`/`<style>` open/close balance. CSS, JS and PHP check bracket balance, ignoring strings and `//` comments. The real build should use proper parsers (server-side `php -l`).

---

## 7. Sample data

**Lumen Coffee Roasters** (WooCommerce), with admin Maya Chen. Keep it, so states read the same as the designs.

**Snippets:**

| Snippet | Type | State and rules |
|---|---|---|
| GA4 tag | HTML | head, all |
| Returning-customer discount | PHP | **error** on line 11 (the `wc_get_customer_order_count()` call; ScriptDock stores PHP without the `<?php` line the prototype shows, so its line 12 is line 11) |
| Hotjar (old) | HTML | **review**; line 12 loads cdn-stats-collect.xyz |
| Reading progress bar | HTML | body, 4 posts, test mode |
| Chat widget (Crisp) | JS | footer, except cart/checkout |
| Pricing page tweaks | CSS | |
| Cookie consent | JS | |
| Meta Pixel | JS | |
| Trust badges | HTML | after content, 4 pages |
| Autumn sale promo bar | HTML | before content, off |
| Pricing FAQ schema | HTML | |
| Plan comparison styles | CSS | |

**Pages with their own page code:** Pricing, About, Contact, Wholesale, Order received, Cold brew post, Ethiopia Yirgacheffe, Coffee beans category.

---

## 8. Design tokens (quick reference)

Full tables are in `reference/ORIGINAL HANDOFF README.md`.

```css
.sd-app {
  --sd-ember-50:#FFF4EC; --sd-ember-100:#FFE6D5; --sd-ember-200:#FFCDA8; --sd-ember-500:#FF6400; --sd-ember-600:#E25300; --sd-ember-700:#C2410C; --sd-ember-800:#913C05;
  --sd-ink-900:#111111; --sd-gray-700:#4F504D; --sd-gray-600:#6B6C69; --sd-gray-400:#8F8E8A; --sd-gray-300:#D9D8D4; --sd-gray-200:#E7E5E1; --sd-gray-100:#F3F2EF; --sd-gray-50:#F9F8F6; --sd-white:#FFFFFF;
  --sd-success:#00A32A; --sd-success-text:#007017; --sd-success-bg:#EDFAEF;
  --sd-warning:#DBA617; --sd-warning-text:#8A6100; --sd-warning-bg:#FCF9E8;
  --sd-danger:#D63638;  --sd-danger-text:#B32D2E;  --sd-danger-bg:#FCF0F1;
  --sd-gradient-dot: linear-gradient(135deg,#FB8E01 0%,#FF6400 55%,#FE6100 100%);
  --sd-gradient-headline: linear-gradient(90deg,#1E160F 0%,#562B0C 20%,#913C05 40%,#DD5701 65%,#FD6B00 82%,#F79C02 100%);
  --sd-font-sans:'Plus Jakarta Sans',system-ui,sans-serif; --sd-font-mono:'JetBrains Mono',ui-monospace,monospace;
  --sd-radius-pill:999px; --sd-radius-card:20px; --sd-radius-modal:24px; --sd-radius-editor:16px; --sd-radius-input:12px;
  --sd-shadow-sm:0 1px 2px rgba(17,17,17,.06); --sd-shadow-md:0 8px 24px rgba(17,17,17,.06); --sd-shadow-lg:0 24px 48px rgba(17,17,17,.10);
}
```

- **Type chips:** HTML `#BE2D48`/`#FDECEF` · CSS `#1B63B0`/`#E8F2FC` · JS `#8A6A00`/`#FFF6D6` · PHP `#5B4BC4`/`#EFEDFB`.
- **Code syntax (light):**
  - comment `#6B6C69` italic
  - string `#C2410C`
  - tag `#BE2D48`
  - keyword/number `#5B4BC4`
  - text `#111111`
- **Type scale:** 40/44 800 · 28/34 800 · 20/28 700 · 16/24 700 · 14/22 · 13/20 · 12/16 · 11/16 700 +0.08em uppercase · mono 12–13/22.
- **Spacing:** 4px base. Cards pad 18–22px. Table rows are 48px (Pages) and 64px (Snippets).
- **Motion:** 120 / 200 / 300ms, `cubic-bezier(.2,.8,.2,1)`. Nothing moves or grows on hover (2.0.0 review). Cards darken their border to ink. Filled buttons (primary, accent, destructive) get a soft `0 0 0 3px #E7E5E1` ring, and the white button on ink a `rgba(255,255,255,.22)` one. Pressed buttons change colour only. The toast enters over 180ms.
- **Colours outside the token set are allowed only on WordPress-owned surfaces:**
  - `#1E1E1E`, `#2C3338`, `#3C434A`
  - `#F0F0F1`, `#C3C4C7`, `#A7AAAD`, `#50575E`
  - `#2271B1`, `#72AEE6`, `#3858E9`
  - `#DDDDDD`, `#E0E0E0`, `#1D2327`
  - The live-site mock palette.

---

## 9. Implementation checklist for Claude Code

- [x] Tokens as CSS custom properties under `.sd-app`. Fonts bundled locally.
- [x] Top bar, More menu, WordPress submenu order (§3).
- [x] Shared `Switch`, `TypeChip`, `PrimaryButton`, `CodeEditor` (with lint gutter), `Toast` (with Undo), `ConfirmDialog`.
- [x] Snippets list with filters, bulk actions, row menu and trash.
- [x] Snippet editor (S04b) with Where it runs, module tabs, history, review flow, library-group bar and placeholder warning.
- [x] **Pages screen with 3a rows** (§4.4), including truncation tooltip, auto-open plus focus on Add code, and one save for all changes.
- [x] Library setup modal (§4.6), with validation, Customize, multi-part linked snippets and consent.
- [x] Header & Footer, Site files, Import & Export, Settings, Addon Modules.
- [x] WordPress surfaces: list column plus row action, Page code modal, block editor sidebar plus bottom meta box, Plugins row, admin bar menu.
- [x] Safe mode (link landing, banner, admin bar pill), alert email.
- [x] ⌘K palette, ⌘S save, Esc closes overlays, unsaved-changes guard on every editor screen.
- [x] A11y pass: focus ring, roles (`switch`, `tablist`, `dialog`, `tooltip`, `alert`, `status`), and `aria-label` on icon buttons.

## 10. Open questions (carried over)

1. ~~Slot list~~ **Decided:** 4 slots (Head, Body open, Content with Before/After, Footer). See §5.6.
2. ~~Per-page on/off switch for site-wide snippets inside Pages?~~ **Built:** a "Turn off on this page" link on site-wide rows (confirm, then Undo); skipped rows read "Not running here: turned off on this page" with "Turn back on".
3. ~~Visitor-dependent conditions in the admin~~ **Built:** they always show "Conditional", and Running includes them ("Includes N conditional"). "Test as me" opens the page with unsaved page code, for the current user only.
4. ~~Storage for term-archive page code~~ **Built:** term meta, for categories, tags and product categories, without a Content slot.
5. ~~Load-order resolution~~ **Built:** simulated from ScriptDock's own data, evaluating page rules against a simulated query for that page.
6. **Update the design files to match the build** (decided in build step 1):
   - **Off switch edge:** the off switch keeps a 1px `#8F8E8A` (gray-400) edge, which is 3.3:1 on white. The prototype's `#D9D8D4` edge is 1.4:1 and fails the §2 rule that controls must be ≥ 3:1.
   - **Locked switch:** the knob stays on its own side (on or off) with a padlock inside, over a `#F3F2EF` track with a dashed gray-400 edge. The prototype centres the knob, which hides whether the snippet is on.
   - **Destructive buttons:** they use `#B32D2E` everywhere (6.6:1 with white text), not `#D63638` (4.4:1, which fails AA).
7. **Update the design files to match the build** (decided in build step 2):
   - **Narrow top bar, collapse order:** the top bar steps down only as far as it has to.
     1. When the full row doesn't fit (from about 1180px with the WordPress menu open), the ⌘K search pill becomes a 40px round search button.
     2. If it still doesn't fit (about 1100px), the **Header & Footer** tab moves to the top of the More menu. More then shows the active dot while Header & Footer is open.
     3. At 782px and below, the bar becomes logo + menu button + round New button. The menu lists all nine screens: the five tabs, a divider, then the four More screens.
8. **Update the design files to match the build** (decided in build step 3):
   - **Status counts:** Active and Inactive count only snippets with no error and nothing to review. A snippet with an error is counted under Errors, and one changed outside ScriptDock under Needs review. All = Active + Inactive + those.
   - **Devices tab:** two choices, **Desktop** and **Mobile and tablet**. WordPress tells phones and tablets apart from desktops, but not from each other.
   - **PHP hook line:** PHP placements read `plugins_loaded · PHP`, which is when PHP snippets really run (not `init`, `wp` or `admin_init`).
   - **Editor bar:** it stays pinned under the top bar while the page scrolls, so Save snippet is always in reach. The rail sticks below it.
   - **Bulk bar:** Turn on · Turn off · Export · Move to trash (Restore in Trash), then Clear. Export downloads the same JSON as Import & Export, for the selected rows only.
9. **Update the design files to match the build** (decided in build step 12, the 2.0.0 release pass):
   - **Small gray text:** text the prototype draws in `#8F8E8A` (gray-400, 3.3:1) is built in `#6B6C69` (gray-600, about 5:1 on the warm canvas) so it meets the §2 text rule: the Pages section index `01`, the row `#` number, the empty-slot hook line, and the "AND" label in Advanced rules. Skipped row names use `#4F504D`. `#8F8E8A` stays for icons, chevrons and the off-switch edge, which only need 3:1.
   - **Setup window:** it sits in the normal admin page, with the WordPress menu still usable, so it is a labelled section rather than a modal dialog. Moving to the next step puts keyboard focus on the new step's heading.
