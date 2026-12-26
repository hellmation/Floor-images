# UAE Code Championship: UX audit and upgrade, version 1.2

23 December 2026. Covers the single-file tool `UAE-Code-Championship.html`.

## 1. Summary

Version 1.2 adds the Assessment Readiness Guide as a page of the tool, makes the tool faster to move around in, and clears every fault the automated accessibility check found. No scoring rule, stored data, permission, export or start-up step was changed.

| Measure | Before (1.1) | After (1.2) |
|---|---|---|
| Pages with accessibility faults (automated check, English, light theme) | 17 of 17 | 0 of 18 |
| Pages with accessibility faults (Arabic, dark theme) | not checked before | 0 of 18 |
| Menu items hidden on a 1440 × 900 screen (admin) | 1 ("Admin") | 0 |
| Ways to reach a code you worked on earlier | browse or search by number | plus "Recently opened" on Home and in search |
| Keyboard shortcuts | Ctrl K, Alt + arrows | plus `/`, `?`, and `G` then `H` `M` `B` `D` `S` |
| Regression tests | 28 pass | 28 pass, plus 5 new test scripts |

## 2. Who uses the tool

| Role | Main job in the tool | Pages used most |
|---|---|---|
| Evaluator | Answer requirements, attach evidence, reply to clarifications | Home, My work, Code page, Evidence guidelines |
| Reviewer | Accept or return answers and evidence | Review, Code page, Evidence archives |
| Admin | Assign codes, manage cycles and people, report | All pages, Admin, Management brief |
| Viewer / manager | Read progress and standings | Dashboard, Management brief, Standings |

## 3. Benchmarks and what was taken from each

| Source | Principle taken | Where it shows in 1.2 |
|---|---|---|
| SAP Fiori design principles: role-based, adaptive, simple, coherent, delightful | Show each role only what it needs; keep the home page the entry point | Evaluators keep their short menu; new "Guidance" group is the same for every role |
| GOV.UK "Complete multiple tasks" pattern and task list | A list of tasks with a plain status beside each, and a count of what is done | Quick check in the readiness guide: tick boxes with a "2/3" count per group |
| VS Code command palette guidelines; Superhuman's write-up on command palettes | One search for navigation and actions; group results; show the shortcut beside the action | Search now has Recently opened, Pages, Actions and Codes, with shortcut hints |
| Atlassian, SAP Fiori and Carbon empty-state guidance | Say what is empty and what to do next; one small illustration, never several on a screen | New illustrated empty state, used once per page |
| WCAG 2.2 level AA | Contrast 4.5:1, labelled controls, bypass blocks, page titled, target size 24 px | See section 4 |

The look of the tool (FTA brand colours, status colour coding, Arabic and English fonts) was kept.

## 4. Audit findings

Method: automated WCAG 2.x A and AA check (axe-core) on all 17 pages, visual review of the main pages at 1440 × 900, 1180 and 390 wide in both languages and both themes, and a walk through the navigation as admin and as evaluator.

| # | Finding | Where | Severity | Status |
|---|---|---|---|---|
| 1 | Gold text on the soft gold tint had contrast 4.49:1; the rule is 4.5:1 | Active menu item, active tabs, gold pills: every page | Serious | Fixed. Gold ink is one step darker (4.71:1). The brand gold is unchanged |
| 2 | White count on a gold badge had contrast 3.14:1 | Active filter tabs | Serious | Fixed. Badge uses the dark gold ink (5.5:1) |
| 3 | Grey text in the dark theme had contrast 3.6 to 4.2:1 on tinted panels | Dark theme, every page | Serious | Fixed. Grey is one step lighter (4.5:1 or more on every surface) |
| 4 | Menu resize handle had no value for screen readers | Every page | Critical | Fixed |
| 5 | Chart segments had a name but no role | Home, My work, Dashboard | Serious | Fixed |
| 6 | Heat-map cells and the Refresh button were announced with a name that differed from the visible text | Dashboard, Fulfilment, Review | Serious | Fixed |
| 7 | File input sat inside a button; two selects had no label | Code page, Admin | Critical | Fixed |
| 8 | A switch sat inside the "More analytics" header, a button within a button | Dashboard | Serious | Fixed. The switch moved next to the charts it changes |
| 9 | Three "how is this calculated" marks were 21 px; the minimum is 24 px | Dashboard | Serious | Fixed |
| 10 | No way to skip the menu with the keyboard | Every page | Moderate | Fixed. "Skip to the content" is the first Tab stop |
| 11 | Every browser tab had the same title | Every page | Moderate | Fixed. Title is the page name, or the code number |
| 12 | "Admin" was cut off at the bottom of the menu on a 900 px high screen, with no sign that the menu scrolls | Menu | Moderate | Fixed. Tighter spacing on short screens, and a soft shadow when the menu scrolls |
| 13 | Evidence guidelines sat under "Work" though it is reading, not work | Menu | Low | Fixed. New "Guidance" group |
| 14 | Search showed pages only until a code number was typed; no memory of recent codes | Search | Moderate | Fixed |
| 15 | Long pages (Browse has 371 rows) had no way back to the top | Browse, Review, Evidence archives | Low | Fixed. Back-to-top button after scrolling |
| 16 | Empty lists showed an icon in a circle | 14 places | Low | Fixed. Illustrated empty state |
| 17 | On a 1366 × 768 laptop the admin menu still scrolls (about 90 px hidden) | Menu | Low | Open. Shadow shows it scrolls. See recommendation 2 |
| 18 | On a phone the evidence archive table scrolls sideways | Evidence archives | Low | Open, as before |
| 19 | Dashboard is long: results, readiness, departments, heat map, trend and more on one page | Dashboard | Moderate | Fixed in v1.3. The dashboard now has an Executive view and an Analyst view; every card is in exactly one of them |

