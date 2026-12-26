# GURPS Atlas

**English** · [Русский](README.ru.md) · [Download the latest release](https://github.com/xleb-hleb/gurpsatlas/releases/latest)

Run a GURPS campaign in Obsidian. Open a location from a note, move the party through town, zoom into a building and switch to combat. The map, character sheets, turn order and campaign calendar share one vault.

**Obsidian 1.8.0 or later on desktop, Android and iOS** · **English and Russian** · Free · [MIT](LICENSE)

English is the default. Choose **Settings → GURPS Atlas → Interface language → Русский** to switch this vault to Russian. Existing folders, note contents and formulas are preserved. The screenshots show the Russian interface.

![Example town map with a tavern, a one-metre hex grid, four tokens and the campaign clock](docs/atlas.png)

## Install or update

1. Download `main.js`, `manifest.json` and `styles.css` from **Assets** in the [latest release](https://github.com/xleb-hleb/gurpsatlas/releases/latest).
2. Create `.obsidian/plugins/gurps-atlas/` inside your vault and put all three files directly in that folder. If you use a custom configuration folder, substitute its name for `.obsidian`.
3. Restart Obsidian. In **Settings → Community plugins**, enable community plugins and turn on **GURPS Atlas**.
4. Click **GURPS · GM panel** in the left ribbon or run **Open GM panel** in the command palette to open the GM sidebar.

Before updating, back up your vault including its configuration folder. Disable the plugin, replace only the three release files and enable it again. **Keep `data.json`**. It stores maps, tokens, routes, the campaign clock, board cards, encounter tables saved encounters, quick actions and faction history.

## Phones and tablets

Install the same three files as on desktop. If the file manager hides `.obsidian`, copy them from a computer or sync the plugin folder. Enable GURPS Atlas on the device. Run **Open GM panel** from the command palette to open the sidebar.

- Drag empty space to pan. Pinch with two fingers in hand mode to zoom around their midpoint. You can also use **+** and **−**.
- Hold the map, a token, a building or a pin for about half a second to open its menu. Hold empty space to add a token.
- Tap **Select group** next to the combat switch, then tap tokens to add or remove them. Drag a selected token to move the group immediately, or hold the destination and choose **Move** to plan travel. Tap empty space to clear the selection.
- The time slider sits below the top toolbar on mobile. Swipe the toolbar sideways for more controls. In combat, collapse or expand the turn panel next to the group button. Swipe through the sheet editor tabs.
- **Players → Player tab** opens the masked map in another tab on mobile. Show only that tab to players. It shares the GM vault and is not an access boundary.

## Run your first scene

1. Choose **Create sheet** to create a character or **Import from GMentor** to import a viewable GMentor link. The import creates a standalone note in `Characters`.
2. Choose **World map → Create map**. Select your map image and enter its full width in kilometres. For a 40 m map, enter `0.04`.
3. Right-click the map, select **Add token** and link the token to a sheet. To move a group, Ctrl-click the tokens, right-click the destination and choose **Move**. Enter a speed in km/h and drag the time slider. All groups travel simultaneously. Drag the slider to preview a time, then release it to apply the move and trigger scheduled stops.
4. Choose **Combat** for rounds and turn order. Open **GM board** for the GM board, current stats and log. Use **Dice** to enter a formula such as `3d6+2` (1 to 100 six-sided dice), or click a skill or attribute on a sheet for a 3d6 check.

## Character sheets

- Right-click a folder and choose **Create blank GURPS sheet** to start a blank sheet there. You can also convert an empty note with **Convert to GURPS sheet**.
- Under **Stats**, enter a number or a range such as `8–12` for HP. Leave current HP and FP blank to start at full strength. Each token rolls its own values.
- Set a fixed skill level, link it to an attribute or specify difficulty and points. Use **Modifiers** for bonuses from traits and gear. Click an entry name to inspect its dependencies and the number by the die to roll.
- Organize entries into nested folders within a section. Use the move button or drag an entry onto a folder heading. Drop it on the section heading to move it to the root. Removing a sheet folder moves its contents up one level.
- Sidebar folders correspond to vault directories. Create them under **Characters** and rename them in the Obsidian file explorer. The **…** menu lets you move sheets or delete them using your Obsidian file deletion preference. Portraits and existing tokens remain.
- Set folder colours with the palette button in the sidebar or the **…** menu inside a sheet. Pick a preset, a custom colour or **No color** to clear it.

### Portraits and point budget

Select an image in the vault or choose **Upload portrait** on a sheet or token. The preview is local. Saving copies the image to the vault using Obsidian’s attachment settings. Replacing a portrait keeps the previous file.

Set **Point budget** on the Character tab. Open the totals in the editor or on the sheet to see costs and missing prices. The calculator uses [GURPS Fourth Edition attribute costs](https://www.sjgames.com/gurps/resources/4eupdate.pdf), before bonuses. Equipment and current HP/FP do not change the budget. Direct DR represents innate protection. Use equipment modifiers for armor.

- Trained skills, spells and techniques use their invested points. Enter a manual cost for fixed levels or references. Ordinary attack rolls are free unless you set a cost.
- Enter base and per-level costs for traits. Use negative values for disadvantages and zero for free traits. Disabling an effect retains its purchase cost. Templates use the low end of stat ranges.
- For an existing linked sheet, **Traits → Fetch costs from GMentor** requests the source sheet and fills missing prices and skill cost factors. Check unusual packages or house rules and use **Other costs** for adjustments. An **≈** marks a subtotal with missing prices.

## Quick actions and factions

- Select a token on the map or in combat and click **Quick actions**. Pin up to three sheet checks, damage rolls or custom actions such as Parry 12. Click a button to roll using the token’s current stats. Use the pin to change a slot or set it to **Empty**. Saved encounters carry these bindings over to new tokens.
- Open **Factions** from the sidebar or GM board. Create two factions and choose **Add entry**. Record who owes whom, who knows a secret or why a reputation changed. Reputation is directional. Use a positive or negative change.
- Filter by faction or type. **Settle** records the current campaign time. Move the clock back and reopen **Factions** to see outstanding debts and reputation as of that date. Enable **Show future entries** to see later events.

## Campaign planner

Open **Campaign planner** and add a quest, scene, clue, event, question or note. Set a storyline, start time, optional end time, map and related notes. The planner stores entries as Markdown files in `Campaign` with `gm-*` properties. Click a title to edit the note or the pencil to edit its schedule. Changing the title leaves the filename intact.

Diamonds mark moments and bars show intervals. Click a date to create an event. Use the arrows to browse, **Now** to return to the present and the clock on a row to move campaign time and tokens. Notes use calendar dates. The board log counts minutes from the first campaign day.

## Library

Choose **Library → New collection** to copy entries from a local sheet, a viewable GMentor link or a GCS JSON file into `GURPS Library`. In the sheet editor, open the relevant section, choose **Library**, add items with **+** and save. Include the skills or traits that other entries rely on.

The importer supports modern `.skl`, `.adq`, `.eqp`, `.spl` files and sections of `.gcs` files. It has been tested with examples from the [GCS Master Library](https://github.com/richardwilkes/gcs_master_library). It reads names, groups, basic formulas and simple defaults. Missing point values use the minimum training cost. Review conditions, technique limits, complex rules and GCS modifiers manually. Scripts in descriptions do not run. Rulebooks and a full rules database are outside the distribution.

## Buildings, tokens and travel

![Tavern floor plan showing the building's own floor selector and token transfer controls](docs/floor.png)

- **Place a building.** Choose **Building** and click the map or right-click and choose **Add building**. Enter its width in metres. Pick an exterior and a first-floor image from the vault or your device. An icon marks a building without an exterior image. You can reuse existing maps without buildings as floors, preserving their pins and tokens.
- **Explore.** Click the house icon or zoom in over it. The default threshold is 3×. Set it to 0 for click-only entry. Inside, switch floors, add one with **Add floor**, or leave with **Exit** or by zooming out. Right-click the house to move it or set the entrance floor. Removing a building leaves its floors as separate maps.
- **Transfer tokens.** Browsing floors leaves characters in place. Select tokens, right-click the house and choose **Transfer selection**. Inside, choose **Transfer tokens** and a floor or exit. Confirming preserves HP, FP and conditions and clears previous routes. Rewinding time cannot undo transfers.
- **Size tokens.** The default diameter is one hex (1 m), with a 16-pixel minimum at distant zoom levels (28 pixels on touch screens). Right-click a token and choose **Token settings → Token diameter** for larger sizes.
- **Pause time.** Use **Time stops** to control pauses in either direction. The clock stops at quest deadlines, scenes, events, arrivals and the closest approach of groups on the same map. The default meeting distance is 1 m between group centres. Open the scene, stay at the stop or continue towards your original destination.

## Encounters, reinforcements and session notes

- **Encounter tables.** Under **Encounters → 3d6 tables**, assign outcomes to totals from 3 to 18. Terrain-specific rows take priority. For example, set 3–18 to safe travel and 8–12 in a forest to an ambush. Gaps mean no encounter. Link rows to scenes, characters, loot, saved encounters or nested tables. Each nested table rolls again. **Add to log** logs the result at the current game time.
- **Saved encounters.** Select a group, right-click empty space and choose **Save encounter**. Set a delay of 0 for the initial group and 1 for the next round. The template stores the formation in metres. Choose **Encounters → Saved encounters → Deploy** and click a location. Linked sheets roll fresh values, while unlinked tokens retain fixed stats. Placement stops if a sheet is missing or the group cannot fit.
- **Reinforcements.** Use the atlas or board to deploy a waiting wave early or remove it. Delays count full round transitions. Waiting actors stay off the map, player display and turn list until they arrive.
- **Session notes.** Select **Session summary** on the board or in the planner. Choose a time range and optionally a map. The new Markdown note in `Campaign/Sessions` includes dated cards, overlapping plans, quests and open questions. Missed plans appear separately and cancelled entries are skipped. You can timestamp old cards with **Edit card**. Record questions as **Question** entries, unchecked tasks, lines ending in a question mark or items under **Questions**.
- **Map links.** Right-click a location or pin and choose **Link to this location**. Set a caption and zoom, then copy the Markdown link or append it to a note. You can also run **Insert map pin link** in the editor or pick a pin when planning a scene. Links open the floor, centre the view and highlight the spot. Saved coordinates provide a fallback if the pin is gone.

## Combat and player display

1. Set the image width in kilometres for a map or metres for a building floor. Choose **Combat**. Adjacent hex centres are 1 m apart. Zooming out groups hexes into larger steps shown on the toolbar. Each floor has its own settings.
2. Select a token, Ctrl-click or Shift-click several, or Shift-drag a selection box. Drag tokens to move them in formation. The magnet snaps to one-metre hex centres. Hold Alt to bypass snapping. Use the undo arrow to reverse the last drag. Replacing a planned route requires confirmation and keeps the travelled portion.
3. **Start combat** and **Next turn** advance the turn order shared with the board. Click a name to select a participant without skipping turns. Combat rounds leave travel time unchanged. Choose **Map** to restore the timeline.
4. **Maneuver** sets the action, posture and conditions. Manoeuvres reset and temporary effects count down at the start of the owner's next turn. Leave the duration blank for manual removal. Set numerical modifiers separately.
5. Under **Modifiers**, toggle lighting, distance, cover and wound modifiers. Override them for a group check. With no selection, the check includes all tokens and flags missing skills. Sheet checks ask for confirmation when modifiers apply.
6. Select a target and open **Hit**. Choose hit location, damage type and DR. Enter damage or roll it, review the calculation and apply it to the token's HP. You can undo the last hit until HP changes again. This estimates injury for an ordinary human after a confirmed hit. Handle armour divisors, special traits and secondary effects manually.
7. Drag the ruler, radius or field of view from a point or token. Enter an exact radius or sector length after releasing the mouse. Circles and sectors follow their token. Press Esc to clear the tool.
8. Under **Players**, open the player tab on mobile or use a separate window on a second screen on desktop. New maps start covered. Choose **Reveal area**, place vertices and close the polygon with the button, Enter or right-click. Hiding works the same way. You can undo the last mask change. The window follows the GM camera. Each map remembers its revealed areas until the image is replaced.
9. Pin labels require GM approval. Tokens in revealed areas are visible unless hidden through their context menu. Notes, HP and routes stay out of the player window. Share only that window. It uses the same vault and provides no separate access control.

## Data and privacy

- Core features work offline without an account or payment. The plugin collects no telemetry. Campaign data, notes, images and library entries stay in the vault.
- Only a GMentor sheet import, library import from GMentor or explicit request for prices makes an HTTPS request to the service specified by your link (`mentor.gurps.ru`, `gurps.gmentor.ru`, `gmentor.ru` or `www.gmentor.ru`). The request includes the character ID. Imported sheets include a link to the original character. Check that link before sharing the note.
- The file picker reads map images and GCS or JSON files you select outside the vault. Imported images are copied into `Maps`. GCS entries become a local collection. The plugin does not upload vault contents to GMentor.
- Location links include the vault name, map ID and coordinates.

## Development

Use Node.js 24 and npm. Run `npm ci`, `npm run lint`, `npm test` and `npm run build`. The build type-checks TypeScript and generates `main.js`.

[Report an issue](https://github.com/xleb-hleb/gurpsatlas/issues)

## License

The plugin code is available under the [MIT License](LICENSE). GURPS is a trademark of Steve Jackson Games. This unofficial project is independent of Steve Jackson Games, GMentor and the GCS developers.
