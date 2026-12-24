# GURPS Atlas

**English** · [Русский](README.ru.md) · [Download the latest release](https://github.com/xleb-hleb/gurpsatlas/releases/latest)

Run a GURPS campaign in Obsidian. Open a location from a note, move the party through town, zoom into a building and switch to combat. The map, character sheets, turn order and campaign calendar share one vault.

**Obsidian Desktop 1.8.0 or later** · **Russian interface** · Free · [MIT](LICENSE)

The English guide uses the Russian button labels you will see in the app.

![Example town map with a tavern, a one-metre hex grid, four tokens and the campaign clock](docs/atlas.png)

## Install or update

1. Download `main.js`, `manifest.json` and `styles.css` from **Assets** in the [latest release](https://github.com/xleb-hleb/gurpsatlas/releases/latest).
2. Create `.obsidian/plugins/gurps-atlas/` inside your vault and put all three files directly in that folder. If you use a custom configuration folder, substitute its name for `.obsidian`.
3. Restart Obsidian. In **Settings → Community plugins**, enable community plugins and turn on **GURPS Atlas**.
4. Click **GURPS · Панель мастера** in the left ribbon or run **Открыть панель мастера** in the command palette to open the GM sidebar.

Before updating, back up your vault including its configuration folder. Disable the plugin, replace only the three release files and enable it again. **Keep `data.json`**. It stores maps, tokens, routes, the campaign clock, board cards, encounter tables and saved encounters.

## Run your first scene

1. Choose **Создать лист** to create a character or **Импорт из GMentor** to import a viewable GMentor link. The import creates a standalone note in `Персонажи`.
2. Choose **Карта мира → Создать карту**. Select your map image and enter its full width in kilometres. For a 40 m map, enter `0.04`.
3. Right-click the map, select **Добавить жетон** and link the token to a sheet. To move a group, Ctrl-click the tokens, right-click the destination and choose **Перемещение**. Enter a speed in km/h and drag the time slider. All groups travel simultaneously.
4. Choose **Бой** for rounds and turn order. Open **Доска мастера** for the GM board, current stats and log. Use **Кубики** to roll 1 to 100 six-sided dice with a modifier, or click a skill or attribute on a sheet for a 3d6 check.

## Character sheets

- Right-click a folder and choose **Создать пустой лист GURPS** to start a blank sheet there. You can also convert an empty note with **Превратить в лист GURPS**.
- Under **Параметры**, enter a number or a range such as `8–12` for HP. Leave current HP and FP blank to start at full strength. Each token rolls its own values.
- Set a fixed skill level, link it to an attribute or specify difficulty and points. Use **Модификаторы** for bonuses from traits and gear. Click an entry name to inspect its dependencies and the number by the die to roll.
- Organize entries into nested folders within a section. Use the move button or drag an entry onto a folder heading. Drop it on the section heading to move it to the root. Removing a sheet folder moves its contents up one level.
- Sidebar folders correspond to vault directories. Create them under **Персонажи** and rename them in the Obsidian file explorer. The **…** menu lets you move sheets or delete them using your Obsidian file deletion preference. Portraits and existing tokens remain.
- Set folder colours with the palette button in the sidebar or the **…** menu inside a sheet. Pick a preset, a custom colour or **Без цвета** to clear it.

## Campaign planner

Open **План кампании** and add a quest, scene, clue, event, question or note. Set a storyline, start time, optional end time, map and related notes. The planner stores entries as Markdown files in `Кампания` with `gm-*` properties. Click a title to edit the note or the pencil to edit its schedule. Changing the title leaves the filename intact.

Diamonds mark moments and bars show intervals. Click a date to create an event. Use the arrows to browse, **Сейчас** to return to the present and the clock on a row to move campaign time and tokens. Notes use calendar dates. The board log counts minutes from the first campaign day.

## Library

Choose **Библиотека → Новая подборка** to copy entries from a local sheet, a viewable GMentor link or a GCS JSON file into `Библиотека GURPS`. In the sheet editor, open the relevant section, choose **Библиотека**, add items with **+** and save. Include the skills or traits that other entries rely on.

The importer supports modern `.skl`, `.adq`, `.eqp`, `.spl` files and sections of `.gcs` files. It has been tested with examples from the [GCS Master Library](https://github.com/richardwilkes/gcs_master_library). It reads names, groups, basic formulas and simple defaults. Missing point values use the minimum training cost. Review conditions, technique limits, complex rules and GCS modifiers manually. Scripts in descriptions do not run. Rulebooks and a full rules database are outside the distribution.

## Buildings, tokens and travel

![Tavern floor plan showing the building's own floor selector and token transfer controls](docs/floor.png)

- **Place a building.** Choose **Здание** and click the map or right-click and choose **Добавить здание**. Enter its width in metres. Pick an exterior and a first-floor image from the vault or your computer. An icon marks a building without an exterior image. You can reuse existing maps without buildings as floors, preserving their pins and tokens.
- **Explore.** Click the house icon or zoom in over it. The default threshold is 3×. Set it to 0 for click-only entry. Inside, switch floors, add one with **Добавить этаж**, or leave with **Выйти** or by zooming out. Right-click the house to move it or set the entrance floor. Removing a building leaves its floors as separate maps.
- **Transfer tokens.** Browsing floors leaves characters in place. Select tokens, right-click the house and choose **Перевести выделенных**. Inside, choose **Перевести жетоны** and a floor or exit. Confirming preserves HP, FP and conditions and clears previous routes. Rewinding time cannot undo transfers.
- **Size tokens.** The default diameter is one hex (1 m), with a 16-pixel minimum at distant zoom levels. Right-click a token and choose **Настроить жетон → Диаметр жетона** for larger sizes.
- **Pause time.** Use **Остановки времени** to control pauses in either direction. The clock stops at quest deadlines, scenes, events, arrivals and the closest approach of groups on the same map. The default meeting distance is 1 m between group centres. Open the scene, stay at the stop or continue towards your original destination.

## Encounters, reinforcements and session notes

- **Encounter tables.** Under **Встречи → Таблицы 3d6**, assign outcomes to totals from 3 to 18. Terrain-specific rows take priority. For example, set 3–18 to safe travel and 8–12 in a forest to an ambush. Gaps mean no encounter. Link rows to scenes, characters, loot, saved encounters or nested tables. Each nested table rolls again. **Записать в журнал** logs the result at the current game time.
- **Saved encounters.** Select a group, right-click empty space and choose **Сохранить столкновение**. Set a delay of 0 for the initial group and 1 for the next round. The template stores the formation in metres. Choose **Встречи → Столкновения → Разместить** and click a location. Linked sheets roll fresh values, while unlinked tokens retain fixed stats. Placement stops if a sheet is missing or the group cannot fit.
- **Reinforcements.** Use the atlas or board to deploy a waiting wave early or remove it. Delays count full round transitions. Waiting actors stay off the map, player display and turn list until they arrive.
- **Session notes.** Select **Итоги сессии** on the board or in the planner. Choose a time range and optionally a map. The new Markdown note in `Кампания/Сессии` includes dated cards, overlapping plans, quests and open questions. Missed plans appear separately and cancelled entries are skipped. You can timestamp old cards with **Изменить карточку**. Record questions as **Вопрос** entries, unchecked tasks, lines ending in a question mark or items under **Вопросы**.
- **Map links.** Right-click a location or pin and choose **Ссылка на это место**. Set a caption and zoom, then copy the Markdown link or append it to a note. You can also run **Вставить ссылку на метку карты** in the editor or pick a pin when planning a scene. Links open the floor, centre the view and highlight the spot. Saved coordinates provide a fallback if the pin is gone.

## Combat and player display

1. Set the image width in kilometres for a map or metres for a building floor. Choose **Бой**. Adjacent hex centres are 1 m apart. Zooming out groups hexes into larger steps shown on the toolbar. Each floor has its own settings.
2. Select a token, Ctrl-click or Shift-click several, or Shift-drag a selection box. Drag tokens to move them in formation. The magnet snaps to one-metre hex centres. Hold Alt to bypass snapping. Use the undo arrow to reverse the last drag. Replacing a planned route requires confirmation and keeps the travelled portion.
3. **Начать бой** and **Следующий ход** advance the turn order shared with the board. Click a name to select a participant without skipping turns. Combat rounds leave travel time unchanged. Choose **Карта** to restore the timeline.
4. **Манёвр** sets the action, posture and conditions. Manoeuvres reset and temporary effects count down at the start of the owner's next turn. Leave the duration blank for manual removal. Set numerical modifiers separately.
5. Under **Поправки**, toggle lighting, distance, cover and wound modifiers. Override them for a group check. With no selection, the check includes all tokens and flags missing skills. Sheet checks ask for confirmation when modifiers apply.
6. Select a target and open **Попадание**. Choose hit location, damage type and DR. Enter damage or roll it, review the calculation and apply it to the token's HP. You can undo the last hit until HP changes again. This estimates injury for an ordinary human after a confirmed hit. Handle armour divisors, special traits and secondary effects manually.
7. Drag the ruler, radius or field of view from a point or token. Enter an exact radius or sector length after releasing the mouse. Circles and sectors follow their token. Press Esc to clear the tool.
8. Under **Игроки**, open a separate Obsidian window on a second screen. New maps start covered. Choose **Открыть область**, place vertices and close the polygon with the button, Enter or right-click. Hiding works the same way. You can undo the last mask change. The window follows the GM camera. Each map remembers its revealed areas until the image is replaced.
9. Pin labels require GM approval. Tokens in revealed areas are visible unless hidden through their context menu. Notes, HP and routes stay out of the player window. Share only that window. It uses the same vault and provides no separate access control.

## Data and privacy

- Core features work offline without an account or payment. The plugin collects no telemetry. Campaign data, notes, images and library entries stay in the vault.
- Only a GMentor sheet or library import makes an HTTPS request to the service specified by your link (`mentor.gurps.ru`, `gurps.gmentor.ru`, `gmentor.ru` or `www.gmentor.ru`). The request includes the character ID. Imported sheets include a link to the original character. Check that link before sharing the note.
- The file picker reads map images and GCS or JSON files you select outside the vault. Imported images are copied into `Карты`. GCS entries become a local collection. The plugin does not upload vault contents to GMentor.
- Location links include the vault name, map ID and coordinates.

## Development

Use Node.js 24 and npm. Run `npm ci`, `npm run lint`, `npm test` and `npm run build`. The build type-checks TypeScript and generates `main.js`.

[Roadmap in Russian](ROADMAP.md) · [Report an issue](https://github.com/xleb-hleb/gurpsatlas/issues)

## License

The plugin code is available under the [MIT License](LICENSE). GURPS is a trademark of Steve Jackson Games. This unofficial project is independent of Steve Jackson Games, GMentor and the GCS developers.