## 5. What changed

**Assessment readiness guide (new page).** The five-page PDF is now a page under Guidance, in Arabic and English, in both themes, and it prints on four A4 pages.
- The three assessor questions, the four alignment checks and the six quick checks for leaders and teams are tick boxes. Ticks are saved on the person's own computer and nobody else sees them.
- Each of the four reasons has an "In this tool" note that links to the page that helps with it. These notes are additions and are marked as such.
- "Original PDF" downloads the file exactly as supplied. The check confirmed the download is byte-for-byte identical.
- Home shows one assessor question each day and links to the guide. Evidence guidelines link to it too.
- The PDF gives the five angle questions in Arabic only and the golden thread steps in English only. The other language was translated for the page, and the page says so.

**Navigation.**
- Menu: new Guidance group with Evidence guidelines and Assessment readiness guide, for every role.
- Search (Ctrl K or `/`): Recently opened codes, Pages, Actions (switch language, dark or light theme, Export Excel, Refresh data, Print this page, Keyboard shortcuts) and Codes. Actions are found by their name in either language.
- Home: "Recently opened" codes under Next actions.
- Keyboard: `/` search, `?` list of shortcuts, `G` then `H` Home, `M` My work, `B` Browse, `D` Dashboard, `S` Standings. Shortcuts use the physical key, so they work on an Arabic keyboard layout, and they do nothing while typing in a field.
- Skip link, page titles, back-to-top button.

**Visual.**
- A drawn "golden thread" illustration on the readiness guide, in the brand gold, mirrored for Arabic.
- Illustrated empty state.
- No photographs were added. No approved FTA photography was available, and generated pictures of buildings or people would not be authentic for a government tool. See recommendation 5.

## 6. Navigation structure now

| Group | Pages | Roles |
|---|---|---|
| Work | Home, My work, Browse the code, My notes (evaluators also: Evidence archive - FTA Focal points) | All |
| Guidance | Evidence guidelines, Assessment readiness guide | All |
| Insights | Dashboard, Management brief, Fulfilment, both Evidence archives, Standings | Admin, viewer. Evaluators reach these as tabs under "Follow-up" |
| Administration | Review; Project mapping, Cycles, Admin | Reviewer; admin |

## 7. Design system in use

The tool already had one set of design tokens in `app/src/index.css`. Version 1.2 keeps it and adds to it.

| Token group | Values |
|---|---|
| Brand colours | Gold, red, green, blue and grey from the FTA brand manual |
| Status colours | Green approved or yes, amber partial or draft, red no or returned, blue submitted, purple clarification. Unchanged |
| Type | Inter and Roboto for English, Tajawal and Noto Kufi Arabic for Arabic. Unchanged |
| Shape | Radius 8, 12 and 18 px; three shadow levels |
| New components | Skip link, back-to-top, search section and row, shortcut list, empty-state illustration, readiness guide blocks |

## 8. Test results

| Test | Result |
|---|---|
| Accessibility check, 18 pages, English light | 0 faults |
| Accessibility check, 17 pages, Arabic dark; samples in English dark and Arabic light | 0 faults |
| Readiness guide: no overflow at 1440, 1180 and 390 wide, both languages | Pass |
| Readiness guide: ticks kept after leaving the page; keyboard focus stays on the box; Clear ticks works | Pass |
| Readiness guide: prints on 4 pages in both languages, no blank page | Pass |
| Original PDF download identical to the supplied file | Pass |
| Search: recent codes, page by English or Arabic name, code by number, each action | Pass |
| Shortcuts ignored while typing in a field or while a window is open | Pass |
| Evaluator: menu shows Guidance; all four links from the guide open | Pass |
| 28 earlier regression tests (scoring, standings, evidence archives, review, exports, print page counts) | Pass |

All tests ran on made-up data in a test browser. Not tested: a real screen reader, real shared drives, and real users.

## 9. Recommended next steps, in order

| # | Recommendation | Why | Size |
|---|---|---|---|
| 1 | Watch three evaluators and one reviewer do a normal task, and time it | Real use will show what the audit cannot | Half a day |
| 2 | Let the menu collapse to icons | Fits every laptop screen and gives tables more room | Done in v1.4 |
| 3 | Split the dashboard into an executive view and an analyst view | One long page serves neither managers nor analysts well | Done in v1.3 |
| 4 | Saved views on Browse and Review ("My high-impact codes without evidence") | Filters are remembered, but only the last set | Done in v1.5 |
| 5 | Supply approved FTA photographs for the sign-in and Home pages | Gives the tool an identity that generated pictures cannot | Small once photos exist |
| 6 | Board view of My work by status | Quicker to see what is stuck | Medium |
| 7 | Test with a screen reader in Arabic and English | The automated check finds about half of accessibility problems | Half a day |

## Sources

- SAP Fiori design guidelines, launchpad home page: https://www.sap.com/design-system/fiori-design-web/v1-154/foundations/integration-and-services/sap-fiori-launchpad/home-page
- SAP Fiori, designing for empty states: https://www.sap.com/design-system/fiori-design-web/v1-148/foundations/best-practices/global-patterns/designing-for-empty-states
- GOV.UK Design System, complete multiple tasks: https://design-system.service.gov.uk/patterns/complete-multiple-tasks
- GOV.UK Design System, task list: https://design-system.service.gov.uk/components/task-list
- VS Code UX guidelines, command palette: https://code.visualstudio.com/api/ux-guidelines/command-palette
- Superhuman, how to build a remarkable command palette: https://blog.superhuman.com/how-to-build-a-remarkable-command-palette/
- Atlassian Design System, empty state: https://atlassian.design/components/empty-state
- Carbon Design System, empty states pattern: https://carbondesignsystem.com/patterns/empty-states-pattern/

## Update, v1.3: dashboard split

The dashboard is now two views of the same data, chosen with a switch under the page title. No calculation changed and no card was removed.

| View | For | Contents |
|---|---|---|
| Executive (opens first) | Managers | Results of the whole Code; what needs attention (timeline, needs your action, risks); results by department; compliance by pillar; trend across cycles |
| Analyst | The team | Performance by evaluator; code pipeline; answers by impact level; answers by department; evidence coverage; evidence by department; by project; points lost; sub-pillar heat map; top gaps |

- The tool remembers the last view used. "Everything answered / Approved only" and "Compare with" apply to both views and are kept when switching.
- The search box has two new entries: "Dashboard: Executive view" and "Dashboard: Analyst view".
- "PDF report" prints the view on screen, and the printed header names it. To print everything, print each view.
- The "More analytics" fold is gone; its charts are now part of the Analyst view, always visible.
- Trend chart: the two end labels no longer print on top of each other when the values are close.

Checks on made-up data in a test browser: the 17 cards of the old dashboard were compared with the two views one by one (17 found, text identical, none shown twice); no sideways scroll at 1440, 1180 and 390 px in English and Arabic; automated accessibility check clean for both views in both languages and both themes; all earlier regression scripts pass.

## Update, v1.4: collapsible menu

On desktop widths the side menu can shrink to a 64 px strip of icons, which gives tables and charts about 184 px more width at the default menu size.

- Three ways to collapse or expand: the button at the start of the top bar, the `[` key, or the search box ("Collapse the menu to icons" / "Expand the menu").
- Collapsed, each icon shows its page name beside it on hover and on keyboard focus. The names stay available to screen readers.
- The choice is remembered on the computer. A menu width set by dragging comes back when the menu is expanded again.
- On phones and tablets nothing changes: the menu is still a drawer with full names.
- Collapsed, the full administrator menu (16 links) fits a 1366 x 768 laptop screen without scrolling.

Checks on made-up data in a test browser: button, key and search in English and Arabic, light and dark, administrator and evaluator; automated accessibility check clean on 12 pages with the menu collapsed; all earlier regression scripts pass.

## Update, v1.5: saved filters, and two faults found on the way

**Saved filters.** A person can keep a page's filters under a name and return to them with one click.

- Where: Browse the code, My work, Review, and both Evidence archives. The button "Saved filters" sits in the filter bar (on Review, in the page header, where it also keeps the tab).
- Saving: choose filters, open "Saved filters", type a name, Save. Saving under an existing name updates it. Up to 12 per page.
- Returning: from the same button, or from the search box, where saved filters have their own section.
- Browse offers three ready-made ones: "High impact, not started", "My returned codes", "Waiting for review".
- Saved filters are personal and stay on the computer (browser storage). They are not written to the shared folder and other people do not see them.
- On Review, choosing a saved filter clears any ticked rows, as changing a filter there already does.

**Fault fixed: typing in dialogs.** In every dialog with a text box (PDF report name, reason for returning codes, password, cycle details), the focus jumped to the Close button after each typed character, so only the first character was kept unless the person clicked back into the box. The dialog now sets its focus once, when it opens, on the first control of its body.

**Fault fixed: contrast of "Reset filters".** With a filter on, the button was white on bright gold (3.14:1). It now uses the dark gold of the primary buttons (5.5:1).

**Assessment readiness guide.** Four Arabic lines were reworded at the owner's request ("التميز والريادة" in three lines, "ملفاتكم" in one), with their English lines adjusted to match. The downloadable original PDF is unchanged and still carries the earlier wording.

Checks on made-up data in a test browser: save, reapply, update and delete on each page (the Evidence archive with a simulated folder); search box; a second person on the same computer sees none of the first person's filters; phone width in Arabic; automated accessibility check clean with the dialog open; typing checked in two existing dialogs; all earlier regression scripts pass.

## Update, v1.6: "Introducing the Code", a workshop page

A new page in the Guidance group, written as material for a guidance session. It is one long scroll of fourteen scenes, and it can also be run as a presentation.

**What it covers.** What the Code is; the Code in numbers; the eight pillars; from pillar to requirement, with a real code (1.6.2); why it matters; impact level and points, with a small calculator to try; the three parts of evidence; roles; five things asked of focal points; the purpose as a cycle; a suggested one-hour workshop plan with three activities and discussion questions; a five-question quiz; next steps.

**Where the content comes from.** The wording on the Code's structure, scoring, evidence, roles and purpose follows the awareness session already in use. Every number is counted from the Code's data in the tool. The workshop plan, the activities and the quiz are suggestions written for this tool, and the page says so.

**Pictures.** Four satellite views: the Dubai coast, the red dunes east of Dubai, Abu Dhabi island and its mangroves, and Palm Jumeirah. They come from Copernicus Sentinel-2 open data (acquired 8 November 2026), cropped and lightly colour-graded, and are credited on the page. Photographs from Wikimedia Commons and Unsplash could not be used: both sites refuse automated downloads from the build machine. Ground-level photographs can be added later if they are supplied with permission to reuse.

**Motion.** Titles arrive word by word; images drift slowly and zoom with the scroll; a light sweep crosses them; cards rise in sequence and lift on hover; the numbers count up; the pillars scene stays in place while the scroll walks through the eight pillars; the cycle ring draws itself and a dot orbits it; the calculator result and the quiz answers react. A thin line under the top bar shows how far the reader is. All motion uses transform and opacity, and all of it is switched off when the computer asks for reduced motion.

**Presenter view.** "Start the session" shows one scene per screen, in full screen where the browser allows it. Arrow keys, space, Page Up and Page Down, Home and End move through the scenes; in the pillars scene they step through the eight pillars first. A control bar gives previous, stop, play or pause (automatic advance), next, four speeds, a progress line and the scene name; it hides after four quiet seconds. A scene that is taller than the screen is scaled down to fit. Esc leaves and returns to the same scene.

**Also.** Chapter dots at the side jump between scenes. "Print the handout" prints the page without pictures, 13 A4 pages. The page is in the menu for every role and in the search box in both languages. The colour coding and the fonts are unchanged.

**Size.** The single file grows from 3.4 MB to about 5.3 MB, almost all of it the four pictures.

Checks on made-up data in a test browser: every scene in English light and Arabic dark at 1440 x 900 and 1366 x 768; presenter view at 1366 x 768 and 1920 x 1080 (every scene fits above the control bar); phone width 390 (no overflow); reduced motion; print; calculator and quiz results; links; search; an evaluator's view; automated accessibility check clean in both languages and themes; all earlier regression scripts pass. Not checked: a real projector, a screen reader, or a browser older than 2023.

## Update, v1.7: Evidence guidelines as a workshop page

The Evidence guidelines page now works the way "Introducing the Code" does: eleven scenes in one scroll, with motion, photographs and a presenter view. Both pages run on one shared engine.

**What it covers.** The five steps for judging a requirement; the four answers; the three things evidence proves; strong or weak evidence, and protecting the data; the seventeen types in numbers; the types in five families; a practice quiz; a suggested 45-minute workshop plan with three activities; the full searchable list of types; next steps.

**What did not change.** The wording of the guidance and of every type is the wording already in the tool. The full list keeps its search, "Open all", and the codes that use each type. The label under a criterion on a code page still opens its type here. Nothing on this page changes an answer or a score.

**What is new and is my arrangement, not text from the UAE Code.** The five families (On paper, What the customer sees, By the numbers, Behind the service, In the field), the workshop plan and activities, and the quiz. The quiz shows four real monitoring criteria from the Code (codes 2.4.8, 1.4.1, 8.6.3 and 1.9.6) and asks which evidence fits; the choices are the tool's own "best evidence" lines. The page says this.

**Photographs.** Seven photographs from the Open Images set, each listed there under the Creative Commons Attribution 2.0 licence with its author and source page: a library aisle, book stacks, a fountain pen on a written page, a keyboard, a measuring dial, a padlock with its key, and a lobby. They are cropped and lightly colour-graded, credited on the page with links to the source pages, and none shows a person. They are 1,024 pixels wide, so where one fills the screen it is softened on purpose, and elsewhere they sit in frames. The licence is taken from the set's own listing; the source pages could not be opened from the build machine to check it again. The Unsplash research dataset was downloaded and then deleted unused, because its terms do not allow republishing.

**Motion.** A collage of five photographs that rises in and drifts with the scroll; word-by-word titles; a line that draws through the five steps; bars that grow while their figures count up; a scene that stays in place while the scroll walks through the five families, with the photograph cross-fading; cards that arrive in sequence; a quiz that reacts. All of it is off under reduced motion.

**Presenter view.** The same as on the introduction page. The full list of types is the one scene that scrolls instead of being scaled to fit.

**Also.** Choosing a bar or a family card opens that type in the full list. "Print the guidelines" opens every type first, then prints (16 A4 pages, without photographs or the quiz). The single file grows from about 5.3 MB to about 6.0 MB.

Checks on made-up data in a test browser: every scene in English light and Arabic dark at 1440 x 900 and 1366 x 768; presenter view at 1366 x 768 (every scene fits, keys, auto-play, stop, Esc); the link from a code page; bars, cards, search, open all; the quiz; phone width 390 (no overflow); reduced motion; print; an evaluator's view; automated accessibility check clean in English light, English dark and Arabic dark; the introduction page retested after the engine was shared; all earlier regression scripts pass. Not checked: a real projector, a screen reader, or a browser older than 2023.

## Update, v1.8: photographs that match their slides

The request was that the floating photographs on the Evidence guidelines page were not relevant enough to the text beside them. Six of the seven were replaced so that each one shows the subject of its slide. No wording, numbers, or behaviour changed.

| Where | Before | Now |
|---|---|---|
| On paper | A fountain pen on a handwritten page | Shelves and drawers of colour-coded records |
| What the customer sees | A keyboard | Hands using a service website on a tablet |
| By the numbers | A humidity dial | A stopwatch held in a hand |
| Behind the service | A padlock on a door | Racks of equipment in a data centre |
| In the field | The lobby of a residential building | A waiting area with rows of seats |
| Background of "Three things the evidence proves" | Library book stacks | A wall of filing cabinets |

The library aisle behind the opening and closing scenes stays. The opening collage uses the same five family photographs, so it previews the families.

**Caption on each frame.** Each family photograph now carries a short line that says what it shows ("Records kept in order", "A service as the customer sees it", "Time, measured", "The systems behind the service", "A waiting area in a service centre"), above the photo credit.

**Source and licence.** As before: the Open Images set, where each photograph is listed under the Creative Commons Attribution 2.0 licence with its author and source page. The authors and links are on the closing scene. The licence comes from that listing; the original pages were not opened to confirm it. Photographs with recognisable faces were left out of the search, and photographs with a maker's name in view were turned down (one stopwatch was swapped for this reason). The tablet photograph shows a real website from its owner's own event; it is the least neutral of the six.

**What could not be found.** A photograph of a staffed service counter without recognisable people, and one of a chart or dashboard that was a photograph and not a screen capture. The waiting area and the stopwatch stand in for those. Photographs supplied by the Authority would be better than both.

**Layout corrections found while checking.** On shorter screens the text of a family could run into the row of tabs above it or past the bottom of the frame, mostly in Arabic. The heading now scales with the height of the screen and the cards tighten on short screens. Measured for all five families in both languages at 1280×720, 1366×768, 1440×900, 1536×864, 1600×900, 1680×1050, 1920×1080 and 2560×1440: the text sits clear of the tabs and the bottom in every case.

**Size.** The file is 6.02 MB (5.96 MB before).

**Checked.** On made-up data in a test browser: the page in English light and Arabic dark; the presenter view in English at 1366×768 and Arabic at 1280×720; deep links, bars, search, quiz, credits, print (16 pages), reduced motion, evaluator account, phone width; automatic accessibility checks clean in English light, English dark and Arabic dark; the 40 existing regression scripts on the final build (39 passed in the parallel run; the saved-filters script passed when run on its own, a known timing effect of running several test browsers at once).

## Update, v1.9: pictures chosen by the subject of the slide, with the team's own photographs

The rule given for choosing a picture: it shows what the slide talks about. Time gets a watch, reports get modern graphs, evidence gets documents. Four photographs were supplied by the project team and are used where they fit.

| Where | v1.8 | Now |
|---|---|---|
| On paper | Shelves of records (Open Images) | Supplied: forms and documents on a desk beside a laptop |
| By the numbers | A stopwatch (Open Images) | Drawn for this tool: a rate ring, a watch face, bars with a trend line, and a zero. One for each of the four types in the family |
| In the field | A waiting area (Open Images) | Supplied: a customer at the reception desk of an FTA centre |
| Closing scene | Text only | Supplied: the entrance of an FTA centre, as a framed picture beside the text |
| Introducing the Code, opening | Satellite image of the Dubai coast | Supplied: the Dubai skyline |

"What the customer sees" (a service website on a tablet) and "Behind the service" (a data centre) are unchanged.

**The figures graphic.** It is a drawing, not a photograph, so it stays sharp at any size. The second hand moves and the line draws in; both stop when the device asks for reduced motion. Its numbers are made up, and the caption says so ("Illustration, not real figures").

**How the supplied photographs were handled.**
- Reception: cropped to the counter, the customer and the two members of staff. The state emblem, the flag and the framed portraits on the wall are outside the crop. The picture looks computer-generated rather than photographed, so the caption calls it an illustrative image and does not present it as a real centre.
- Desk and forms: the file received is small (764 pixels wide), so it is slightly soft in the large frame.
- Entrance: used at its original size.
- Skyline: enlarged from 1280 to 1920 pixels wide to fill the opening scene.

**Credits.** Captions and the closing credits say "supplied by the project team" for these four. Three Open Images photographs were removed (records shelves, stopwatch, waiting area) along with their credits; four remain.

**Publishing the supplied photographs.** Where each came from is not known to me. The repository is public, so the question was put to the owner before this version was pushed; the owner confirmed they may be published there.

**Size.** The file is 5.88 MB (6.02 MB in v1.8).

**Checked.** On made-up data in a test browser: both workshop pages in English light and Arabic dark; presenter view in English at 1366×768 and Arabic at 1280×720 and 1366×768 (every scene fits above the controls, the full list scrolls by design); family text clear of the tabs and the bottom at six screen sizes in both languages; deep links, search, quiz, print (16 pages for the guidelines, 13 for the introduction), reduced motion, evaluator account, phone width; automatic accessibility checks clean on both pages in English light and Arabic dark; the 40 regression scripts (39 passed in the parallel run, the menu script passed when run on its own, a timing effect of several test browsers at once).

## Update, v1.10: side menu in the order guidance, actions, results

The request: put the sections of the side menu in the order guidance first, then the action pages, then the results.

| Order | Before | Now |
|---|---|---|
| 1 | Work (Home, My work, Browse the code, My notes) | Home, on its own at the top |
| 2 | Guidance | Guidance (Introducing the Code, Evidence guidelines, Assessment readiness guide) |
| 3 | Insights | Work (My work, Browse the code, My notes) |
| 4 | Administration | Insights (Dashboard, Management brief, Fulfilment, the two evidence archives, Standings) |
| 5 | | Administration |

**One decision of mine.** Home is kept as the first entry, above Guidance, without a section heading. It is the page the tool opens on, and it is neither guidance nor an action page. Moving it under Work is a one-line change if preferred.

**Evaluators** get the same order in their shorter menu: Home, Guidance, Work, then Follow-up.

**What did not change.** No page was renamed, moved between sections, added or removed. Addresses, keyboard shortcuts and the page the tool opens on are the same. The search box lists pages in the new order.

**Checked.** On made-up data in a test browser: the menu for an admin in English and Arabic, for an evaluator, collapsed to icons, and on a short screen (it scrolls); the highlighted entry follows the open page; the 40 regression scripts and three page scripts (42 passed in the parallel run, the saved-filters script passed when run on its own); automatic accessibility checks clean on Home in English light and Arabic dark; print page counts unchanged.

## Update, v1.11: a satellite picture behind the sign-in page

The request: a geographical satellite picture on the first page of the tool, where the person chooses the folder and then their name, with motion.

**The picture.** The Dubai coast from space: Palm Jumeirah, the World islands and Dubai Creek. It was chosen over the three other satellite images in the tool because it is the most recognisable, and its dark sea gives the sign-in card a calm surround. It is the Copernicus Sentinel-2 image that opened "Introducing the Code" until v1.9; the credit and the coordinates of Dubai are in the corner of the page. The picture is not mirrored in Arabic, since geography should not be.

**Motion.**
- The picture arrives out of a blur and settles in under three seconds.
- It then drifts and turns very slowly, as if seen from orbit.
- It leans a little toward the pointer, and the card leans the other way, which gives depth.
- A soft band of light crosses it now and then, and a faint grid of lines sits toward the edges.
- With "reduce motion" switched on in the device, the picture is still and the light bands are off.

**What it replaced.** The silk-threads animation that was behind this page. It is still used on the Home page, and can be put back here by restoring two lines.

**What did not change.** Choosing the shared folder, reconnecting, local mode, choosing a person, the password step, and everything else that happens when the tool opens. Only the picture behind the card and the styling of the card's surround changed. The card is a little more opaque so the text stays easy to read over the picture.

**Size.** The file is 6.41 MB (5.88 MB before): the picture is 0.39 MB, and more once stored inside the single file.

**Checked.** On made-up data in a test browser: the first step and the choose-your-name step in English light and Arabic dark; the picture's arrival and drift measured over time; pointer response; signing in opens Home and signing out returns to this page with the picture; reduced motion; a phone and a short laptop screen (no sideways scroll, the credit sits clear of the card); automatic accessibility checks show no WCAG A or AA failures (two best-practice notes about page landmarks were already there before this change); the 40 regression scripts all passed; print page counts unchanged.

## Update, v1.12: sharp pictures on the guidance pages

The report: the photographs on the main pages, such as "Introducing the Code", look blurred and pixelated. Six photographs were supplied to choose from.

**Why they were blurred.** Measured on a 1920 x 1080 screen:
- The three backgrounds of "Evidence guidelines" were 1024 pixels wide and stretched to about twice their size, with a deliberate soft blur on top.
- The Palm Jumeirah picture that closed "Introducing the Code" was stretched 1.3 times.
- The opening skyline had been enlarged from a 1280-pixel original, so it was soft even though it was not stretched on screen.
- The slow zoom enlarged every picture by up to about a third more.

**What changed.**

| Scene | Before | Now |
|---|---|---|
| Introducing the Code, opening | Skyline, enlarged from 1280 px | Supplied photograph: Dubai towers at sunset, 2000 px |
| Introducing the Code, numbers | Red dunes, 2000 px | Same view, cut again from the satellite original, 2240 px |
| Introducing the Code, why it matters | Abu Dhabi island, 2000 px | Same view, cut again from the satellite original, 2240 px |
| Introducing the Code, next steps | Palm Jumeirah, 1600 px | Supplied photograph: Dubai from the air, 2000 px |
| Evidence guidelines, opening | Library shelves, 1024 px, blurred | Supplied photograph: Abu Dhabi skyline, 2000 px |
| Evidence guidelines, three things | Filing cabinets, 1024 px, blurred | Satellite: desert meeting the mountains, 2000 px |
| Evidence guidelines, next steps | Library shelves, 1024 px, blurred | Satellite: islands off the Abu Dhabi coast, 2400 px |
| Sign-in page | Dubai coast, 2000 px | Same view, cut again from the satellite original, 2560 px |

The blur was removed and the slow zoom made gentler, so the pictures still move but stay sharp. The smaller framed pictures were already shown below their real size and were left alone.

**Supplied photographs not used.** Three show company names large enough to read (Emaar, noon, Address and others). One of them is also upright, which would lose most of the tower on a wide screen, and one is dark and grainy. In the Abu Dhabi photograph, a small airline advert and three small building signs were softened so they cannot be read.

**Size.** The file is 7.90 MB (6.41 MB before).

**Checked.** On made-up data in a test browser. At 1440, 1536 (125% scaling) and 1920 pixels wide, every picture on the two pages is now shown at or below its real size. On a 2560-pixel screen the backgrounds are stretched by 2% to 22%. All 40 regression scripts and the page scripts passed (one needed a second run on its own); automatic accessibility checks were clean on both pages in English light and Arabic dark; print page counts were unchanged. The signs in the Abu Dhabi photograph were softened after that full run, and the main page, sign-in and print checks were repeated on the final file.

## Update, v1.13: the project SOP in the Guidance section

- New page "Project SOP" in the Guidance group, second in the list, for every role. It presents the draft SOP "Manage UAE Code Self-Assessment and Gap-Driven Service Enhancement" (v1.0) as eleven scenes, with the same presenter view and motion as the two other workshop pages.
- "Which part is yours?" is a process map with six lanes and fifteen activities. Choosing a role lights up what that role leads and where it takes part; any activity opens its full instructions.
- Every activity step by step, an eight-week calendar with the four time limits, the two journeys and six root causes, a priority matrix to try, the eleven performance targets, and nine "what if" situations.
- The whole document is searchable at the end of the page: 16 activities with their questions and notes, and 13 reference parts. The "open points to confirm" part is shown to admins only.
- The English is the document's text. The Arabic is a translation made for the tool and needs the owner's confirmation. The page is marked "Draft".
- One note was added where the SOP and the tool differ: the tool asks for evidence with Partial as well as Yes.
- Left out: the example values in the development item template (its points do not add up) and the per-person code counts (they are live in the tool).
- Two new satellite backgrounds, Dubai Creek and the Abu Dhabi grid (contains modified Copernicus Sentinel-2 data, 2026).
- The side menu is slightly tighter on screens up to 960 px high, so the admin menu still fits without scrolling at 900 px.
- Nothing on the page changes an answer or a score.

Checked with made-up data: English and Arabic, light and dark, 390 to 1920 px wide, presenter view, print (29 pages), reduced motion, evaluator access, automated accessibility rules, and the earlier test scripts.

## Update, v1.14: new ring charts

- One new ring design everywhere (Home, both dashboards, My work, Fulfilment, Evidence archive, Mapping): slim arcs with round ends and open gaps, a hairline for what is left, larger centre figures, and a lighter legend with hairline rows.
- Pointing at a slice or its legend row brings it forward and shows its share and count in the middle. It also works from the keyboard. Rings under 120 px use a tooltip.
- Colours are unchanged. Every slice keeps its exact share (measured difference 0.002%).
- The small "how is this calculated" mark no longer touches the ring.

## Update, v1.15: one tool for every screen, from phone to ultrawide

- **Phones (under 768 px).** The side menu is a drawer that opens from the menu button and closes with Escape, a tap outside, the close button or choosing a page. Tables become one card per row with each value labelled. Filters fold behind one button. Dialogs open from the bottom of the screen. The Home page now also shows Readiness and Compliance on phones, which were hidden there before.
- **Tablets (768 to 1024 px).** A strip of icons stays at the side and the full menu opens over the page. A table stays a table when it fits and becomes cards when it does not.
- **Desktop (1025 px and up).** The layout people know is kept. On screens from 2200 px, text, page and side menu grow; from 2800 px the Home tiles use four columns.
- **Touch.** Main controls are at least 44 px. Small marks inside text have a larger touch area than their drawing. "How is this calculated" notes open with a tap.
- **Low windows** (a phone on its side, a small laptop window, 200% zoom). The guidance scenes that stay in place while scrolling now scroll normally, and the eight-pillar scene fits a short laptop window.
- **Fixed on the way.** Sideways scrolling at 768 px; no menu button at exactly 1024 px; overlapping text in the eight-pillar scene on short windows; names cut off in the side menu on ultrawide screens; three missing names for screen readers.
- Printing keeps the desktop tables. Start-up, saving, scoring, colours and fonts are unchanged.

Checked in a test browser with made-up data: 25 pages at 320, 375, 390, 430, 768, 1024, 1366, 1440, 1920, 2560 and 3440 px in Arabic and English, with no sideways page scroll; phones and a tablet on their side; 200% zoom; live window resizing; touch; automated accessibility rules; and all earlier test scripts. Phones and tablets were simulated: a check on a real iPhone and a real Android phone is still to do.

## Update, v1.16: presenter view rebuilt as slides

- **What was wrong.** Presenter view was the reading page being scrolled. A turn of the mouse wheel snapped back to the same slide, so the show looked stuck. After Next, the audience briefly saw two half slides or an empty background. On short windows some slides overlapped or ran under the control bar.
- **Now.** One slide at a time, in place, with a short fade. The next picture is prepared before it is needed. Slides that are not on screen cost the computer nothing. Quick presses are all counted.
- Every slide is scaled to fit above the control bar. If it would become too small to read, it scrolls inside itself. On short windows the control bar is one slim row.
- The mouse wheel, a touchpad and a swipe turn the slide too. The long reference slides scroll first and move on at their end.
- The automatic re-reading of data (every 90 seconds) and of the focal points' folder waits until the presentation ends.
- The three pages share this view: Introducing the Code, Project SOP and Evidence guidelines. The reading pages, their text and their pictures are unchanged.

Checked in a test browser: every slide of the three pages at sizes from 1280x640 to 2560x1440 across English, Arabic, light and dark; full screen and with full screen blocked; keys, wheel, touchpad, swipe, automatic play, quiz answers, resizing, printing and leaving; a simulated slow processor; and all earlier test scripts.

## Update, v1.17: moving the team to a new cycle

- **What was wrong.** Each browser remembered the cycle it had open last, and that choice won over the current cycle set by the administrator. So after a second cycle was added, people who had used the first one kept seeing it on the Dashboard, My work, Review and every other page. The side menu also called whichever cycle was open "Current cycle". Codes assigned to an evaluator by hand belong to the cycle they were assigned in, so they did not follow either.
- **Now.** When the administrator makes a cycle current, everyone moves to it at the next refresh. Someone with an unsaved answer, an open window or a half-written comment is moved only after they finish. A cycle chosen by hand afterwards stays chosen.
- **Start a cycle.** The administrator starts a cycle from a strip at the top of the pages or from Cycles. One window settles: whether the earlier cycle was only for testing (it is closed and left out of the trend and comparisons, nothing is deleted), keeping the same evaluator for each code, empty answers or the previous ones for checking, and whether decisions on the focal points' files count again from zero.
- A strip says so whenever the cycle on screen is not the current one, with one click to return. The cycle list marks the current and the testing cycle. The change log records all of it.
- The two tables of the Management brief can be scrolled with the keyboard.

The opening, connecting and saving of the tool are unchanged.

## Update, v1.18: one cycle choice, read by every page

- Every page was opened under two cycles and compared. The two evidence archives were the pages with results that did not change, because the folders are shared by all cycles. They now list the files of the selected cycle: what was added or accepted since it started, or before the next one started. A line says how many files belong to other cycles, with one click to show all files. The waiting-files count follows.
- When a cycle is started, the administrator chooses between empty archives, every file reviewed again, or every file with accepted ones kept. The choice can be changed later from Cycles, "Cycle setup".
- The name of the selected cycle is shown at the top of every page whose figures belong to a cycle, once there is more than one.
- A cycle can be selected from the Cycles page as well as from the list at the top, and every open window of the tool in the same browser follows.
- The guidance pages, the readiness guide, project mapping, and users and settings are shared by all cycles, so they do not change.
