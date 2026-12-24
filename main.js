"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/main.ts
var main_exports = {};
__export(main_exports, {
  default: () => GurpsAtlas
});
module.exports = __toCommonJS(main_exports);

// src/validation.ts
function record(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function listOf(value, check2) {
  return Array.isArray(value) && value.every(check2);
}
function strings(value) {
  return listOf(value, (v) => typeof v === "string");
}
function effect(value) {
  return record(value) && typeof value.source === "string" && typeof value.target === "string" && Number.isFinite(value.amount) && typeof value.perLevel === "boolean";
}
function requirement(v) {
  return record(v) && (v.names === void 0 || strings(v.names)) && (v.children === void 0 || listOf(v.children, requirement)) && (v.label === void 0 || typeof v.label === "string") && [v.min, v.max, v.count].every((n) => n === void 0 || Number.isFinite(n)) && [v.all, v.not].every((b) => b === void 0 || typeof b === "boolean");
}
function isEntry(v) {
  return record(v) && typeof v.name === "string" && typeof v.value === "string" && typeof v.damage === "string" && (v.technique === void 0 || typeof v.technique === "boolean") && (v.defaults === void 0 || Array.isArray(v.defaults) && v.defaults.every(
    (d) => record(d) && typeof d.name === "string" && Number.isFinite(d.modifier)
  )) && (v.requires === void 0 || requirement(v.requires));
}

// src/model.ts
function isCampaign(value) {
  if (!record(value) || value.version !== 1 || typeof value.current !== "string" || !Number.isFinite(value.minute) || !Array.isArray(value.maps))
    return false;
  return value.maps.every(
    (scene) => record(scene) && typeof scene.id === "string" && typeof scene.name === "string" && typeof scene.image === "string" && typeof scene.widthKm === "number" && scene.widthKm > 0 && Array.isArray(scene.actors) && Array.isArray(scene.pins) && (scene.houses === void 0 || Array.isArray(scene.houses))
  );
}
function localDate() {
  const now = /* @__PURE__ */ new Date();
  return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())).toISOString().slice(0, 10);
}
function calendarDate(epoch, days) {
  const date = /* @__PURE__ */ new Date(epoch + "T00:00:00Z");
  if (!Number.isFinite(date.getTime()) || date.toISOString().split("T")[0] !== epoch)
    throw Error("\u041F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u0434\u0430\u0442\u0443");
  date.setUTCDate(date.getUTCDate() + days);
  if (!Number.isFinite(date.getTime())) throw Error("\u0414\u0430\u0442\u0430 \u0432\u044B\u0445\u043E\u0434\u0438\u0442 \u0437\u0430 \u043F\u0440\u0435\u0434\u0435\u043B\u044B \u043A\u0430\u043B\u0435\u043D\u0434\u0430\u0440\u044F");
  return date.toISOString().split("T")[0];
}
function stamp(data, minute = data.minute, seconds = true) {
  if (minute > 9e10) return clock(minute, seconds);
  const date = calendarDate(data.epoch ?? localDate(), Math.floor(minute / 1440));
  const display = date.replace(/^(\d+)-(\d\d)-(\d\d)$/, "$3.$2.$1");
  return display + " \xB7 " + clock(minute, seconds).split(" \xB7 ")[1];
}
function clamp(n, min, max) {
  return Math.max(min, Math.min(max, n));
}
function position(actor, minute) {
  let point = actor.origin;
  for (const leg of actor.legs) {
    if (minute < leg.start) break;
    if (minute < leg.end) {
      const t = (minute - leg.start) / (leg.end - leg.start);
      return { x: leg.from.x + (leg.to.x - leg.from.x) * t, y: leg.from.y + (leg.to.y - leg.from.y) * t };
    }
    point = leg.to;
  }
  return point;
}
function stopAt(actor, minute) {
  const here = position(actor, minute);
  actor.legs = actor.legs.filter((leg) => leg.start < minute);
  const last = actor.legs.at(-1);
  if (last && last.end > minute) {
    last.to = here;
    last.end = minute;
  }
}
function plan(actors, destination, minute, widthKm, aspect) {
  const starts = actors.map((actor) => position(actor, minute));
  function displacement(axis) {
    const values = starts.map((p) => p[axis]);
    const center = values.reduce((sum2, v) => sum2 + v, 0) / values.length;
    return clamp(destination[axis] - center, -Math.min(...values), 1 - Math.max(...values));
  }
  const dx = displacement("x");
  const dy = displacement("y");
  const km = Math.hypot(dx, dy / aspect) * widthKm;
  return {
    km,
    apply(speed) {
      if (!(km > 0 && speed > 0 && Number.isFinite(speed))) throw Error("\u041F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u0441\u043A\u043E\u0440\u043E\u0441\u0442\u044C \u0438 \u0440\u0430\u0441\u0441\u0442\u043E\u044F\u043D\u0438\u0435");
      const end = minute + 60 * km / speed;
      const group = crypto.randomUUID();
      actors.forEach((actor, i) => {
        stopAt(actor, minute);
        const from = starts[i];
        actor.legs.push({ group, start: minute, end, from, to: { x: from.x + dx, y: from.y + dy } });
      });
      return end;
    }
  };
}
function clock(minute, seconds = false) {
  const ticks = Math.floor(minute * 60 + 1e-6);
  const value = Math.floor(ticks / 60);
  const digits = (n) => String(n).padStart(2, "0");
  const time = digits(Math.floor(value / 60) % 24) + ":" + digits(value % 60);
  return "\u0414\u0435\u043D\u044C " + (1 + Math.floor(value / 1440)) + " \xB7 " + time + (seconds ? ":" + digits(ticks % 60) : "");
}
function arrival(minute) {
  return Math.ceil(minute * 60 - 1e-6) / 60;
}
function travelTime(minutes) {
  const seconds = Math.max(1, Math.ceil(minutes * 60 - 1e-6));
  const units = [
    [Math.floor(seconds / 86400), "\u0434\u043D."],
    [Math.floor(seconds / 3600) % 24, "\u0447"],
    [Math.floor(seconds / 60) % 60, "\u043C\u0438\u043D"],
    [seconds % 60, "\u0441"]
  ];
  return units.filter(([n]) => n).map((pair) => pair.join(" ")).join(" ");
}
function darkness(minute) {
  return 0.54 * clamp(0.5 + 1.65 * Math.cos(minute * Math.PI / 720), 0, 1);
}
function check(total, target) {
  if (total <= 4 || total === 5 && target >= 15 || total === 6 && target >= 16) return "\u041A\u0440\u0438\u0442\u0438\u0447\u0435\u0441\u043A\u0438\u0439 \u0443\u0441\u043F\u0435\u0445";
  if (total === 18 || total === 17 && target <= 15 || total >= target + 10) return "\u041A\u0440\u0438\u0442\u0438\u0447\u0435\u0441\u043A\u0438\u0439 \u043F\u0440\u043E\u0432\u0430\u043B";
  if (total >= 17 || total > target) return "\u041F\u0440\u043E\u0432\u0430\u043B";
  return "\u0423\u0441\u043F\u0435\u0445";
}
function roll(count, modifier, target) {
  if (!Number.isInteger(count) || count < 1 || count > 100 || !Number.isSafeInteger(modifier))
    throw Error("\u0412\u0432\u0435\u0434\u0438\u0442\u0435 \u043E\u0442 1 \u0434\u043E 100 \u043A\u0443\u0431\u0438\u043A\u043E\u0432 \u0438 \u0446\u0435\u043B\u0443\u044E \u043F\u043E\u043F\u0440\u0430\u0432\u043A\u0443");
  const dice = Array.from({ length: count }, () => 1 + Math.floor(6 * Math.random()));
  const sum2 = dice.reduce((a, b) => a + b, 0);
  const sign2 = modifier ? (modifier > 0 ? "+" : "") + modifier : "";
  const faces = "[" + dice.join(" \xB7 ") + "]";
  if (target === void 0) return `${count}d6${sign2}  ${faces} = ${sum2 + modifier}`;
  const level = target + modifier;
  return `${faces} = ${sum2} \u043F\u0440\u043E\u0442\u0438\u0432 ${level} \xB7 ${check(sum2, level)}`;
}

// src/buildings.ts
function houseOf(data, scene) {
  for (const parent of data.maps) {
    const house = parent.houses?.find((h) => h.id === scene.building);
    if (house) return { house, parent };
  }
}
function floorList(data, house) {
  return data.maps.filter((m) => m.building === house.id);
}
function entrance(data, house) {
  const floors = floorList(data, house);
  return floors.find((f) => f.id === house.entry) ?? floors[0];
}
function sceneLabel(data, scene) {
  const owner = houseOf(data, scene);
  return owner ? owner.house.name + " \xB7 " + scene.name : scene.name;
}
function approach(data, scene, anchor, aspect, pixelWidth, zoom) {
  let nearest = Infinity;
  let found;
  for (const h of scene.houses ?? []) {
    if (!h.zoom || zoom < h.zoom) continue;
    const dx = h.point.x - anchor.x, dy = (h.point.y - anchor.y) / aspect;
    const distance2 = Math.hypot(dx, dy) * pixelWidth;
    const reach = Math.max(24, h.widthM * pixelWidth / (scene.widthKm * 2e3));
    const floor = entrance(data, h);
    if (distance2 <= reach && distance2 < nearest && floor) {
      found = floor;
      nearest = distance2;
    }
  }
  return found;
}

// src/calendar.ts
function isoMinute(epoch, minute) {
  const day = Math.floor(minute / 1440);
  const minutes = Math.floor(minute - day * 1440);
  const two = (n) => String(n).padStart(2, "0");
  return calendarDate(epoch, day) + "T" + two(Math.floor(minutes / 60)) + ":" + two(minutes % 60);
}
function asMinute(epoch, value) {
  const m = /^(\d{4}-\d{2}-\d{2})(?:[T ]([01]\d|2[0-3]):([0-5]\d)(?::00)?)?$/.exec(value);
  if (!m) throw Error("\u041F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u0434\u0430\u0442\u0443 \u0438 \u0432\u0440\u0435\u043C\u044F");
  return (Date.parse(calendarDate(m[1], 0)) - Date.parse(epoch)) / 6e4 + Number(m[2] || 0) * 60 + Number(m[3] || 0);
}
function interval(epoch, start, end) {
  const a = asMinute(epoch, start), b = end ? asMinute(epoch, end) : a;
  if (b < a) throw Error("\u041E\u043A\u043E\u043D\u0447\u0430\u043D\u0438\u0435 \u0440\u0430\u043D\u044C\u0448\u0435 \u043D\u0430\u0447\u0430\u043B\u0430");
  return { start: a, end: b };
}
function segment(start, end, left, span) {
  if (end < left || start >= left + span || end === left && end !== start) return;
  const x = Math.max(0, start - left);
  return { offset: x / span * 100, width: (Math.min(end - left, span) - x) / span * 100 };
}

// src/session.ts
function inWindow(r, from, to) {
  return r.start < to + 1 && r.end >= from && r.status !== "\u041E\u0442\u043C\u0435\u043D\u0435\u043D\u043E";
}
function excerpt(body) {
  const source = body.replace(/^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/, "");
  const paragraph = [];
  let fence = "";
  for (const raw of source.split(/\r?\n/)) {
    const line = raw.trim();
    if (fence) {
      if (line === fence) fence = "";
      continue;
    }
    const code = line.match(/^(`{3,}|~{3,})/);
    if (code) {
      fence = code[1];
      continue;
    }
    if (/^#+\s+(вопросы|открытые вопросы|этапы|что выяснить)\s*$/i.test(line)) break;
    if (!line || /^#|^[-*+]\s+|^\[.*\]\(obsidian:\/\//.test(line)) {
      if (paragraph.length) break;
      continue;
    }
    if (!line.endsWith("?")) paragraph.push(line);
  }
  return paragraph.join(" ");
}
function questions(text) {
  const lines2 = text.replace(/^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/, "").split(/\r?\n/);
  const items = [];
  let fence = "", block = false;
  for (const line of lines2) {
    const delimiter = line.trim().match(/^(`{3,}|~{3,})/);
    if (fence) {
      if (line.trim() === fence) fence = "";
      continue;
    }
    if (delimiter) {
      fence = delimiter[1];
      continue;
    }
    if (/^#+ /.test(line)) {
      block = /^#+\s+(открытые вопросы|вопросы|что выяснить)\s*$/i.test(line);
      continue;
    }
    if (/^\s*[-*+]\s+\[[^ ]\]/.test(line)) continue;
    const task = line.match(/^\s*[-*+]\s+\[ \]\s*(.*)/);
    const clean3 = (task?.[1] ?? line.replace(/^\s*[-*+]\s+/, "")).trim();
    if (clean3 && (task || block || clean3.endsWith("?"))) items.push(clean3);
  }
  return items;
}
function report(epoch, from, to, records, extra) {
  const date = (n) => isoMinute(epoch, n).replace("T", " ");
  const lines2 = ["_\u0418\u0433\u0440\u043E\u0432\u043E\u0435 \u0432\u0440\u0435\u043C\u044F \xB7 " + date(from) + " \u2014 " + date(to) + "_"];
  const rows = records.filter((r) => inWindow(r, from, to)).sort((a, b) => a.start - b.start);
  const journal2 = [], quests = [], planned = [];
  const open = /* @__PURE__ */ new Set();
  for (const r of rows) {
    const source = r.path ? "[[" + r.path.replace(/\.md$/, "") + "|" + r.title.replace(/[[\]|]/g, " ") + "]]" : r.title;
    const location = [r.track, r.map].filter(Boolean).join(" / ");
    const line = "- " + date(r.start) + " \xB7 " + source + (location ? " \xB7 " + location : "");
    const links = r.links.filter((l) => !r.detail?.includes(l));
    const detail = [r.detail?.trim() || excerpt(r.body ?? ""), links.join(" \xB7 ")].filter(Boolean).map((s) => "\n  " + s.replace(/\n/g, "\n  ")).join("");
    if (r.kind === "\u0417\u0430\u0434\u0430\u043D\u0438\u0435") quests.push(line + " \xB7 " + r.status + detail);
    else if (r.kind === "\u0412\u043E\u043F\u0440\u043E\u0441") {
      if (r.status !== "\u0413\u043E\u0442\u043E\u0432\u043E") open.add(source);
    } else if (r.status === "\u0412 \u043F\u043B\u0430\u043D\u0430\u0445") planned.push(line + detail);
    else journal2.push(line + detail);
    if (r.kind !== "\u0412\u043E\u043F\u0440\u043E\u0441" && r.status !== "\u0412 \u043F\u043B\u0430\u043D\u0430\u0445") {
      for (const text of questions(r.body ?? r.detail ?? "")) open.add(text + " \u2014 " + source);
    }
  }
  for (const v of extra.split(/\r?\n/)) if (v.trim()) open.add(v.trim());
  function section(title, items) {
    lines2.push("", "## " + title, "", ...items.length ? items : ["_\u041D\u0435\u0442 \u0437\u0430\u043F\u0438\u0441\u0435\u0439_"]);
  }
  section("\u0425\u0440\u043E\u043D\u0438\u043A\u0430", journal2);
  section("\u0417\u0430\u0434\u0430\u043D\u0438\u044F", quests);
  section(
    "\u041E\u0442\u043A\u0440\u044B\u0442\u044B\u0435 \u0432\u043E\u043F\u0440\u043E\u0441\u044B",
    [...open].map((v) => "- [ ] " + v)
  );
  if (planned.length) section("\u041F\u043B\u0430\u043D\u044B \u0431\u0435\u0437 \u043E\u0442\u043C\u0435\u0442\u043A\u0438 \u043E \u0432\u044B\u043F\u043E\u043B\u043D\u0435\u043D\u0438\u0438", planned);
  return lines2.join("\n") + "\n";
}

// src/places.ts
var action = "gurps-atlas-place";
function placeLink(vault, title, spot) {
  const params = {
    vault,
    map: spot.map,
    x: String(spot.point.x),
    y: String(spot.point.y),
    zoom: String(spot.zoom),
    pin: spot.pin ?? ""
  };
  const query = Object.entries(params).filter(([, v]) => v).map(([k, v]) => k + "=" + encodeURIComponent(v).replace(/\(/g, "%28").replace(/\)/g, "%29")).join("&");
  return "[" + title.replace(/[[\]\\\r\n]/g, " ").trim() + "](obsidian://" + action + "?" + query + ")";
}
function parsePlace(params) {
  const { map, x, y, zoom, pin } = params;
  const number2 = (v) => typeof v === "string" && v.trim() ? Number(v) : NaN;
  const point = { x: number2(x), y: number2(y) }, factor = number2(zoom);
  if (typeof map !== "string" || !map || !(point.x >= 0 && point.x <= 1 && point.y >= 0 && point.y <= 1 && factor >= 0.3 && factor <= 25e3))
    throw Error("\u041D\u0435\u043A\u043E\u0440\u0440\u0435\u043A\u0442\u043D\u0430\u044F \u0441\u0441\u044B\u043B\u043A\u0430 \u043D\u0430 \u043A\u0430\u0440\u0442\u0443");
  return { map, point, zoom: factor, pin: typeof pin === "string" ? pin : void 0 };
}

// src/planner.ts
var import_obsidian2 = require("obsidian");

// src/ui.ts
var import_obsidian = require("obsidian");
function asyncAction(action2) {
  return () => {
    void action2().catch(
      (error) => new import_obsidian.Notice(error instanceof Error ? error.message : String(error))
    );
  };
}
function button(parent, title, icon2, action2, compact = false) {
  const b = parent.createEl("button", { type: "button", attr: { "aria-label": title, title } });
  if (icon2) (0, import_obsidian.setIcon)(b.createSpan({ cls: "ga-symbol" }), icon2);
  if (!compact) b.createSpan({ text: title });
  b.type = "button";
  b.onclick = (event) => {
    event.preventDefault();
    action2();
  };
  return b;
}
var imageType = /\.(svg|png|jpe?g|webp|gif|bmp|avif)$/i;
function imageChoices(app) {
  return app.vault.getFiles().filter((f) => imageType.test(f.path)).sort((a, b) => a.path.localeCompare(b.path)).map((f) => [f.path, f.path]);
}
function select(parent, options3, value) {
  const control = parent.createEl("select");
  for (const [value2, text] of options3) control.createEl("option", { value: value2, text });
  control.value = value;
  return control;
}
function asNumber(input, min = -1e4, max = 1e4, integer = true) {
  const n = Number(input.value.trim().replace(",", "."));
  if (!input.value.trim() || !Number.isFinite(n) || n < min || n > max || integer && !Number.isInteger(n)) {
    input.focus();
    throw Error("\u0412\u0432\u0435\u0434\u0438\u0442\u0435 " + (integer ? "\u0446\u0435\u043B\u043E\u0435 " : "") + "\u0447\u0438\u0441\u043B\u043E \u043E\u0442 " + min + " \u0434\u043E " + max);
  }
  return n;
}
var Dialog = class extends import_obsidian.Modal {
  form;
  constructor(app, title) {
    super(app);
    this.setTitle(title);
    this.form = this.contentEl.createEl("form", { cls: "ga-form" });
  }
  label(name) {
    const row = this.form.createEl("label");
    row.createSpan({ text: name });
    return row;
  }
  input(name, value = "", hint = "") {
    return this.label(name).createEl("input", { type: "text", value, placeholder: hint });
  }
  pick(name, options3, value = "") {
    const label2 = this.label(name);
    label2.addClass("ga-select-label");
    return select(label2, options3, value);
  }
  help(text) {
    return this.form.createDiv({ cls: "ga-hint", text });
  }
  submit(title, action2, danger = false) {
    const footer = this.form.createDiv({ cls: "ga-actions" });
    button(footer, "\u041E\u0442\u043C\u0435\u043D\u0430", "", () => this.close());
    const submit = footer.createEl("button", {
      text: title,
      type: "submit",
      cls: danger ? "mod-warning" : "mod-cta"
    });
    submit.type = "submit";
    this.form.onsubmit = async (e) => {
      e.preventDefault();
      if (submit.disabled || e.submitter && e.submitter !== submit) return;
      submit.disabled = true;
      try {
        await action2();
        this.close();
      } catch (e2) {
        new import_obsidian.Notice(e2 instanceof Error ? e2.message : String(e2));
        submit.disabled = false;
      }
    };
    this.open();
  }
};
function confirmAction(app, message, action2) {
  const dialog = new Dialog(app, "\u041F\u043E\u0434\u0442\u0432\u0435\u0440\u0436\u0434\u0435\u043D\u0438\u0435");
  dialog.help(message);
  dialog.submit("\u0423\u0434\u0430\u043B\u0438\u0442\u044C", action2, true);
}

// src/planner.ts
var PLAN = "gurps-plan";
var kinds = ["\u0421\u043E\u0431\u044B\u0442\u0438\u0435", "\u0417\u0430\u0434\u0430\u043D\u0438\u0435", "\u0421\u0446\u0435\u043D\u0430", "\u0423\u043B\u0438\u043A\u0430", "\u0417\u0430\u043C\u0435\u0442\u043A\u0430", "\u0412\u043E\u043F\u0440\u043E\u0441"];
var states = ["\u0412 \u043F\u043B\u0430\u043D\u0430\u0445", "\u0412 \u043F\u0440\u043E\u0446\u0435\u0441\u0441\u0435", "\u0413\u043E\u0442\u043E\u0432\u043E", "\u041E\u0442\u043C\u0435\u043D\u0435\u043D\u043E"];
var options = (a) => a.map((v) => [v, v]);
function dateText(epoch, n) {
  const [date, time] = isoMinute(epoch, n).split("T");
  return date.split("-").reverse().join(".") + " " + time;
}
function collect(p) {
  const rows = [], errors = [];
  for (const file of p.app.vault.getMarkdownFiles()) {
    const fm = p.app.metadataCache.getFileCache(file)?.frontmatter;
    if (!fm?.["gm-kind"]) continue;
    const links = fm["gm-links"];
    try {
      rows.push({
        file,
        title: String(fm["gm-title"] || file.basename),
        track: String(fm["gm-track"] || "\u041E\u0441\u043D\u043E\u0432\u043D\u0430\u044F \u043B\u0438\u043D\u0438\u044F"),
        kind: String(fm["gm-kind"]),
        status: String(fm["gm-status"] || states[0]),
        map: String(fm["gm-map"] || ""),
        links: (Array.isArray(links) ? links : [links]).filter(
          (link) => typeof link === "string"
        ),
        ...interval(p.data.epoch, String(fm["gm-start"] ?? ""), String(fm["gm-end"] ?? ""))
      });
    } catch {
      errors.push(file);
    }
  }
  for (const c of p.data.cards ?? []) {
    if (c.at === void 0) continue;
    rows.push({
      title: c.title,
      track: "\u0416\u0443\u0440\u043D\u0430\u043B \u0434\u043E\u0441\u043A\u0438",
      kind: kinds[0],
      status: states[2],
      map: c.map,
      start: c.at,
      end: c.at,
      links: c.file ? ["[[" + c.file + "]]"] : [],
      detail: c.text
    });
  }
  rows.sort((a, b) => a.start - b.start || a.title.localeCompare(b.title));
  return { rows, errors };
}
function planDialog(p, kind, existing, track = "", minute = p.data.minute) {
  const d = new Dialog(p.app, existing ? "\u0418\u0437\u043C\u0435\u043D\u0438\u0442\u044C \u0437\u0430\u043F\u0438\u0441\u044C" : "\u041F\u043B\u0430\u043D \u043A\u0430\u043C\u043F\u0430\u043D\u0438\u0438 \xB7 " + kind);
  d.modalEl.addClass("ga-plan-modal");
  const epoch = p.data.epoch;
  const title = d.input("\u041D\u0430\u0437\u0432\u0430\u043D\u0438\u0435", existing?.title);
  const type = d.pick("\u0412\u0438\u0434", options(kinds), kind);
  const status = d.pick("\u0421\u043E\u0441\u0442\u043E\u044F\u043D\u0438\u0435", options(states), existing?.status ?? states[0]);
  const lane = d.input("\u0421\u044E\u0436\u0435\u0442\u043D\u0430\u044F \u043B\u0438\u043D\u0438\u044F", existing?.track || track || "\u041E\u0441\u043D\u043E\u0432\u043D\u0430\u044F \u043B\u0438\u043D\u0438\u044F");
  const list = d.form.createEl("datalist", { attr: { id: crypto.randomUUID() } });
  for (const name of new Set(collect(p).rows.map((r) => r.track))) list.createEl("option", { value: name });
  lane.setAttribute("list", list.id);
  const start = d.input("\u041D\u0430\u0447\u0430\u043B\u043E", isoMinute(epoch, existing?.start ?? minute));
  const end = d.input(
    "\u041A\u043E\u043D\u0435\u0446 \xB7 \u043D\u0435\u043E\u0431\u044F\u0437\u0430\u0442\u0435\u043B\u044C\u043D\u043E",
    existing && existing.start !== existing.end ? isoMinute(epoch, existing.end) : ""
  );
  start.type = end.type = "datetime-local";
  const map = d.pick(
    "\u041A\u0430\u0440\u0442\u0430",
    [["", "\u0411\u0435\u0437 \u043A\u0430\u0440\u0442\u044B"], ...p.data.maps.map((m) => [m.id, sceneLabel(p.data, m)])],
    existing?.map ?? p.data.current
  );
  const spot = existing ? null : d.pick("\u041C\u0435\u0442\u043A\u0430 \u0434\u043B\u044F \u043F\u0435\u0440\u0435\u0445\u043E\u0434\u0430", [["", "\u0411\u0435\u0437 \u043C\u0435\u0442\u043A\u0438"]]);
  const fillSpots = () => {
    if (!spot) return;
    spot.empty();
    spot.createEl("option", { value: "", text: "\u0411\u0435\u0437 \u043C\u0435\u0442\u043A\u0438" });
    const scene = p.data.maps.find((m) => m.id === map.value);
    for (const pin of scene?.pins ?? []) spot.createEl("option", { value: pin.id, text: pin.name });
    spot.parentElement.hidden = !scene?.pins.length;
  };
  map.onchange = fillSpots;
  fillSpots();
  const links = new Set(existing?.links ?? []);
  const files = p.app.vault.getMarkdownFiles().filter((f) => f !== existing?.file).sort((a, b) => a.path.localeCompare(b.path));
  const add = d.pick("\u0421\u0432\u044F\u0437\u0430\u0442\u044C \u0441 \u0437\u0430\u043C\u0435\u0442\u043A\u043E\u0439", [
    ["", "\u0412\u044B\u0431\u0440\u0430\u0442\u044C \u043F\u0435\u0440\u0441\u043E\u043D\u0430\u0436\u0430, \u0437\u0430\u0434\u0430\u043D\u0438\u0435 \u0438\u043B\u0438 \u0437\u0430\u043C\u0435\u0442\u043A\u0443\u2026"],
    ...files.map((f) => [f.path, f.path.slice(0, -3)])
  ]);
  const chips = d.form.createDiv({ cls: "ga-tabs" });
  function draw() {
    chips.empty();
    for (const link of links)
      button(chips, link, "x", () => {
        links.delete(link);
        draw();
      });
  }
  draw();
  add.onchange = () => {
    if (add.value) links.add("[[" + add.value.slice(0, -3) + "]]");
    add.value = "";
    draw();
  };
  const body = existing ? null : d.form.createEl("textarea", { placeholder: "\u041E\u043F\u0438\u0441\u0430\u043D\u0438\u0435, \u0446\u0435\u043B\u0438, \u0443\u0441\u043B\u043E\u0432\u0438\u044F \u0438\u043B\u0438 \u043F\u043E\u0434\u0441\u043A\u0430\u0437\u043A\u0438 \u0434\u043B\u044F \u043C\u0430\u0441\u0442\u0435\u0440\u0430" });
  if (existing) d.help("\u041E\u043F\u0438\u0441\u0430\u043D\u0438\u0435 \u0438 \u0437\u0430\u0434\u0430\u0447\u0438 \u0440\u0435\u0434\u0430\u043A\u0442\u0438\u0440\u0443\u044E\u0442\u0441\u044F \u0432 \u0441\u0430\u043C\u043E\u0439 \u0437\u0430\u043C\u0435\u0442\u043A\u0435.");
  d.submit(existing ? "\u0421\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C" : "\u0421\u043E\u0437\u0434\u0430\u0442\u044C \u0437\u0430\u043C\u0435\u0442\u043A\u0443", async () => {
    const name = title.value.trim();
    if (!name || !lane.value.trim()) throw Error("\u0417\u0430\u043F\u043E\u043B\u043D\u0438\u0442\u0435 \u043D\u0430\u0437\u0432\u0430\u043D\u0438\u0435 \u0438 \u0441\u044E\u0436\u0435\u0442\u043D\u0443\u044E \u043B\u0438\u043D\u0438\u044E");
    interval(epoch, start.value, end.value);
    const fields = {
      "gm-title": name,
      "gm-kind": type.value,
      "gm-status": status.value,
      "gm-track": lane.value.trim(),
      "gm-start": start.value,
      "gm-end": end.value,
      "gm-map": map.value,
      "gm-links": [...links]
    };
    if (existing?.file) {
      await p.app.fileManager.processFrontMatter(existing.file, (fm) => {
        Object.assign(fm, fields);
      });
    } else {
      const path2 = await p.sheetPath(name, "\u041A\u0430\u043C\u043F\u0430\u043D\u0438\u044F");
      const meta = (0, import_obsidian2.stringifyYaml)({ tags: ["gurps/campaign"], "gm-id": crypto.randomUUID(), ...fields });
      const chosen = p.data.maps.find((m) => m.id === map.value)?.pins.find((pin) => pin.id === spot?.value);
      const content = "---\n" + meta.trimEnd() + "\n---\n\n" + (chosen ? placeLink(p.app.vault.getName(), chosen.name, {
        map: map.value,
        pin: chosen.id,
        point: chosen.point,
        zoom: 4
      }) + "\n\n" : "") + (body?.value.trim() || "") + (type.value === "\u0417\u0430\u0434\u0430\u043D\u0438\u0435" ? "\n\n## \u042D\u0442\u0430\u043F\u044B\n\n- [ ] " : "") + "\n";
      await p.app.vault.create(path2 + ".md", content);
    }
    new import_obsidian2.Notice(existing ? "\u041F\u043B\u0430\u043D \u043E\u0431\u043D\u043E\u0432\u043B\u0451\u043D" : "\u0412 \u043F\u043B\u0430\u043D \u0434\u043E\u0431\u0430\u0432\u043B\u0435\u043D\u043E \xB7 " + name);
  });
}
async function showPlan(p) {
  const ws = p.app.workspace;
  let leaf = ws.getLeavesOfType(PLAN)[0];
  if (!leaf) {
    leaf = ws.getLeaf("tab");
    await leaf.setViewState({ type: PLAN, active: true });
  }
  await ws.revealLeaf(leaf);
}
var Planner = class extends import_obsidian2.ItemView {
  constructor(leaf, p) {
    super(leaf);
    this.p = p;
  }
  p;
  lane = "";
  filter = "";
  query = "";
  step = 1440;
  base;
  table;
  getDisplayText() {
    return "\u041F\u043B\u0430\u043D \u043A\u0430\u043C\u043F\u0430\u043D\u0438\u0438";
  }
  getViewType() {
    return PLAN;
  }
  getIcon() {
    return "gantt-chart";
  }
  async onOpen() {
    this.contentEl.addClass("ga-plan");
    this.registerEvent(this.app.metadataCache.on("resolved", () => this.render()));
    this.registerEvent(
      this.app.metadataCache.on("changed", (_file, _text, cache) => {
        if (cache.frontmatter?.["gm-kind"]) this.render();
      })
    );
    this.registerEvent(this.app.vault.on("delete", () => this.render()));
    this.registerEvent(this.app.vault.on("rename", () => this.render()));
    this.render();
  }
  render() {
    const root = this.contentEl;
    if (root.querySelector("input:focus")) {
      this.draw();
      return;
    }
    root.empty();
    const header = root.createDiv({ cls: "ga-plan-head" });
    header.createEl("h2", { text: this.getDisplayText() });
    button(
      header,
      "\u0421\u043E\u0431\u044B\u0442\u0438\u0435",
      "calendar-plus",
      () => planDialog(this.p, kinds[0], void 0, this.lane, this.base ?? this.p.data.minute)
    ).addClass("mod-cta");
    button(
      header,
      "\u0417\u0430\u0434\u0430\u043D\u0438\u0435",
      "list-plus",
      () => planDialog(this.p, kinds[1], void 0, this.lane, this.base ?? this.p.data.minute)
    );
    button(
      header,
      "\u0417\u0430\u043C\u0435\u0442\u043A\u0430",
      "notebook-pen",
      () => planDialog(this.p, kinds[4], void 0, this.lane, this.base ?? this.p.data.minute)
    );
    button(header, "\u0418\u0442\u043E\u0433\u0438 \u0441\u0435\u0441\u0441\u0438\u0438", "notebook-text", () => sessionDialog(this.p));
    const bar = root.createDiv({ cls: "ga-tabs ga-search-controls" });
    const { rows, errors } = collect(this.p);
    const names = [...new Set(rows.map((r) => r.track))];
    if (!names.includes(this.lane)) this.lane = "";
    const lane = select(bar, [["", "\u0412\u0441\u0435 \u043B\u0438\u043D\u0438\u0438"], ...options(names)], this.lane);
    lane.onchange = () => {
      this.lane = lane.value;
      this.draw();
    };
    const status = select(bar, [["", "\u0412\u0441\u0435 \u0441\u043E\u0441\u0442\u043E\u044F\u043D\u0438\u044F"], ...options(states)], this.filter);
    status.onchange = () => {
      this.filter = status.value;
      this.draw();
    };
    const search = bar.createEl("input", {
      type: "search",
      value: this.query,
      placeholder: "\u041D\u0430\u0437\u0432\u0430\u043D\u0438\u0435, \u0432\u0438\u0434, \u0441\u0432\u044F\u0437\u044C\u2026"
    });
    search.oninput = () => {
      this.query = search.value;
      this.draw();
    };
    const scale = select(
      bar,
      [
        ["60", "\u0427\u0430\u0441\u044B"],
        ["1440", "\u0414\u043D\u0438"],
        ["10080", "\u041D\u0435\u0434\u0435\u043B\u0438"]
      ],
      String(this.step)
    );
    scale.onchange = () => {
      this.step = Number(scale.value);
      this.draw();
    };
    for (const file of errors)
      button(
        root,
        "\u041F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u0434\u0430\u0442\u044B \xB7 " + file.basename,
        "triangle-alert",
        () => void this.p.openNote(file.path)
      );
    this.table = root.createDiv({ cls: "ga-plan-body" });
    this.draw();
  }
  draw() {
    const root = this.table;
    if (!root) return;
    const data = this.p.data, epoch = data.epoch;
    const center = this.base ?? data.minute;
    const count = this.step === 60 ? 12 : 10;
    const left = (Math.floor(center / this.step) - 1) * this.step, span = this.step * count;
    const { rows } = collect(this.p);
    const visible2 = rows.filter(
      (r) => (!this.lane || r.track === this.lane) && (!this.filter || r.status === this.filter) && [r.title, r.track, r.kind, ...r.links].join(" ").toLowerCase().includes(this.query.trim().toLowerCase())
    );
    root.empty();
    const nav = root.createDiv({ cls: "ga-plan-head" });
    const shift = (by) => {
      this.base = center + by;
      this.draw();
    };
    button(nav, "\u041D\u0430\u0437\u0430\u0434", "chevron-left", () => shift(-span), true);
    nav.createEl("strong", {
      text: dateText(epoch, left).split(" ")[0] + " \u2014 " + dateText(epoch, left + span - 1).split(" ")[0]
    });
    button(nav, "\u0412\u043F\u0435\u0440\u0451\u0434", "chevron-right", () => shift(span), true);
    button(nav, "\u0421\u0435\u0439\u0447\u0430\u0441 \xB7 " + stamp(data, data.minute, false), "clock", () => {
      this.base = void 0;
      this.draw();
    });
    const board = root.createDiv({ cls: "ga-gantt" });
    board.style.setProperty("--ga-cols", String(count));
    const line = (cls = "") => board.createDiv({ cls: "ga-plan-row " + cls });
    const labels3 = line("ga-plan-labels");
    labels3.createSpan({ text: "\u0417\u0430\u043F\u0438\u0441\u0438 \xB7 " + visible2.length });
    const ticks = labels3.createDiv({ cls: "ga-plan-ticks" });
    for (let i = 0; i < count; i++) {
      const at = left + this.step * i;
      const value = dateText(epoch, at);
      const tick = button(
        ticks,
        this.step === 60 ? value.slice(-5) : value.slice(0, 5),
        "",
        () => planDialog(this.p, kinds[0], void 0, this.lane, at)
      );
      tick.title = "\u0414\u043E\u0431\u0430\u0432\u0438\u0442\u044C \u0441\u043E\u0431\u044B\u0442\u0438\u0435 \xB7 " + value;
      tick.toggleClass("is-now", data.minute >= at && data.minute < at + this.step);
    }
    if (!visible2.length)
      root.createDiv({
        cls: "ga-empty",
        text: rows.length ? "\u041D\u0435\u0442 \u0437\u0430\u043F\u0438\u0441\u0435\u0439 \u043F\u043E \u0437\u0430\u0434\u0430\u043D\u043D\u044B\u043C \u0444\u0438\u043B\u044C\u0442\u0440\u0430\u043C" : "\u041D\u0430\u0436\u043C\u0438\u0442\u0435 \u043D\u0430 \u0434\u0430\u0442\u0443 \u0438\u043B\u0438 \u0441\u043E\u0437\u0434\u0430\u0439\u0442\u0435 \u0437\u0430\u0434\u0430\u043D\u0438\u0435. \u0414\u043B\u044F \u043F\u0430\u0440\u0430\u043B\u043B\u0435\u043B\u044C\u043D\u043E\u0433\u043E \u0441\u044E\u0436\u0435\u0442\u0430 \u0443\u043A\u0430\u0436\u0438\u0442\u0435 \u0434\u0440\u0443\u0433\u043E\u0435 \u043D\u0430\u0437\u0432\u0430\u043D\u0438\u0435 \u043B\u0438\u043D\u0438\u0438."
      });
    for (const name of new Set(visible2.map((r) => r.track))) {
      const section = line("ga-plan-track");
      section.createEl("strong", { text: name });
      const items = visible2.filter((r) => r.track === name);
      section.createSpan({
        text: items.filter((i) => i.status === states[2]).length + " \u0438\u0437 " + items.length + " \u0437\u0430\u0432\u0435\u0440\u0448\u0435\u043D\u043E"
      });
      for (const r of items) {
        const row = line();
        const info = row.createDiv({ cls: "ga-task" });
        const tools = info.createDiv({ cls: "ga-task-name" });
        const open = () => r.file ? void this.p.openNote(r.file.path, "tab") : void this.p.board();
        button(tools, r.title, r.kind === "\u0417\u0430\u0434\u0430\u043D\u0438\u0435" ? "list-checks" : "calendar", open);
        if (r.file) button(tools, "\u0418\u0437\u043C\u0435\u043D\u0438\u0442\u044C \u0437\u0430\u043F\u0438\u0441\u044C", "pencil", () => planDialog(this.p, r.kind, r), true);
        const scene = data.maps.find((m) => m.id === r.map);
        if (scene)
          button(
            tools,
            scene.name,
            "map",
            () => {
              data.current = scene.id;
              this.p.refresh();
              void this.p.show();
            },
            true
          );
        button(
          tools,
          "\u041F\u0435\u0440\u0435\u0432\u0435\u0441\u0442\u0438 \u0447\u0430\u0441\u044B \u043A\u0430\u0440\u0442\u044B \u043D\u0430 \u043D\u0430\u0447\u0430\u043B\u043E",
          "clock-arrow-up",
          () => {
            if (r.start < 0) return void new import_obsidian2.Notice("\u042D\u0442\u0430 \u0434\u0430\u0442\u0430 \u0440\u0430\u043D\u044C\u0448\u0435 \u043F\u0435\u0440\u0432\u043E\u0433\u043E \u0434\u043D\u044F \u043A\u0430\u043C\u043F\u0430\u043D\u0438\u0438");
            this.base = void 0;
            this.p.seek(r.start);
          },
          true
        );
        const when = dateText(epoch, r.start) + (r.end !== r.start ? " \u2014 " + dateText(epoch, r.end) : "");
        const meta = info.createEl("small", { text: r.kind + " \xB7 " + r.status + " \xB7 " + when });
        meta.title = r.detail || when;
        if (r.links.length) {
          const links = info.createDiv({ cls: "ga-task-links" });
          for (const l of r.links) {
            const path2 = l.replace(/^\[\[/, "").replace(/\]\]$/, "").split("|")[0];
            button(
              links,
              path2.split("/").pop() || path2,
              "",
              () => void this.app.workspace.openLinkText(path2, r.file?.path ?? "", "tab")
            );
          }
        }
        const area = row.createDiv({ cls: "ga-plan-area" });
        const part = segment(r.start, r.end, left, span);
        if (part) {
          const bar = button(area, r.title, "", () => r.file ? planDialog(this.p, r.kind, r) : open());
          bar.title = r.title + " \xB7 " + when;
          bar.addClass("ga-plan-bar", "ga-state-" + states.indexOf(r.status));
          bar.toggleClass("ga-point", r.start === r.end);
          bar.style.left = part.offset + "%";
          if (r.start !== r.end) bar.style.width = part.width + "%";
        } else {
          const before = r.start < left;
          const goto = button(
            area,
            "\u041F\u043E\u043A\u0430\u0437\u0430\u0442\u044C \xB7 " + dateText(epoch, r.start),
            before ? "arrow-left" : "arrow-right",
            () => {
              this.base = r.start;
              this.draw();
            }
          );
          goto.addClass("ga-offscreen");
          if (!before) goto.addClass("ga-after-range");
        }
        if (data.minute >= left && data.minute < left + span)
          area.createDiv({ cls: "ga-now" }).style.left = (data.minute - left) / span * 100 + "%";
      }
    }
  }
};
function sessionDialog(p) {
  const d = new Dialog(p.app, "\u0418\u0442\u043E\u0433\u0438 \u0441\u0435\u0441\u0441\u0438\u0438");
  const epoch = p.data.epoch, now = p.data.minute;
  const name = d.input("\u041D\u0430\u0437\u0432\u0430\u043D\u0438\u0435", "\u0421\u0435\u0441\u0441\u0438\u044F " + isoMinute(epoch, now).split("T")[0]);
  const start = d.input("\u0421", isoMinute(epoch, Math.floor(now / 1440) * 1440));
  const end = d.input("\u041F\u043E", isoMinute(epoch, now));
  start.type = end.type = "datetime-local";
  const scope = d.pick("\u041C\u0435\u0441\u0442\u043E", [
    ["", "\u0412\u0441\u044F \u043A\u0430\u043C\u043F\u0430\u043D\u0438\u044F"],
    ...p.data.maps.map((m) => [m.id, sceneLabel(p.data, m)])
  ]);
  const info = d.help("");
  const extra = d.form.createEl("textarea", {
    placeholder: "\u0414\u043E\u043F\u043E\u043B\u043D\u0438\u0442\u0435\u043B\u044C\u043D\u044B\u0435 \u043E\u0442\u043A\u0440\u044B\u0442\u044B\u0435 \u0432\u043E\u043F\u0440\u043E\u0441\u044B, \u043F\u043E \u043E\u0434\u043D\u043E\u043C\u0443 \u0432 \u0441\u0442\u0440\u043E\u043A\u0435"
  });
  function read() {
    if (!end.value) throw Error("\u0423\u043A\u0430\u0436\u0438\u0442\u0435 \u043A\u043E\u043D\u0435\u0446 \u0441\u0435\u0441\u0441\u0438\u0438");
    const range2 = interval(epoch, start.value, end.value);
    const { rows, errors } = collect(p);
    const result = rows.filter(
      (r) => (!scope.value || r.map === scope.value) && inWindow(r, range2.start, range2.end)
    );
    info.setText(
      "\u0417\u0430\u043F\u0438\u0441\u0435\u0439 \u0437\u0430 \u0438\u043D\u0442\u0435\u0440\u0432\u0430\u043B \xB7 " + result.length + " \xB7 \u0437\u0430\u0434\u0430\u043D\u0438\u0439 " + result.filter((r) => r.kind === "\u0417\u0430\u0434\u0430\u043D\u0438\u0435").length + (errors.length ? " \xB7 \u0441 \u043D\u0435\u0432\u0435\u0440\u043D\u043E\u0439 \u0434\u0430\u0442\u043E\u0439 \u043F\u0440\u043E\u043F\u0443\u0449\u0435\u043D\u043E " + errors.length : "")
    );
    return { range: range2, result };
  }
  function update() {
    try {
      read();
    } catch {
      info.setText("\u041F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u0433\u0440\u0430\u043D\u0438\u0446\u044B \u0438\u043D\u0442\u0435\u0440\u0432\u0430\u043B\u0430");
    }
  }
  start.onchange = end.onchange = scope.onchange = update;
  update();
  d.help(
    "\u0421\u043E\u0431\u0435\u0440\u0443\u0442\u0441\u044F \u0434\u0430\u0442\u0438\u0440\u043E\u0432\u0430\u043D\u043D\u044B\u0435 \u043A\u0430\u0440\u0442\u043E\u0447\u043A\u0438 \u0434\u043E\u0441\u043A\u0438 \u0438 \u0437\u0430\u043F\u0438\u0441\u0438 \u043F\u043B\u0430\u043D\u0430. \u041E\u0442\u043A\u0440\u044B\u0442\u044B\u0435 \u0432\u043E\u043F\u0440\u043E\u0441\u044B \u0432\u043A\u043B\u044E\u0447\u0430\u044E\u0442 \u043D\u0435\u0437\u0430\u043A\u0440\u044B\u0442\u044B\u0435 \u0437\u0430\u0434\u0430\u0447\u0438. \u041D\u0435\u0432\u044B\u043F\u043E\u043B\u043D\u0435\u043D\u043D\u044B\u0435 \u043F\u043B\u0430\u043D\u044B \u0431\u0443\u0434\u0443\u0442 \u0432\u044B\u0434\u0435\u043B\u0435\u043D\u044B \u043E\u0442\u0434\u0435\u043B\u044C\u043D\u043E."
  );
  d.submit("\u0421\u043E\u0437\u0434\u0430\u0442\u044C \u0438\u0442\u043E\u0433\u0438", async () => {
    const title = name.value.trim();
    if (!title) throw Error("\u0423\u043A\u0430\u0436\u0438\u0442\u0435 \u043D\u0430\u0437\u0432\u0430\u043D\u0438\u0435 \u0441\u0435\u0441\u0441\u0438\u0438");
    const { range: range2, result } = read();
    const rows = [];
    for (const r of result) {
      rows.push({
        ...r,
        map: p.data.maps.find((m) => m.id === r.map)?.name ?? "",
        path: r.file?.path,
        body: r.file ? await p.app.vault.cachedRead(r.file) : void 0
      });
    }
    const folder = "\u041A\u0430\u043C\u043F\u0430\u043D\u0438\u044F";
    if (!p.app.vault.getAbstractFileByPath(folder)) await p.app.vault.createFolder(folder);
    const path2 = await p.sheetPath(title, folder + "/\u0421\u0435\u0441\u0441\u0438\u0438");
    const meta = (0, import_obsidian2.stringifyYaml)({ tags: ["gurps/session"], "gm-from": start.value, "gm-to": end.value });
    const body = report(epoch, range2.start, range2.end, rows, extra.value);
    const saved = await p.app.vault.create(
      path2 + ".md",
      "---\n" + meta.trimEnd() + "\n---\n\n# " + title + "\n\n" + body
    );
    const leaf = p.app.workspace.getLeaf("tab");
    await leaf.openFile(saved, { state: { mode: "source" } });
  });
}

// src/stops.ts
function movingPieces(scene) {
  const mobile = /* @__PURE__ */ new Map();
  const waiting = [];
  for (const [index, actor] of scene.actors.entries()) {
    let wait2 = function(end) {
      if (end > at) waiting.push({ name: actor.name, from: here, to: here, start: at, end, members: 1 });
    };
    var wait = wait2;
    let here = actor.origin, at = 0;
    for (const leg of actor.legs) {
      wait2(leg.start);
      if (leg.end > leg.start) {
        const key = JSON.stringify([leg.group ?? index, leg.start, leg.end]);
        const prior = mobile.get(key);
        if (!prior) mobile.set(key, { ...leg, name: actor.name, members: 1 });
        else {
          prior.members++;
          prior.name += ", " + actor.name;
          for (const k of ["from", "to"]) {
            const a = prior[k], b = leg[k];
            prior[k] = { x: a.x + (b.x - a.x) / prior.members, y: a.y + (b.y - a.y) / prior.members };
          }
        }
      }
      at = leg.end;
      here = leg.to;
    }
    wait2(Infinity);
  }
  return { moving: [...mobile.values()], waiting };
}
function sample(m, t) {
  const f = (t - m.start) / (m.end - m.start);
  return { x: m.from.x + (m.to.x - m.from.x) * f, y: m.from.y + (m.to.y - m.from.y) * f };
}
function meeting(a, b, map, threshold) {
  const start = Math.max(a.start, b.start), end = Math.min(a.end, b.end);
  if (end <= start || a.group && a.group === b.group) return;
  const aspect = map.aspect ?? 1;
  const a0 = sample(a, start), b0 = sample(b, start), a1 = sample(a, end), b1 = sample(b, end);
  const x = a0.x - b0.x, y = (a0.y - b0.y) / aspect;
  const dx = a1.x - b1.x - x, dy = (a1.y - b1.y) / aspect - y;
  const norm2 = dx * dx + dy * dy;
  if (norm2 < 1e-24) return;
  const fraction = Math.min(1, -(x * dx + y * dy) / norm2);
  if (fraction <= 1e-10 || Math.hypot(x + dx * fraction, y + dy * fraction) * map.widthKm * 1e3 > threshold + 1e-8)
    return;
  const at = start + (end - start) * fraction;
  const first = sample(a, at), second = sample(b, at);
  return {
    at,
    kind: "\u0412\u0441\u0442\u0440\u0435\u0447\u0430",
    title: a.name + " \u2194 " + b.name,
    map: map.id,
    point: { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 }
  };
}
function timelineStops(data, rows) {
  const result = [];
  if (data.pauseEvents === false) return result;
  for (const r of rows) {
    if (!r.file || r.status === "\u0413\u043E\u0442\u043E\u0432\u043E" || r.status === "\u041E\u0442\u043C\u0435\u043D\u0435\u043D\u043E") continue;
    const common = { title: r.title, map: r.map, file: r.file.path };
    if (r.kind === "\u0417\u0430\u0434\u0430\u043D\u0438\u0435") result.push({ ...common, kind: "\u0421\u0440\u043E\u043A \u0437\u0430\u0434\u0430\u043D\u0438\u044F", at: r.end });
    else if (r.kind === "\u0421\u0446\u0435\u043D\u0430" || r.kind === "\u0421\u043E\u0431\u044B\u0442\u0438\u0435") result.push({ ...common, kind: r.kind, at: r.start });
  }
  for (const map of data.maps) {
    const { moving, waiting } = movingPieces(map);
    for (const [i, a] of moving.entries()) {
      result.push({ at: a.end, kind: "\u041F\u0440\u0438\u0431\u044B\u0442\u0438\u0435", title: a.name, map: map.id, point: a.to });
      const compare = (b) => {
        const crossing = meeting(a, b, map, data.meetingMetres ?? 1);
        if (crossing) result.push(crossing);
      };
      for (let j = i + 1; j < moving.length; j++) compare(moving[j]);
      for (const stationary of waiting) compare(stationary);
    }
  }
  return result.sort((a, b) => a.at - b.at);
}
function nextStops(stops, from, to) {
  const direction = Math.sign(to - from);
  const eps = 1e-8;
  const inRange = (s) => direction * (s.at - from) > eps && direction * (to - s.at) >= -eps;
  const first = direction > 0 ? stops.find(inRange) : [...stops].reverse().find(inRange);
  return first ? stops.filter((s) => Math.abs(s.at - first.at) < eps) : [];
}

// src/time-ui.ts
function stopsFor(p) {
  return p.data.pauseEvents === false ? [] : timelineStops(p.data, collect(p).rows);
}
function timeOptions(p) {
  const d = new Dialog(p.app, "\u041E\u0441\u0442\u0430\u043D\u043E\u0432\u043A\u0438 \u0432\u0440\u0435\u043C\u0435\u043D\u0438");
  const active = d.pick(
    "\u041F\u0440\u0438 \u043F\u0435\u0440\u0435\u043C\u043E\u0442\u043A\u0435",
    [
      ["yes", "\u041E\u0441\u0442\u0430\u043D\u0430\u0432\u043B\u0438\u0432\u0430\u0442\u044C\u0441\u044F \u043D\u0430 \u0441\u043E\u0431\u044B\u0442\u0438\u044F\u0445"],
      ["no", "\u041F\u0435\u0440\u0435\u043C\u0430\u0442\u044B\u0432\u0430\u0442\u044C \u0431\u0435\u0437 \u043E\u0441\u0442\u0430\u043D\u043E\u0432\u043E\u043A"]
    ],
    p.data.pauseEvents === false ? "no" : "yes"
  );
  const distance2 = d.input("\u0420\u0430\u0441\u0441\u0442\u043E\u044F\u043D\u0438\u0435 \u0432\u0441\u0442\u0440\u0435\u0447\u0438, \u043C", String(p.data.meetingMetres ?? 1));
  d.help(
    "\u0427\u0430\u0441\u044B \u043E\u0441\u0442\u0430\u043D\u043E\u0432\u044F\u0442\u0441\u044F \u043D\u0430 \u0441\u0440\u043E\u043A\u0435 \u0437\u0430\u0434\u0430\u043D\u0438\u044F, \u0441\u0446\u0435\u043D\u0435, \u0441\u043E\u0431\u044B\u0442\u0438\u0438, \u043F\u0440\u0438\u0431\u044B\u0442\u0438\u0438 \u0438\u043B\u0438 \u043F\u0440\u0438 \u043D\u0430\u0438\u0431\u043E\u043B\u044C\u0448\u0435\u043C \u0441\u0431\u043B\u0438\u0436\u0435\u043D\u0438\u0438 \u0433\u0440\u0443\u043F\u043F. \u0414\u043B\u044F \u0433\u0440\u0443\u043F\u043F\u044B \u0443\u0447\u0438\u0442\u044B\u0432\u0430\u0435\u0442\u0441\u044F \u0435\u0451 \u0446\u0435\u043D\u0442\u0440. \u0420\u0430\u0431\u043E\u0442\u0430\u0435\u0442 \u0432 \u043E\u0431\u0435 \u0441\u0442\u043E\u0440\u043E\u043D\u044B."
  );
  d.submit("\u0421\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C", () => {
    p.data.meetingMetres = asNumber(distance2, 0, 1e7, false);
    p.data.pauseEvents = active.value === "yes";
    p.refresh();
  });
}
function travelTo(p, to, apply, stops = stopsFor(p)) {
  const hits = nextStops(stops, p.data.minute, to);
  if (!hits.length) {
    apply(to);
    return;
  }
  const at = hits[0].at;
  apply(at);
  const d = new Dialog(p.app, "\u041E\u0441\u0442\u0430\u043D\u043E\u0432\u043A\u0430 \xB7 " + stamp(p.data, at));
  for (const hit of hits) {
    const row = d.form.createDiv({ cls: "ga-time-hit" });
    const map = p.data.maps.find((m) => m.id === hit.map);
    row.createEl("small", { text: hit.kind + (map ? " \xB7 " + sceneLabel(p.data, map) : "") });
    row.createEl("strong", { text: hit.title });
    const tools = row.createDiv({ cls: "ga-tabs" });
    if (hit.file)
      button(tools, "\u041E\u0442\u043A\u0440\u044B\u0442\u044C \u0441\u0446\u0435\u043D\u0443", "book-open", () => {
        d.close();
        void p.openNote(hit.file, "tab");
      });
    if (map)
      button(
        tools,
        hit.file ? "\u041E\u0442\u043A\u0440\u044B\u0442\u044C \u043A\u0430\u0440\u0442\u0443" : "\u041E\u0442\u043A\u0440\u044B\u0442\u044C \u0441\u0446\u0435\u043D\u0443",
        "map",
        asyncAction(async () => {
          d.close();
          const view = await p.show();
          view?.jumpToPlace({
            map: map.id,
            point: hit.point ?? { x: 0.5, y: 0.5 },
            zoom: hit.point ? Math.max(1, Math.min(25e3, map.widthKm * 1e3 / 40)) : 1
          });
        })
      );
  }
  const bar = d.form.createDiv({ cls: "ga-actions" });
  button(bar, "\u041E\u0441\u0442\u0430\u0442\u044C\u0441\u044F", "pause", () => d.close());
  if (Math.abs(to - at) > 1e-8) {
    d.help("\u0426\u0435\u043B\u044C \u043F\u0435\u0440\u0435\u043C\u043E\u0442\u043A\u0438 \xB7 " + stamp(p.data, to));
    button(bar, "\u041F\u0440\u043E\u0434\u043E\u043B\u0436\u0438\u0442\u044C", "fast-forward", () => {
      d.close();
      travelTo(p, to, apply, stops);
    }).addClass("mod-cta");
  }
  d.open();
}

// src/place-ui.ts
var import_obsidian3 = require("obsidian");
function placeDialog(p, spot, caption) {
  const d = new Dialog(p.app, "\u0421\u0441\u044B\u043B\u043A\u0430 \u043D\u0430 \u043C\u0435\u0441\u0442\u043E");
  const title = d.input("\u041F\u043E\u0434\u043F\u0438\u0441\u044C", caption);
  const zoom = d.input("\u041F\u0440\u0438\u0431\u043B\u0438\u0436\u0435\u043D\u0438\u0435", String(+spot.zoom.toFixed(2)));
  const files = p.app.vault.getMarkdownFiles().filter((f) => !p.sheetId(f) && !p.app.metadataCache.getFileCache(f)?.frontmatter?.["gurps-library"]);
  const items = files.map((f) => [f.path, f.path.slice(0, -3)]).sort((a, b) => a[1].localeCompare(b[1], "ru"));
  const note = d.pick("\u0414\u043E\u0431\u0430\u0432\u0438\u0442\u044C \u0432 \u043A\u043E\u043D\u0435\u0446 \u0437\u0430\u043C\u0435\u0442\u043A\u0438", [["", "\u0422\u043E\u043B\u044C\u043A\u043E \u0441\u043A\u043E\u043F\u0438\u0440\u043E\u0432\u0430\u0442\u044C \u0441\u0441\u044B\u043B\u043A\u0443"], ...items]);
  const link = () => {
    if (!title.value.trim()) throw Error("\u0423\u043A\u0430\u0436\u0438\u0442\u0435 \u043F\u043E\u0434\u043F\u0438\u0441\u044C");
    return placeLink(p.app.vault.getName(), title.value, { ...spot, zoom: asNumber(zoom, 0.3, 25e3, false) });
  };
  d.help("\u0421\u0441\u044B\u043B\u043A\u0430 \u043E\u0442\u043A\u0440\u043E\u0435\u0442 \u044D\u0442\u043E\u0442 \u044D\u0442\u0430\u0436 \u0438 \u0432\u044B\u0434\u0435\u043B\u0438\u0442 \u0432\u044B\u0431\u0440\u0430\u043D\u043D\u0443\u044E \u0442\u043E\u0447\u043A\u0443. \u0415\u0451 \u043C\u043E\u0436\u043D\u043E \u0432\u0441\u0442\u0430\u0432\u0438\u0442\u044C \u043A\u0430\u043A \u043E\u0431\u044B\u0447\u043D\u0443\u044E \u0441\u0441\u044B\u043B\u043A\u0443 Markdown.");
  d.submit("\u0413\u043E\u0442\u043E\u0432\u043E", async () => {
    const value = link();
    if (!note.value) {
      await navigator.clipboard.writeText(value);
      new import_obsidian3.Notice("\u0421\u0441\u044B\u043B\u043A\u0430 \u0441\u043A\u043E\u043F\u0438\u0440\u043E\u0432\u0430\u043D\u0430");
      return;
    }
    const file = p.app.vault.getFileByPath(note.value);
    if (!file) throw Error("\u0417\u0430\u043C\u0435\u0442\u043A\u0430 \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D\u0430");
    await p.app.vault.process(file, (text) => {
      if (text.includes(value)) throw Error("\u042D\u0442\u0430 \u0441\u0441\u044B\u043B\u043A\u0430 \u0443\u0436\u0435 \u0435\u0441\u0442\u044C \u0432 \u0437\u0430\u043C\u0435\u0442\u043A\u0435");
      return text + "\n\n" + value + "\n";
    });
    new import_obsidian3.Notice("\u0421\u0441\u044B\u043B\u043A\u0430 \u0434\u043E\u0431\u0430\u0432\u043B\u0435\u043D\u0430 \xB7 " + file.basename);
  });
}
function registerPlaces(p) {
  async function navigate(params) {
    try {
      if (params.vault && params.vault !== p.app.vault.getName())
        throw Error("\u0421\u0441\u044B\u043B\u043A\u0430 \u043E\u0442\u043D\u043E\u0441\u0438\u0442\u0441\u044F \u043A \u0434\u0440\u0443\u0433\u043E\u043C\u0443 \u0445\u0440\u0430\u043D\u0438\u043B\u0438\u0449\u0443");
      const place = parsePlace(params);
      if (!p.data.maps.some((m) => m.id === place.map)) throw Error("\u042D\u0442\u043E\u0442 \u044D\u0442\u0430\u0436 \u0438\u043B\u0438 \u043A\u0430\u0440\u0442\u0430 \u0443\u0434\u0430\u043B\u0435\u043D\u044B");
      const view = await p.show();
      view?.jumpToPlace(place);
    } catch (e) {
      new import_obsidian3.Notice(e instanceof Error ? e.message : String(e));
    }
  }
  p.registerObsidianProtocolHandler(action, (params) => void navigate(params));
  p.registerMarkdownPostProcessor((el) => {
    for (const a of el.querySelectorAll('a[href^="obsidian://' + action + '?"]')) {
      a.addClass("ga-place-link");
      a.onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        void navigate(Object.fromEntries(new URL(a.href).searchParams));
      };
    }
  });
  p.addCommand({
    id: "place-link",
    name: "\u0412\u0441\u0442\u0430\u0432\u0438\u0442\u044C \u0441\u0441\u044B\u043B\u043A\u0443 \u043D\u0430 \u043C\u0435\u0442\u043A\u0443 \u043A\u0430\u0440\u0442\u044B",
    editorCallback: (editor) => {
      const spots = p.data.maps.flatMap((map) => map.pins.map((pin) => ({ map, pin })));
      if (!spots.length)
        return void new import_obsidian3.Notice(
          "\u0414\u043B\u044F \u043F\u0440\u043E\u0438\u0437\u0432\u043E\u043B\u044C\u043D\u043E\u0439 \u0442\u043E\u0447\u043A\u0438 \u0438\u0441\u043F\u043E\u043B\u044C\u0437\u0443\u0439\u0442\u0435 \u043F\u0440\u0430\u0432\u0443\u044E \u043A\u043D\u043E\u043F\u043A\u0443 \u043D\u0430 \u043A\u0430\u0440\u0442\u0435 \u2192 \xAB\u0421\u0441\u044B\u043B\u043A\u0430 \u043D\u0430 \u044D\u0442\u043E \u043C\u0435\u0441\u0442\u043E\xBB"
        );
      const d = new Dialog(p.app, "\u041C\u0435\u0441\u0442\u043E \u043D\u0430 \u043A\u0430\u0440\u0442\u0435");
      const pick = d.pick(
        "\u041A\u0430\u0440\u0442\u0430 \u0438 \u043C\u0435\u0442\u043A\u0430",
        spots.map(({ map, pin }, i) => [String(i), map.name + " / " + pin.name]),
        "0"
      );
      const zoom = d.input("\u041F\u0440\u0438\u0431\u043B\u0438\u0436\u0435\u043D\u0438\u0435", "4");
      d.submit("\u0412\u0441\u0442\u0430\u0432\u0438\u0442\u044C", () => {
        const { map, pin } = spots[+pick.value];
        editor.replaceSelection(
          placeLink(p.app.vault.getName(), pin.name, {
            map: map.id,
            pin: pin.id,
            point: pin.point,
            zoom: asNumber(zoom, 0.3, 25e3, false)
          })
        );
      });
    }
  });
}

// src/encounter-ui.ts
var import_obsidian4 = require("obsidian");

// src/folders.ts
function layout(s, key) {
  return (s.organization ??= {})[key] ??= { folders: [], slots: [] };
}
function labels(s, key) {
  if (key === "\u0427\u0435\u0440\u0442\u044B") return [...s.traits];
  if (key === "\u0421\u043D\u0430\u0440\u044F\u0436\u0435\u043D\u0438\u0435") return [...s.gear];
  if (key === "\u041C\u043E\u0434\u0438\u0444\u0438\u043A\u0430\u0442\u043E\u0440\u044B") return s.effects.map((e) => e.source + " \u2192 " + e.target);
  return s.lists[key].map((e) => e.name);
}
function syncFolders(s, save) {
  for (const key of Object.keys(s.organization ?? {})) {
    const tree = layout(s, key);
    const names = labels(s, key);
    if (save) {
      tree.labels = names;
      tree.slots = names.map((_, i) => tree.slots[i] ?? "");
      continue;
    }
    if (tree.labels) {
      const ids = /* @__PURE__ */ new Map();
      tree.labels.forEach((name, i) => {
        if (!ids.has(name)) ids.set(name, []);
        ids.get(name).push(tree.slots[i] || "");
      });
      tree.slots = names.map((name) => ids.get(name)?.shift() || "");
      delete tree.labels;
    }
    for (const f of tree.folders) if (!pathTo(tree, f.parent, f.id)) f.parent = "";
  }
}
function pathTo(tree, id, exclude = "") {
  const seen = /* @__PURE__ */ new Set([exclude]), parts = [];
  while (id) {
    const f = tree.folders.find((f2) => f2.id === id);
    if (!f || seen.has(id)) return;
    seen.add(id);
    parts.unshift(f.name);
    id = f.parent;
  }
  return parts;
}
function putFolder(tree, name, parent = "", id = crypto.randomUUID()) {
  name = name.trim();
  if (!name || !pathTo(tree, parent, id)) throw Error("\u041F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u0438\u043C\u044F \u0438 \u0440\u0430\u0441\u043F\u043E\u043B\u043E\u0436\u0435\u043D\u0438\u0435 \u043F\u0430\u043F\u043A\u0438");
  if (tree.folders.some((f) => f.id !== id && f.name === name && f.parent === parent))
    throw Error("\u0422\u0430\u043A\u0430\u044F \u043F\u0430\u043F\u043A\u0430 \u0443\u0436\u0435 \u0435\u0441\u0442\u044C");
  const prev = tree.folders.find((f) => f.id === id);
  if (prev) Object.assign(prev, { name, parent });
  else tree.folders.push({ id, name, parent });
  return id;
}
function removeFolder(tree, id) {
  const f = tree.folders.find((f2) => f2.id === id);
  if (!f) return;
  tree.slots = tree.slots.map((v) => v === id ? f.parent : v);
  tree.folders = tree.folders.filter((v) => v !== f);
  for (const child of tree.folders) if (child.parent === id) child.parent = f.parent;
}
function fileUnder(s, key, index, parts) {
  if (!parts.length) return;
  const tree = layout(s, key);
  let parent = "";
  for (const name of parts) {
    if (!name.trim()) continue;
    parent = tree.folders.find((f) => f.parent === parent && f.name === name)?.id ?? putFolder(tree, name, parent);
  }
  tree.slots[index] = parent;
}
function dropIndex(s, key, i) {
  s.organization?.[key]?.slots.splice(i, 1);
}

// src/rules.ts
var inactive = "(\u0432\u044B\u043A\u043B.) ";
function activeName(value) {
  return value.startsWith(inactive) ? value.slice(inactive.length) : value;
}
function enabledName(value, enabled) {
  return (enabled ? "" : inactive) + activeName(value);
}
function traitName(s) {
  return activeName(s).replace(/ · ур\. -?[\d.]+$/, "");
}
function traitLevel(s) {
  return Number(s.match(/ · ур\. (-?[\d.]+)$/)?.[1] ?? 1);
}
function modifiers(traits, gear, effects) {
  const values = /* @__PURE__ */ new Map();
  for (const effect2 of effects) {
    const source = [...traits, ...gear].find(
      (s) => !s.startsWith(inactive) && traitName(s) === traitName(effect2.source)
    );
    if (!source) continue;
    const amount = effect2.amount * (effect2.perLevel ? traitLevel(source) : 1);
    if (!Number.isFinite(amount)) throw Error("\u041F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u043C\u043E\u0434\u0438\u0444\u0438\u043A\u0430\u0442\u043E\u0440 " + effect2.source);
    const target = activeName(effect2.target);
    values.set(target, (values.get(target) ?? 0) + amount);
  }
  return values;
}
function requirementMet(rule, levels) {
  const test = (child) => requirementMet(child, levels);
  let ok;
  if (rule.children) ok = rule.all ? rule.children.every(test) : rule.children.some(test);
  else {
    const hits = (rule.names ?? []).filter((name) => {
      const level = levels.get(name);
      return level !== void 0 && level >= (rule.min ?? -Infinity) && level <= (rule.max ?? Infinity);
    });
    ok = hits.length >= (rule.count ?? 1);
  }
  return rule.not ? !ok : ok;
}
function requirementLabel(rule) {
  const label2 = rule.children ? rule.children.map(requirementLabel).join(rule.all ? " \u0438 " : " \u0438\u043B\u0438 ") : (rule.label || rule.names?.join(" / ") || "\u0443\u0441\u043B\u043E\u0432\u0438\u0435 GMentor") + (rule.min !== void 0 ? " \u2265 " + rule.min : "") + (rule.max !== void 0 ? " \u2264 " + rule.max : "");
  return (rule.not ? "\u0438\u0441\u043A\u043B\u044E\u0447\u0430\u0435\u0442 " : "") + label2;
}
function training(value) {
  const match = value.toUpperCase().match(/^(ST|DX|IQ|HT|WILL|PER)\/(E|A|H|VH|W)@(\d+)$/);
  if (!match) return;
  const [, attribute2, difficulty, points] = match;
  return { attribute: attribute2, difficulty, points: Number(points) };
}
function skillLevel(diff, points, stats) {
  const [base, difficulty] = diff.toUpperCase().split("/");
  const penalty = { E: 0, A: 1, H: 2, VH: 3, W: 3 };
  if (difficulty === "W") points /= 3;
  if (points < 1 || !Object.hasOwn(stats, base) || !Object.hasOwn(penalty, difficulty)) return void 0;
  return stats[base] - penalty[difficulty] + (points < 2 ? 0 : 1 + Math.floor(points / 4));
}
function resolveLevels(entries2, stats, bonuses, evaluate) {
  const base = /* @__PURE__ */ new Map();
  const byName = /* @__PURE__ */ new Map();
  const cache = /* @__PURE__ */ new Map();
  const pending = /* @__PURE__ */ new Set();
  for (const row of entries2) {
    byName.set(activeName(row.name), row);
    const learned = training(row.value);
    if (!learned || row.name.startsWith(inactive)) continue;
    const score = skillLevel(learned.attribute + "/" + learned.difficulty, learned.points, stats);
    if (score !== void 0) base.set(row.name, score);
  }
  function calculate(row) {
    if (cache.has(row)) return cache.get(row);
    if (pending.has(row)) throw Error("\u0426\u0438\u043A\u043B\u0438\u0447\u0435\u0441\u043A\u0430\u044F \u0437\u0430\u0432\u0438\u0441\u0438\u043C\u043E\u0441\u0442\u044C \u043D\u0430\u0432\u044B\u043A\u043E\u0432 \u2014 " + row.name);
    pending.add(row);
    const learned = training(row.value);
    const reference = row.value.match(/^@(.+?)([+-]\d+)?$/);
    let result;
    if (reference) {
      const parent = byName.get(reference[1]);
      if (!parent) throw Error("\u041D\u0435\u0442 \u0431\u0430\u0437\u043E\u0432\u043E\u0433\u043E \u043D\u0430\u0432\u044B\u043A\u0430 \u2014 " + reference[1]);
      result = calculate(parent) + Number(reference[2] ?? 0);
    } else if (learned) {
      const diff = learned.attribute + "/" + learned.difficulty;
      let best = -Infinity, bestSkill = -Infinity;
      for (const d of row.defaults ?? []) {
        const parent = byName.get(activeName(d.name));
        const source = row.technique && parent ? calculate(parent) : base.get(d.name);
        if (source !== void 0) bestSkill = Math.max(bestSkill, source + d.modifier);
        if (Object.hasOwn(stats, d.name)) best = Math.max(best, stats[d.name] + d.modifier);
      }
      best = Math.max(best, bestSkill);
      if (row.technique) result = best + Math.max(0, learned.points - (learned.difficulty === "H" ? 1 : 0));
      else if (!learned.points) result = best;
      else {
        const first = skillLevel(diff, learned.difficulty === "W" ? 3 : 1, stats);
        const delta = bestSkill - first;
        const credit = delta < 0 ? 0 : delta === 0 ? 1 : delta === 1 ? 2 : 4 * (delta - 1);
        result = skillLevel(diff, learned.points + credit, stats) ?? best;
      }
      if (!Number.isFinite(result))
        throw Error(row.name + " \u2014 \u043D\u0435\u0442 \u0443\u0440\u043E\u0432\u043D\u044F \u043F\u043E \u0443\u043C\u043E\u043B\u0447\u0430\u043D\u0438\u044E. \u0423\u043A\u0430\u0436\u0438\u0442\u0435 \u043E\u0447\u043A\u0438 \u0438\u043B\u0438 \u0444\u0438\u043A\u0441\u0438\u0440\u043E\u0432\u0430\u043D\u043D\u044B\u0439 \u0443\u0440\u043E\u0432\u0435\u043D\u044C.");
    } else result = evaluate(row.value, row.name);
    pending.delete(row);
    result += bonuses.get(activeName(row.name)) ?? 0;
    cache.set(row, result);
    return result;
  }
  return entries2.map((row) => ({ name: row.name, value: String(calculate(row)), damage: row.damage }));
}

// src/sheet.ts
var attributes = [
  "ST",
  "DX",
  "IQ",
  "HT",
  "WILL",
  "PER",
  "HP",
  "FP",
  "\u0421\u043A\u043E\u0440\u043E\u0441\u0442\u044C",
  "\u0425\u043E\u0434",
  "\u0423\u043A\u043B\u043E\u043D\u0435\u043D\u0438\u0435",
  "DR"
];
var groups = ["\u041D\u0430\u0432\u044B\u043A\u0438", "\u0417\u0430\u043A\u043B\u0438\u043D\u0430\u043D\u0438\u044F", "\u0422\u0435\u0445\u043D\u0438\u043A\u0438", "\u0410\u0442\u0430\u043A\u0438"];
var profileKeys = [
  "\u0418\u0433\u0440\u043E\u043A",
  "\u041A\u0430\u043C\u043F\u0430\u043D\u0438\u044F",
  "\u0420\u0430\u0441\u0430",
  "\u0412\u043E\u0437\u0440\u0430\u0441\u0442",
  "\u041F\u043E\u043B",
  "\u0420\u043E\u0441\u0442",
  "\u0412\u0435\u0441",
  "\u0422\u0423",
  "\u041E\u0447\u043A\u0438",
  "\u041E\u043F\u0438\u0441\u0430\u043D\u0438\u0435"
];
function blank(name = "") {
  return {
    name,
    profile: {},
    stats: { ST: "10", DX: "10", IQ: "10", HT: "10", DR: "0" },
    hp: "",
    fp: "",
    lists: { \u041D\u0430\u0432\u044B\u043A\u0438: [], \u0417\u0430\u043A\u043B\u0438\u043D\u0430\u043D\u0438\u044F: [], \u0422\u0435\u0445\u043D\u0438\u043A\u0438: [], \u0410\u0442\u0430\u043A\u0438: [] },
    traits: [],
    effects: [],
    gear: [],
    notes: ""
  };
}
function parseEntry(line) {
  const match = line.trim().match(/^(.+?)\s*=\s*([^|]+?)(?:\s*\|\s*(.+))?$/);
  if (!match) return null;
  return { name: match[1].trim(), value: match[2].trim(), damage: match[3]?.trim() ?? "" };
}
function damageDice(s) {
  const match = s.replace(/\s/g, "").match(/^(\d{0,3})[dд]6?([+-]\d+)?$/i);
  if (!match || +(match[1] || 1) < 1 || +(match[1] || 1) > 100) throw Error("\u0423\u0440\u043E\u043D \u0443\u043A\u0430\u0437\u044B\u0432\u0430\u0435\u0442\u0441\u044F \u0432 \u0432\u0438\u0434\u0435 2d6+1");
  return { count: Number(match[1] || 1), modifier: Number(match[2] || 0) };
}
function bounds(text) {
  const m = text.trim().match(/^(-?\d+)\s*(?:[-–—]\s*(-?\d+))?$/);
  if (!m || +m[1] > +(m[2] ?? m[1]) || Math.abs(+m[1]) > 1e6 || Math.abs(+(m[2] ?? m[1])) > 1e6)
    throw Error("\u0423\u043A\u0430\u0436\u0438\u0442\u0435 \u0447\u0438\u0441\u043B\u043E \u0438\u043B\u0438 \u0434\u0438\u0430\u043F\u0430\u0437\u043E\u043D \u043F\u043E \u0432\u043E\u0437\u0440\u0430\u0441\u0442\u0430\u043D\u0438\u044E, \u043D\u0430\u043F\u0440\u0438\u043C\u0435\u0440 8\u201312");
  return { min: +m[1], max: +(m[2] ?? m[1]) };
}
function instantiate(sheet, random = Math.random) {
  const stats = {};
  const bonuses = modifiers(sheet.traits, sheet.gear, sheet.effects);
  function value(input, field4) {
    const s = input.replace(/\s/g, "").replace(",", ".");
    const relative = s.match(/^(ST|DX|IQ|HT|WILL|PER|HP|FP)([+-]\d+)?$/i);
    if (relative && relative[1].toUpperCase() in stats)
      return stats[relative[1].toUpperCase()] + +(relative[2] || 0);
    if (field4 === "\u0421\u043A\u043E\u0440\u043E\u0441\u0442\u044C" && /^\d{1,5}\.\d+$/.test(s)) return +s;
    try {
      const { min, max } = bounds(s);
      return min === max ? min : min + Math.floor(random() * (max - min + 1));
    } catch (e) {
      throw Error(field4 + " \u2014 " + e.message);
    }
  }
  function take(key, fallback) {
    const raw = sheet.stats[key];
    const offset = (key === "\u0421\u043A\u043E\u0440\u043E\u0441\u0442\u044C" || key === "\u0425\u043E\u0434") && /^[+-]\d+(?:[.,]\d+)?$/.test(raw);
    const base = offset ? fallback + Number(raw.replace(",", ".")) : raw ? value(raw, key) : fallback;
    stats[key] = base + (bonuses.get(key) ?? 0);
  }
  for (const k of ["ST", "DX", "IQ", "HT"]) take(k, 10);
  take("WILL", stats.IQ);
  take("PER", stats.IQ);
  take("HP", stats.ST);
  take("FP", stats.HT);
  take("\u0421\u043A\u043E\u0440\u043E\u0441\u0442\u044C", (stats.DX + stats.HT) / 4);
  take("\u0425\u043E\u0434", Math.floor(stats.\u0421\u043A\u043E\u0440\u043E\u0441\u0442\u044C));
  take("\u0423\u043A\u043B\u043E\u043D\u0435\u043D\u0438\u0435", Math.floor(stats.\u0421\u043A\u043E\u0440\u043E\u0441\u0442\u044C) + 3);
  take("DR", 0);
  if (stats.HP < 1 || stats.FP < 0) throw Error("\u041C\u0438\u043D\u0438\u043C\u0443\u043C HP \u2014 1, FP \u2014 0");
  const entries2 = groups.flatMap((group) => sheet.lists[group]);
  for (const row of entries2) if (row.damage) damageDice(row.damage);
  const rolls = resolveLevels(entries2, stats, bonuses, value);
  const levels = new Map(Object.entries(stats));
  for (const trait of sheet.traits)
    if (!trait.startsWith(inactive)) levels.set(traitName(trait), traitLevel(trait));
  for (const row of rolls) if (!row.name.startsWith(inactive)) levels.set(row.name, +row.value);
  const warnings = [];
  for (const row of entries2) {
    if (row.name.startsWith(inactive)) continue;
    if (row.requires && !requirementMet(row.requires, levels))
      warnings.push(row.name + " \u2014 \u0442\u0440\u0435\u0431\u0443\u0435\u0442\u0441\u044F " + requirementLabel(row.requires));
    const ref = row.value.match(/^@(.+?)([+-]\d+)?$/);
    if (ref && !levels.has(ref[1])) warnings.push(row.name + " \u2014 \u043E\u0442\u043A\u043B\u044E\u0447\u0451\u043D \u043D\u0430\u0432\u044B\u043A " + ref[1]);
  }
  const current = (v, key) => {
    if (!v) return stats[key];
    if (!/^-?\d+$/.test(v) || +v > stats[key]) throw Error("\u041F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u0442\u0435\u043A\u0443\u0449\u0435\u0435 \u0437\u043D\u0430\u0447\u0435\u043D\u0438\u0435 " + key);
    return +v;
  };
  return {
    stats,
    hp: current(sheet.hp, "HP"),
    fp: current(sheet.fp, "FP"),
    rolls,
    warnings,
    status: "",
    initiative: stats.\u0421\u043A\u043E\u0440\u043E\u0441\u0442\u044C,
    notes: ""
  };
}
var health = /^HP \*\*(.*?)\/(.*?)\*\* · FP \*\*(.*?)\/(.*?)\*\* · Скорость \*\*(.*?)\*\* · Ход \*\*(.*?)\*\*\s*$/;
var profile = /^- (.+?) — (.*)$/;
var known = ["\u0425\u0430\u0440\u0430\u043A\u0442\u0435\u0440\u0438\u0441\u0442\u0438\u043A\u0438", ...groups, "\u0427\u0435\u0440\u0442\u044B", "\u0421\u043D\u0430\u0440\u044F\u0436\u0435\u043D\u0438\u0435", "\u0414\u043D\u0435\u0432\u043D\u0438\u043A \u043F\u0435\u0440\u0441\u043E\u043D\u0430\u0436\u0430"];
function formula(v) {
  return record(v) && typeof v.raw === "string" && typeof v.display === "string";
}
function validRules(v) {
  if (!record(v) || !record(v.stats) || !Object.values(v.stats).every(formula) || !record(v.rows) || !listOf(v.effects, effect))
    return false;
  for (const rows of Object.values(v.rows)) {
    if (!Array.isArray(rows) || !rows.every((row) => formula(row) && isEntry(row))) return false;
  }
  if (v.organization === void 0) return true;
  if (!record(v.organization)) return false;
  for (const [section, tree] of Object.entries(v.organization)) {
    if (![...groups, "\u0427\u0435\u0440\u0442\u044B", "\u0421\u043D\u0430\u0440\u044F\u0436\u0435\u043D\u0438\u0435", "\u041C\u043E\u0434\u0438\u0444\u0438\u043A\u0430\u0442\u043E\u0440\u044B"].includes(section) || !record(tree) || !Array.isArray(tree.slots))
      return false;
    tree.slots = tree.slots.map((slot) => slot === null ? "" : slot);
    if (!strings(tree.slots) || tree.labels !== void 0 && !strings(tree.labels) || !Array.isArray(tree.folders) || !tree.folders.every(
      (folder) => record(folder) && typeof folder.id === "string" && typeof folder.name === "string" && typeof folder.parent === "string" && (folder.color === void 0 || typeof folder.color === "string")
    ))
      return false;
  }
  return true;
}
var metaPrefix = "%%gurps-rules ";
function sheetBlock(body) {
  const longest = Math.max(3, ...Array.from(body.matchAll(/^`+/gm), (match) => match[0].length));
  const fence = "`".repeat(longest + 1);
  const newline = body.includes("\r\n") ? "\r\n" : "\n";
  return [fence + "gurps-sheet", body.trimEnd(), fence].join(newline);
}
function sheetRegion(text) {
  const start = /^(`{4,})gurps-sheet[ \t]*\r?\n/m.exec(text);
  if (!start) return;
  const offset = start.index + start[0].length;
  const end = new RegExp("^" + start[1] + "[ \\t]*(?=\\r?$)", "m").exec(text.slice(offset));
  if (!end) throw Error("\u0411\u043B\u043E\u043A \u043B\u0438\u0441\u0442\u0430 \u043F\u0435\u0440\u0441\u043E\u043D\u0430\u0436\u0430 \u043D\u0435 \u0437\u0430\u043A\u0440\u044B\u0442");
  return {
    before: text.slice(0, start.index),
    body: text.slice(offset, offset + end.index),
    after: text.slice(offset + end.index + end[0].length)
  };
}
function readSheet(text, fallback) {
  const region = sheetRegion(text);
  if (!region) return readFields(text, fallback);
  const parsed = readFields(region.body, fallback);
  return {
    sheet: parsed.sheet,
    write: (next) => region.before + sheetBlock(parsed.write(next)) + region.after
  };
}
function readFields(text, fallback) {
  const sheet = blank(fallback);
  const lines2 = text.split(/\r?\n/);
  const slots = /* @__PURE__ */ new Map();
  const headings = /* @__PURE__ */ new Map();
  let rules;
  const otherStats = [];
  let section = "";
  let fence = "";
  let checks2 = false;
  let frontmatter = lines2[0]?.trim() === "---";
  let named = false;
  lines2.forEach((line, i) => {
    if (frontmatter) {
      if (i && line.trim() === "---") frontmatter = false;
      return;
    }
    if (fence) {
      if (line.trim() === fence) {
        fence = "";
        if (checks2) slots.set(i, section);
        checks2 = false;
      } else if (checks2) {
        const row = parseEntry(line);
        if (!row) return;
        if (section === "\u0425\u0430\u0440\u0430\u043A\u0442\u0435\u0440\u0438\u0441\u0442\u0438\u043A\u0438") {
          if (!attributes.includes(row.name)) otherStats.push(line);
          else sheet.stats[row.name] = row.value;
        } else sheet.lists[section].push(row);
        slots.set(i, section);
      }
      return;
    }
    if (line.startsWith(metaPrefix) && line.endsWith("%%")) {
      const metadata = JSON.parse(line.slice(metaPrefix.length, -2));
      if (!validRules(metadata)) throw Error("\u041F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u0434\u0430\u043D\u043D\u044B\u0435 \u043F\u0440\u0430\u0432\u0438\u043B \u0432 \u0431\u043B\u043E\u043A\u0435 gurps-rules");
      rules = metadata;
      slots.set(i, "metadata");
      return;
    }
    const block = line.match(/^(`{3,}|~{3,})(.*)$/);
    if (block) {
      fence = block[1];
      checks2 = block[2].trim() === "gurps" && (section === "\u0425\u0430\u0440\u0430\u043A\u0442\u0435\u0440\u0438\u0441\u0442\u0438\u043A\u0438" || groups.includes(section));
      if (checks2) slots.set(i, section);
      return;
    }
    if (/^# /.test(line) && !named) {
      sheet.name = line.slice(2).trim();
      slots.set(i, "title");
      named = true;
      return;
    }
    if (/^#{1,6} /.test(line)) {
      section = line.startsWith("## ") ? line.slice(3).trim() : "other";
      if (known.includes(section)) headings.set(section, i);
      return;
    }
    const info = line.match(profile);
    if (!section && info && profileKeys.includes(info[1])) {
      sheet.profile[info[1]] = info[2];
      slots.set(i, "profile");
    }
    const hp = line.match(health);
    if (section === "\u0425\u0430\u0440\u0430\u043A\u0442\u0435\u0440\u0438\u0441\u0442\u0438\u043A\u0438" && hp) {
      const [, currentHP, maxHP, currentFP, maxFP, speed, move] = hp;
      sheet.hp = currentHP === "\u0430\u0432\u0442\u043E" ? "" : currentHP;
      sheet.fp = currentFP === "\u0430\u0432\u0442\u043E" ? "" : currentFP;
      Object.assign(sheet.stats, { HP: maxHP, FP: maxFP, \u0421\u043A\u043E\u0440\u043E\u0441\u0442\u044C: speed, \u0425\u043E\u0434: move });
      for (const key of ["HP", "FP", "\u0421\u043A\u043E\u0440\u043E\u0441\u0442\u044C", "\u0425\u043E\u0434"])
        if (sheet.stats[key] === "\u0430\u0432\u0442\u043E") sheet.stats[key] = "";
      slots.set(i, section);
      if (lines2[i + 1] === "" && lines2[i + 2] === "```gurps") slots.set(i + 1, section);
    }
    if ((section === "\u0427\u0435\u0440\u0442\u044B" || section === "\u0421\u043D\u0430\u0440\u044F\u0436\u0435\u043D\u0438\u0435") && line.startsWith("- ")) {
      const items = section === "\u0427\u0435\u0440\u0442\u044B" ? sheet.traits : sheet.gear;
      items.push(line.slice(2));
      slots.set(i, section);
    }
    if (section === "\u0414\u043D\u0435\u0432\u043D\u0438\u043A \u043F\u0435\u0440\u0441\u043E\u043D\u0430\u0436\u0430" && line.startsWith("> ")) {
      sheet.notes += (sheet.notes ? "\n" : "") + line.slice(2);
      slots.set(i, section);
    }
  });
  if (fence && checks2 || frontmatter) throw Error("\u0421\u043D\u0430\u0447\u0430\u043B\u0430 \u0437\u0430\u043A\u0440\u043E\u0439\u0442\u0435 \u0431\u043B\u043E\u043A \u043A\u043E\u0434\u0430 \u0438\u043B\u0438 \u0441\u0432\u043E\u0439\u0441\u0442\u0432\u0430 \u0432 \u0437\u0430\u043C\u0435\u0442\u043A\u0435");
  if (rules) {
    sheet.effects = rules.effects;
    if (rules.organization) {
      sheet.organization = rules.organization;
      syncFolders(sheet, false);
    }
    for (const [key, formula2] of Object.entries(rules.stats)) {
      if (key === "hp" || key === "fp") {
        if (sheet[key] === formula2.display) sheet[key] = formula2.raw;
      } else if (sheet.stats[key] === formula2.display) sheet.stats[key] = formula2.raw;
    }
    for (const group of groups) {
      const saved = rules.rows[group] ?? [];
      for (const entry of sheet.lists[group]) {
        const index = saved.findIndex((s) => s.name === entry.name && s.display === entry.value);
        if (index < 0) continue;
        const row = saved.splice(index, 1)[0];
        Object.assign(entry, {
          value: row.raw,
          defaults: row.defaults,
          technique: row.technique,
          requires: row.requires
        });
      }
    }
  }
  return {
    sheet,
    write: (next) => {
      const blocks = format(next, otherStats);
      const result = [];
      const written = /* @__PURE__ */ new Set();
      const add = (key) => {
        if (written.has(key)) return;
        written.add(key);
        if (blocks[key]) result.push(blocks[key]);
      };
      for (const [i, line] of lines2.entries()) {
        if (i === headings.get("\u0425\u0430\u0440\u0430\u043A\u0442\u0435\u0440\u0438\u0441\u0442\u0438\u043A\u0438")) {
          if (!named) add("title");
          if (!written.has("profile")) add("profile");
        }
        const key = slots.get(i);
        if (key) add(key);
        else result.push(line);
        for (const [heading, index] of headings) {
          if (index === i && ![...slots.values()].includes(heading)) add(heading);
        }
      }
      if (!named) add("title");
      add("profile");
      for (const key of known) {
        if (!written.has(key) && blocks[key]) {
          result.push("", "## " + key, "");
          add(key);
        }
      }
      if (!written.has("metadata") && result.at(-1) !== "") result.push("");
      add("metadata");
      return result.join("\n").trimEnd().replace(/\n/g, text.includes("\r\n") ? "\r\n" : "\n") + "\n";
    }
  };
}
function format(original, otherStats = []) {
  const sheet = structuredClone(original);
  const low = instantiate(sheet, () => 0);
  const high = instantiate(sheet, () => 1 - Number.EPSILON);
  const display = (lo, hi) => lo === hi ? String(lo) : lo + "\u2013" + hi;
  syncFolders(sheet, true);
  const rules = { organization: sheet.organization, effects: sheet.effects, stats: {}, rows: {} };
  for (const key of attributes) {
    const raw = sheet.stats[key] ?? "";
    const shown = display(low.stats[key], high.stats[key]);
    sheet.stats[key] = shown;
    if (shown !== raw) rules.stats[key] = { raw, display: shown };
  }
  for (const key of ["hp", "fp"]) {
    if (!sheet[key] && low[key] === high[key]) {
      sheet[key] = String(low[key]);
      rules.stats[key] = { raw: "", display: sheet[key] };
    }
  }
  let index = 0;
  for (const group of groups) {
    for (const row of sheet.lists[group]) {
      const shown = display(+low.rolls[index].value, +high.rolls[index].value);
      if (shown !== row.value || row.requires || row.defaults)
        (rules.rows[group] ??= []).push({ ...row, raw: row.value, display: shown });
      row.value = shown;
      index++;
    }
  }
  const out = {};
  out.metadata = metaPrefix + JSON.stringify(rules).replace(/%/g, "\\u0025").replace(/</g, "\\u003c") + "%%";
  out.title = "# " + sheet.name;
  out.profile = profileKeys.filter((k) => sheet.profile[k]).map((k) => "- " + k + " \u2014 " + sheet.profile[k]).join("\n");
  const stats = sheet.stats;
  const auto = (v) => v || "\u0430\u0432\u0442\u043E";
  const fence = (lines2) => ["```gurps", ...lines2, "```"].join("\n");
  out.\u0425\u0430\u0440\u0430\u043A\u0442\u0435\u0440\u0438\u0441\u0442\u0438\u043A\u0438 = "HP **" + auto(sheet.hp) + "/" + auto(stats.HP) + "** \xB7 FP **" + auto(sheet.fp) + "/" + auto(stats.FP) + "** \xB7 \u0421\u043A\u043E\u0440\u043E\u0441\u0442\u044C **" + auto(stats.\u0421\u043A\u043E\u0440\u043E\u0441\u0442\u044C) + "** \xB7 \u0425\u043E\u0434 **" + auto(stats.\u0425\u043E\u0434) + "**\n\n" + fence([
    ...attributes.filter((k) => !["HP", "FP", "\u0421\u043A\u043E\u0440\u043E\u0441\u0442\u044C", "\u0425\u043E\u0434"].includes(k) && stats[k]).map((k) => k + " = " + stats[k]),
    ...otherStats
  ]);
  for (const group of groups) {
    if (sheet.lists[group].length)
      out[group] = fence(
        sheet.lists[group].map((r) => r.name + " = " + r.value + (r.damage ? " | " + r.damage : ""))
      );
  }
  out.\u0427\u0435\u0440\u0442\u044B = sheet.traits.map((t) => "- " + t).join("\n");
  out.\u0421\u043D\u0430\u0440\u044F\u0436\u0435\u043D\u0438\u0435 = sheet.gear.map((t) => "- " + t).join("\n");
  out["\u0414\u043D\u0435\u0432\u043D\u0438\u043A \u043F\u0435\u0440\u0441\u043E\u043D\u0430\u0436\u0430"] = sheet.notes ? sheet.notes.split("\n").map((line) => "> " + line).join("\n") : "";
  return out;
}
function newBody(sheet) {
  const blocks = format(sheet);
  return [
    blocks.profile,
    ...known.filter((k) => blocks[k]).map((k) => "## " + k + "\n\n" + blocks[k]),
    blocks.metadata
  ].filter(Boolean).join("\n\n");
}

// src/encounters.ts
var norm = (s) => s.toLowerCase().trim();
function newRow(min = 3, max = 18) {
  return { min, max, terrain: "", text: "", file: "", next: "", pack: "", loot: "" };
}
function validateTable(table, all) {
  if (!table.name.trim() || !table.rows.length)
    throw Error("\u0423\u043A\u0430\u0436\u0438\u0442\u0435 \u043D\u0430\u0437\u0432\u0430\u043D\u0438\u0435 \u0442\u0430\u0431\u043B\u0438\u0446\u044B \u0438 \u0445\u043E\u0442\u044F \u0431\u044B \u043E\u0434\u0438\u043D \u0440\u0435\u0437\u0443\u043B\u044C\u0442\u0430\u0442");
  const used = /* @__PURE__ */ new Set();
  for (const row of table.rows) {
    if (!Number.isInteger(row.min) || !Number.isInteger(row.max) || row.min < 3 || row.max > 18 || row.min > row.max)
      throw Error("\u0414\u0438\u0430\u043F\u0430\u0437\u043E\u043D \u0434\u043E\u043B\u0436\u0435\u043D \u0431\u044B\u0442\u044C \u043E\u0442 3 \u0434\u043E 18 \u043F\u043E \u0432\u043E\u0437\u0440\u0430\u0441\u0442\u0430\u043D\u0438\u044E");
    if (!row.text.trim() && !row.next && !row.pack && !row.file && !row.loot.trim())
      throw Error("\u0414\u043E\u0431\u0430\u0432\u044C\u0442\u0435 \u0440\u0435\u0437\u0443\u043B\u044C\u0442\u0430\u0442 \u0434\u043B\u044F \u0441\u0443\u043C\u043C\u044B " + row.min + "\u2013" + row.max);
    for (let n = row.min; n <= row.max; n++) {
      const k = norm(row.terrain) + "|" + n;
      if (used.has(k)) throw Error("\u041F\u043E\u0432\u0442\u043E\u0440 \u0441\u0443\u043C\u043C\u044B " + n + " \xB7 " + (row.terrain || "\u043B\u044E\u0431\u0430\u044F \u043C\u0435\u0441\u0442\u043D\u043E\u0441\u0442\u044C"));
      used.add(k);
    }
  }
  const checked = /* @__PURE__ */ new Set(), pending = /* @__PURE__ */ new Set();
  function walk(t) {
    if (pending.has(t.id)) throw Error("\u0426\u0438\u043A\u043B\u0438\u0447\u0435\u0441\u043A\u0430\u044F \u0441\u0441\u044B\u043B\u043A\u0430 \u043D\u0430 \u0442\u0430\u0431\u043B\u0438\u0446\u0443 \xAB" + t.name + "\xBB");
    if (checked.has(t.id)) return;
    pending.add(t.id);
    for (const r of t.rows)
      if (r.next) {
        const next = r.next === table.id ? table : all.find((entry) => entry.id === r.next);
        if (!next) throw Error("\u0412\u043B\u043E\u0436\u0435\u043D\u043D\u0430\u044F \u0442\u0430\u0431\u043B\u0438\u0446\u0430 \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D\u0430");
        walk(next);
      }
    pending.delete(t.id);
    checked.add(t.id);
  }
  walk(table);
}
function outcome(table, terrain, total) {
  const rows = table.rows.filter((r) => r.min <= total && r.max >= total);
  return rows.find((r) => norm(r.terrain) === norm(terrain)) ?? rows.find((r) => !norm(r.terrain));
}
function rollTable(tables, id, terrain, random = Math.random) {
  const result = [];
  const visited = /* @__PURE__ */ new Set();
  while (id) {
    const table = tables.find((t) => t.id === id);
    if (!table) throw Error("\u0422\u0430\u0431\u043B\u0438\u0446\u0430 \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D\u0430");
    if (visited.has(id)) throw Error("\u0422\u0430\u0431\u043B\u0438\u0446\u0430 \u0441\u0441\u044B\u043B\u0430\u0435\u0442\u0441\u044F \u043D\u0430 \u0441\u0435\u0431\u044F");
    visited.add(id);
    const dice = Array.from({ length: 3 }, () => Math.floor(random() * 6) + 1);
    const total = dice.reduce((a, b) => a + b);
    const row = outcome(table, terrain, total);
    result.push({ table: table.name, dice, total, row });
    id = row?.next ?? "";
  }
  return result;
}
function capture(map, actors, minute, aspect) {
  if (!actors.length || !(aspect > 0)) throw Error("\u0421\u043D\u0430\u0447\u0430\u043B\u0430 \u0432\u044B\u0434\u0435\u043B\u0438\u0442\u0435 \u0436\u0435\u0442\u043E\u043D\u044B \u043D\u0430 \u043A\u0430\u0440\u0442\u0435");
  const pts = actors.map((a) => position(a, minute));
  const centre = (axis) => pts.reduce((a, v) => a + v[axis], 0) / pts.length;
  const cx = centre("x"), cy = centre("y"), w = map.widthKm * 1e3;
  return actors.map(({ name, kind, portrait, file, sheetId, size, secret, instance }, i) => ({
    name,
    kind,
    portrait,
    file,
    sheetId,
    size,
    secret,
    delay: 0,
    offset: { x: (pts[i].x - cx) * w, y: (pts[i].y - cy) * w / aspect },
    instance: !sheetId && instance ? structuredClone(instance) : void 0
  }));
}
function formation(members, target, map, aspect) {
  if (!members.length || !members.some((m) => m.delay === 0))
    throw Error("\u041D\u0443\u0436\u0435\u043D \u0445\u043E\u0442\u044F \u0431\u044B \u043E\u0434\u0438\u043D \u0443\u0447\u0430\u0441\u0442\u043D\u0438\u043A \u043F\u0435\u0440\u0432\u043E\u0439 \u0433\u0440\u0443\u043F\u043F\u044B");
  if (!(aspect > 0)) throw Error("\u0414\u043E\u0436\u0434\u0438\u0442\u0435\u0441\u044C \u0437\u0430\u0433\u0440\u0443\u0437\u043A\u0438 \u0438\u0437\u043E\u0431\u0440\u0430\u0436\u0435\u043D\u0438\u044F");
  const w = map.widthKm * 1e3;
  const shift = (axis, size) => {
    const values = members.map((m) => m.offset[axis] / size);
    const low = Math.min(...values), high = Math.max(...values);
    if (high - low > 1 + 1e-10) throw Error("\u0420\u0430\u0441\u0441\u0442\u0430\u043D\u043E\u0432\u043A\u0430 \u043D\u0435 \u043F\u043E\u043C\u0435\u0449\u0430\u0435\u0442\u0441\u044F \u043D\u0430 \u044D\u0442\u043E\u0439 \u043A\u0430\u0440\u0442\u0435");
    return clamp(target[axis], -low, 1 - high);
  };
  const x = shift("x", w), y = shift("y", w / aspect);
  return members.map((m) => ({
    x: clamp(x + m.offset.x / w, 0, 1),
    y: clamp(y + m.offset.y * aspect / w, 0, 1)
  }));
}
async function buildWaves(pack, map, target, aspect, load, random = Math.random) {
  const points = formation(pack.members, target, map, aspect);
  const batches = /* @__PURE__ */ new Map();
  const names = new Set([...map.actors, ...(map.waves ?? []).flatMap((w) => w.actors)].map((a) => a.name));
  for (const [i, m] of pack.members.entries()) {
    const sheet = await load(m);
    if (m.sheetId && !sheet) throw Error("\u041D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D \u043B\u0438\u0441\u0442 \xB7 " + m.name);
    const state = sheet ? instantiate(sheet, random) : structuredClone(m.instance);
    if (state && !sheet) {
      state.hp = state.stats.HP;
      state.fp = state.stats.FP;
      state.status = "";
      state.notes = "";
    }
    let name = m.name;
    for (let n = 2; names.has(name); n++) name = m.name + " (" + n + ")";
    names.add(name);
    const actor = {
      id: crypto.randomUUID(),
      origin: points[i],
      name,
      kind: m.kind,
      file: m.file,
      portrait: m.portrait,
      size: m.size,
      secret: m.secret,
      sheetId: m.sheetId,
      instance: state,
      legs: []
    };
    if (!batches.has(m.delay)) batches.set(m.delay, []);
    batches.get(m.delay).push(actor);
  }
  return [...batches].map(([delay, actors]) => ({ name: pack.name, delay, actors })).sort((a, b) => a.delay - b.delay);
}
function arrive(map, wave) {
  if (!map.waves?.includes(wave)) return;
  map.actors.push(...wave.actors);
  map.waves = map.waves.filter((w) => w !== wave);
}

// src/combat.ts
var maneuvers = [
  "\u0411\u0435\u0437 \u043C\u0430\u043D\u0451\u0432\u0440\u0430",
  "\u0411\u0435\u0437\u0434\u0435\u0439\u0441\u0442\u0432\u0438\u0435",
  "\u0414\u0432\u0438\u0436\u0435\u043D\u0438\u0435",
  "\u0421\u043C\u0435\u043D\u0430 \u043F\u043E\u0437\u044B",
  "\u041F\u0440\u0438\u0446\u0435\u043B\u0438\u0432\u0430\u043D\u0438\u0435",
  "\u041E\u0446\u0435\u043D\u043A\u0430",
  "\u0410\u0442\u0430\u043A\u0430",
  "\u0424\u0438\u043D\u0442",
  "\u0422\u043E\u0442\u0430\u043B\u044C\u043D\u0430\u044F \u0430\u0442\u0430\u043A\u0430",
  "\u0414\u0432\u0438\u0436\u0435\u043D\u0438\u0435 \u0438 \u0430\u0442\u0430\u043A\u0430",
  "\u0422\u043E\u0442\u0430\u043B\u044C\u043D\u0430\u044F \u0437\u0430\u0449\u0438\u0442\u0430",
  "\u041A\u043E\u043D\u0446\u0435\u043D\u0442\u0440\u0430\u0446\u0438\u044F",
  "\u041F\u043E\u0434\u0433\u043E\u0442\u043E\u0432\u043A\u0430",
  "\u041E\u0436\u0438\u0434\u0430\u043D\u0438\u0435"
];
var postures = ["\u0421\u0442\u043E\u044F", "\u041D\u0430 \u043A\u043E\u043B\u0435\u043D\u044F\u0445", "\u0421\u0438\u0434\u044F", "\u041D\u0430 \u0447\u0435\u0442\u0432\u0435\u0440\u0435\u043D\u044C\u043A\u0430\u0445", "\u041B\u0451\u0436\u0430", "\u041D\u0430 \u0441\u043F\u0438\u043D\u0435"];
function stance(a) {
  return a.stance ?? { maneuver: maneuvers[0], posture: postures[0], effects: [] };
}
function labels2(a) {
  const s = stance(a);
  return [
    s.maneuver === maneuvers[0] ? "" : s.maneuver,
    s.posture === postures[0] ? "" : s.posture,
    a.instance?.status,
    ...s.effects.map((e) => e.name + (e.remaining ? " \xB7 " + e.remaining : ""))
  ].filter(Boolean).join(" / ");
}
function record2(map, entry) {
  const b = map.battle ??= {};
  b.log = [entry, ...b.log ?? []].slice(0, 40);
}
function order(map) {
  return [...map.actors].sort(
    (a, b) => (b.instance?.initiative ?? 0) - (a.instance?.initiative ?? 0) || (b.instance?.stats.DX ?? 0) - (a.instance?.stats.DX ?? 0)
  );
}
function turnOf(data, map) {
  return (data.turns ??= {})[map.id] ??= { actor: "", round: 1 };
}
function advance(data, map) {
  const turn = turnOf(data, map), actors = order(map);
  if (!actors.length) return;
  const i = actors.findIndex((a) => a.id === turn.actor);
  const wrap = i === actors.length - 1;
  if (wrap) {
    turn.round++;
    for (const wave of map.waves ?? []) {
      if (--wave.delay > 0) continue;
      arrive(map, wave);
      record2(map, wave.name + " \xB7 \u043F\u043E\u0434\u043A\u0440\u0435\u043F\u043B\u0435\u043D\u0438\u0435 \xB7 " + wave.actors.length);
    }
  }
  const next = wrap ? order(map)[0] : actors[i + 1];
  turn.actor = next.id;
  if (next.stance && i >= 0) {
    next.stance.maneuver = maneuvers[0];
    next.stance.effects = next.stance.effects.filter((e) => {
      if (e.remaining === void 0 || --e.remaining > 0) return true;
      record2(map, next.name + " \xB7 \u0441\u043D\u044F\u0442\u043E \xAB" + e.name + "\xBB");
      return false;
    });
  }
  return next;
}
function resetTurns(data, map) {
  Object.assign(turnOf(data, map), { actor: "", round: 1 });
  for (const a of map.actors) if (a.stance) a.stance.maneuver = maneuvers[0];
}
function adjustments(map) {
  return map.battle?.adjustments ?? ["\u041E\u0441\u0432\u0435\u0449\u0435\u043D\u0438\u0435", "\u0414\u0438\u0441\u0442\u0430\u043D\u0446\u0438\u044F", "\u0423\u043A\u0440\u044B\u0442\u0438\u0435", "\u0420\u0430\u043D\u0435\u043D\u0438\u044F"].map((name) => ({ name, value: 0, on: false }));
}
function sum(items) {
  return items.reduce((total, x) => total + (x.on ? x.value : 0), 0);
}
function checks(actor) {
  const values = /* @__PURE__ */ new Map();
  const s = actor.instance;
  if (s) {
    for (const k of ["PER", "WILL", "ST", "DX", "IQ", "HT", "\u0423\u043A\u043B\u043E\u043D\u0435\u043D\u0438\u0435"])
      if (Number.isFinite(s.stats[k])) values.set(k, s.stats[k]);
    for (const row of s.rolls) if (!row.name.startsWith(inactive)) values.set(row.name, +row.value);
  }
  return values;
}
function testRoll(base, mod, random = Math.random) {
  const dice = Array.from({ length: 3 }, () => Math.floor(random() * 6) + 1);
  const total = dice.reduce((a, b) => a + b), target = base + mod;
  return { dice, total, target, margin: target - total, outcome: check(total, target) };
}
var areas = [
  "\u0422\u043E\u0440\u0441",
  "\u0416\u0438\u0437\u043D\u0435\u043D\u043D\u043E \u0432\u0430\u0436\u043D\u044B\u0435 \u043E\u0440\u0433\u0430\u043D\u044B",
  "\u0427\u0435\u0440\u0435\u043F",
  "\u0428\u0435\u044F",
  "\u0420\u0443\u043A\u0430",
  "\u041D\u043E\u0433\u0430",
  "\u041A\u0438\u0441\u0442\u044C",
  "\u0421\u0442\u043E\u043F\u0430"
];
var damageTypes = {
  cr: "\u0414\u0440\u043E\u0431\u044F\u0449\u0438\u0439",
  cut: "\u0420\u0435\u0436\u0443\u0449\u0438\u0439",
  imp: "\u041A\u043E\u043B\u044E\u0449\u0438\u0439",
  "pi-": "\u041C\u0430\u043B\u044B\u0439 \u043F\u0440\u043E\u0431\u0438\u0432\u043D\u043E\u0439",
  pi: "\u041F\u0440\u043E\u0431\u0438\u0432\u043D\u043E\u0439",
  "pi+": "\u041A\u0440\u0443\u043F\u043D\u044B\u0439 \u043F\u0440\u043E\u0431\u0438\u0432\u043D\u043E\u0439",
  "pi++": "\u041E\u0433\u0440\u043E\u043C\u043D\u044B\u0439 \u043F\u0440\u043E\u0431\u0438\u0432\u043D\u043E\u0439",
  burn: "\u041E\u0436\u043E\u0433",
  cor: "\u041A\u043E\u0440\u0440\u043E\u0437\u0438\u044F",
  tox: "\u0422\u043E\u043A\u0441\u0438\u0447\u0435\u0441\u043A\u0438\u0439"
};
function injury(raw, dr, kind, area, hp) {
  let factor = { cr: 1, cut: 1.5, imp: 2, "pi-": 0.5, pi: 1, "pi+": 1.5, "pi++": 2, burn: 1, cor: 1, tox: 1 }[kind];
  let cap = Infinity;
  if (area === "\u0427\u0435\u0440\u0435\u043F" && kind !== "tox") {
    factor = 4;
    dr += 2;
  }
  if (area === "\u0416\u0438\u0437\u043D\u0435\u043D\u043D\u043E \u0432\u0430\u0436\u043D\u044B\u0435 \u043E\u0440\u0433\u0430\u043D\u044B" && (kind === "imp" || kind.startsWith("pi"))) factor = 3;
  if (area === "\u0428\u0435\u044F") {
    if (kind === "cut") factor = 2;
    if (kind === "cr" || kind === "cor") factor = 1.5;
  }
  if (["\u0420\u0443\u043A\u0430", "\u041D\u043E\u0433\u0430", "\u041A\u0438\u0441\u0442\u044C", "\u0421\u0442\u043E\u043F\u0430"].includes(area)) {
    if (["imp", "pi+", "pi++"].includes(kind)) factor = 1;
    cap = Math.floor(hp / (area === "\u041A\u0438\u0441\u0442\u044C" || area === "\u0421\u0442\u043E\u043F\u0430" ? 3 : 2)) + 1;
  }
  const through = Math.max(0, raw - dr);
  const loss = through ? Math.min(cap, Math.max(1, Math.floor(through * factor))) : 0;
  return { dr, through, factor, cap, loss };
}
function applyStrike(map, target, loss, description) {
  if (!target.instance || !map.actors.includes(target) || !Number.isInteger(loss) || loss < 0)
    throw Error("\u041F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u0446\u0435\u043B\u044C \u0438 \u0443\u0440\u043E\u043D");
  const before = target.instance.hp;
  target.instance.hp -= loss;
  if (loss) (map.battle ??= {}).last = { actor: target.id, before, after: target.instance.hp, description };
  record2(map, description);
}
function undoStrike(map) {
  const hit = map.battle?.last;
  if (!hit) return;
  const state = map.actors.find((a) => a.id === hit.actor)?.instance;
  if (!state || state.hp !== hit.after)
    throw Error("HP \u0446\u0435\u043B\u0438 \u0443\u0436\u0435 \u0438\u0437\u043C\u0435\u043D\u0438\u043B\u0438\u0441\u044C \u0438\u043B\u0438 \u0436\u0435\u0442\u043E\u043D \u0443\u0434\u0430\u043B\u0451\u043D. \u041E\u0442\u043C\u0435\u043D\u0430 \u043D\u0435\u0434\u043E\u0441\u0442\u0443\u043F\u043D\u0430.");
  state.hp = hit.before;
  delete map.battle.last;
  record2(map, "\u041E\u0442\u043C\u0435\u043D\u0435\u043D\u043E \xB7 " + hit.description);
}
function relocate(actor, at, destination) {
  const start = position(actor, at);
  const previous = actor.legs.find((leg) => leg.start === at && leg.end === at);
  stopAt(actor, at);
  actor.legs.push({ start: at, end: at, from: previous?.from ?? start, to: destination });
}

// src/encounter-ui.ts
var format2 = (rows) => rows.map((t) => [t.id, t.name]);
function guard(fn) {
  try {
    fn();
  } catch (e) {
    new import_obsidian4.Notice(e instanceof Error ? e.message : String(e));
  }
}
function field(parent, label2, value, set, type = "text") {
  const el = parent.createEl("label");
  el.createSpan({ text: label2 });
  const input = el.createEl("input", { value, attr: { "aria-label": label2 } });
  input.type = type;
  input.oninput = () => set(input.value);
  return input;
}
function picker(parent, label2, choices2, value, set) {
  const el = parent.createEl("label");
  el.createSpan({ text: label2 });
  const control = select(el, [["", "\u041D\u0435\u0442"], ...choices2], value);
  control.setAttribute("aria-label", label2);
  control.onchange = () => set(control.value);
  return control;
}
function editTable(p, done, source) {
  const table = source ? structuredClone(source) : { id: crypto.randomUUID(), name: "", rows: [newRow()] };
  const d = new Dialog(p.app, source ? "\u0418\u0437\u043C\u0435\u043D\u0438\u0442\u044C \u0442\u0430\u0431\u043B\u0438\u0446\u0443" : "\u041D\u043E\u0432\u0430\u044F \u0442\u0430\u0431\u043B\u0438\u0446\u0430 \u0432\u0441\u0442\u0440\u0435\u0447");
  d.modalEl.addClass("ga-table-modal");
  const name = d.input("\u041D\u0430\u0437\u0432\u0430\u043D\u0438\u0435", table.name, "\u041D\u0430\u043F\u0440\u0438\u043C\u0435\u0440, \u041D\u043E\u0447\u043D\u043E\u0439 \u0442\u0440\u0430\u043A\u0442");
  d.help(
    "\u0421\u0443\u043C\u043C\u0430 3d6 \u2014 \u043E\u0442 3 \u0434\u043E 18. \u041F\u0443\u0441\u0442\u0430\u044F \u043C\u0435\u0441\u0442\u043D\u043E\u0441\u0442\u044C \u043F\u043E\u0434\u0445\u043E\u0434\u0438\u0442 \u0434\u043B\u044F \u0432\u0441\u0435\u0445. \u0422\u043E\u0447\u043D\u043E\u0435 \u0441\u043E\u0432\u043F\u0430\u0434\u0435\u043D\u0438\u0435 \u0432\u0430\u0436\u043D\u0435\u0435 \u043E\u0431\u0449\u0435\u0439 \u0441\u0442\u0440\u043E\u043A\u0438. \u041F\u0440\u043E\u043F\u0443\u0449\u0435\u043D\u043D\u0430\u044F \u0441\u0443\u043C\u043C\u0430 \u043E\u0437\u043D\u0430\u0447\u0430\u0435\u0442, \u0447\u0442\u043E \u0432\u0441\u0442\u0440\u0435\u0447\u0438 \u043D\u0435\u0442."
  );
  const list = d.form.createDiv({ cls: "ga-table-rows" });
  const files = p.app.vault.getMarkdownFiles().map((f) => [f.path, f.path.slice(0, -3)]).sort((a, b) => a[1].localeCompare(b[1], "ru"));
  const tables = format2((p.data.tables ?? []).filter((v) => v.id !== table.id));
  const packs = format2(p.data.packs ?? []);
  function draw() {
    list.empty();
    table.rows.forEach((r, i) => {
      const card = list.createDiv({ cls: "ga-table-entry" });
      const line = card.createDiv({ cls: "ga-result-fields" });
      for (const [key, text] of [
        ["min", "\u041E\u0442"],
        ["max", "\u0414\u043E"]
      ]) {
        const num = field(line, text, String(r[key]), (v) => r[key] = +v, "number");
        num.min = "3";
        num.max = "18";
        num.required = true;
      }
      field(line, "\u041C\u0435\u0441\u0442\u043D\u043E\u0441\u0442\u044C", r.terrain, (v) => r.terrain = v).placeholder = "\u041B\u044E\u0431\u0430\u044F";
      field(line, "\u0420\u0435\u0437\u0443\u043B\u044C\u0442\u0430\u0442", r.text, (v) => r.text = v).placeholder = "\u0427\u0442\u043E \u043F\u0440\u043E\u0438\u0441\u0445\u043E\u0434\u0438\u0442";
      button(
        line,
        "\u0423\u0434\u0430\u043B\u0438\u0442\u044C \u0441\u0442\u0440\u043E\u043A\u0443",
        "trash-2",
        () => {
          table.rows.splice(i, 1);
          draw();
        },
        true
      );
      const extra = card.createEl("details");
      const label2 = extra.createEl("summary");
      function caption() {
        label2.setText(
          [
            r.file?.split("/").pop()?.replace(/\.md$/, ""),
            tables.find((t) => t[0] === r.next)?.[1],
            packs.find((t) => t[0] === r.pack)?.[1],
            r.loot
          ].filter(Boolean).join(" \xB7 ") || "\u0417\u0430\u043C\u0435\u0442\u043A\u0430, \u0434\u043E\u0431\u044B\u0447\u0430, \u0432\u043B\u043E\u0436\u0435\u043D\u043D\u0430\u044F \u0442\u0430\u0431\u043B\u0438\u0446\u0430 \u0438\u043B\u0438 \u0441\u0442\u043E\u043B\u043A\u043D\u043E\u0432\u0435\u043D\u0438\u0435"
        );
      }
      caption();
      const links = extra.createDiv({ cls: "ga-links-grid" });
      picker(links, "\u0421\u0446\u0435\u043D\u0430, \u043B\u0438\u0441\u0442 \u0438\u043B\u0438 \u0437\u0430\u043C\u0435\u0442\u043A\u0430", files, r.file, (v) => r.file = v);
      field(links, "\u0414\u043E\u0431\u044B\u0447\u0430", r.loot, (v) => r.loot = v);
      picker(links, "\u0412\u043B\u043E\u0436\u0435\u043D\u043D\u0430\u044F \u0442\u0430\u0431\u043B\u0438\u0446\u0430", tables, r.next, (v) => r.next = v);
      picker(links, "\u0421\u0442\u043E\u043B\u043A\u043D\u043E\u0432\u0435\u043D\u0438\u0435", packs, r.pack, (v) => r.pack = v);
      extra.onchange = caption;
    });
  }
  draw();
  button(d.form, "\u0414\u043E\u0431\u0430\u0432\u0438\u0442\u044C \u0441\u0442\u0440\u043E\u043A\u0443", "plus", () => {
    const from = Math.min(18, (table.rows.at(-1)?.max ?? 2) + 1);
    table.rows.push(newRow(from, 18));
    draw();
    list.lastElementChild?.querySelector("input")?.focus();
  });
  if (source)
    button(d.form, "\u0423\u0434\u0430\u043B\u0438\u0442\u044C \u0442\u0430\u0431\u043B\u0438\u0446\u0443", "trash-2", () => {
      if (p.data.tables?.some((t) => t.rows.some((r) => r.next === table.id)))
        return void new import_obsidian4.Notice("\u0421\u043D\u0430\u0447\u0430\u043B\u0430 \u0443\u0431\u0435\u0440\u0438\u0442\u0435 \u0441\u0441\u044B\u043B\u043A\u0438 \u043D\u0430 \u0442\u0430\u0431\u043B\u0438\u0446\u0443 \u0438\u0437 \u0434\u0440\u0443\u0433\u0438\u0445 \u0442\u0430\u0431\u043B\u0438\u0446.");
      confirmAction(p.app, "\u0423\u0434\u0430\u043B\u0438\u0442\u044C \u0442\u0430\u0431\u043B\u0438\u0446\u0443 \xAB" + source.name + "\xBB?", () => {
        p.data.tables = p.data.tables?.filter((t) => t.id !== table.id);
        p.save();
        done("");
        d.close();
      });
    });
  d.submit("\u0421\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C \u0442\u0430\u0431\u043B\u0438\u0446\u0443", () => {
    table.name = name.value.trim();
    for (const r of table.rows) {
      r.terrain = r.terrain.trim();
      r.text = r.text.trim();
      r.loot = r.loot.trim();
    }
    const all = p.data.tables ??= [];
    if (all.some((v) => v.name === table.name && v.id !== table.id))
      throw Error("\u0422\u0430\u0431\u043B\u0438\u0446\u0430 \u0441 \u0442\u0430\u043A\u0438\u043C \u043D\u0430\u0437\u0432\u0430\u043D\u0438\u0435\u043C \u0443\u0436\u0435 \u0435\u0441\u0442\u044C");
    validateTable(table, all);
    if (source) Object.assign(source, table);
    else all.push(table);
    p.save();
    done(table.id);
  });
}
function savePack(p, map, group, aspect) {
  guard(
    () => packEditor(p, { id: crypto.randomUUID(), name: "", members: capture(map, group, p.data.minute, aspect) })
  );
}
function packEditor(p, pack, done) {
  const d = new Dialog(p.app, done ? "\u0418\u0437\u043C\u0435\u043D\u0438\u0442\u044C \u0441\u0442\u043E\u043B\u043A\u043D\u043E\u0432\u0435\u043D\u0438\u0435" : "\u0421\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C \u0440\u0430\u0441\u0441\u0442\u0430\u043D\u043E\u0432\u043A\u0443");
  const name = d.input("\u041D\u0430\u0437\u0432\u0430\u043D\u0438\u0435", pack.name, "\u041D\u0430\u043F\u0440\u0438\u043C\u0435\u0440, \u0417\u0430\u0441\u0430\u0434\u0430 \u0443 \u043F\u0435\u0440\u0435\u043F\u0440\u0430\u0432\u044B");
  d.help(
    "0 \u2014 \u0441\u0440\u0430\u0437\u0443. \u0414\u043B\u044F \u043F\u043E\u0434\u043A\u0440\u0435\u043F\u043B\u0435\u043D\u0438\u044F \u0443\u043A\u0430\u0436\u0438\u0442\u0435, \u0447\u0435\u0440\u0435\u0437 \u0441\u043A\u043E\u043B\u044C\u043A\u043E \u0440\u0430\u0443\u043D\u0434\u043E\u0432 \u043E\u043D\u043E \u043F\u043E\u044F\u0432\u0438\u0442\u0441\u044F. \u0420\u0430\u0441\u0441\u0442\u043E\u044F\u043D\u0438\u044F \u043C\u0435\u0436\u0434\u0443 \u0436\u0435\u0442\u043E\u043D\u0430\u043C\u0438 \u0441\u043E\u0445\u0440\u0430\u043D\u044F\u0442\u0441\u044F \u0432 \u043C\u0435\u0442\u0440\u0430\u0445."
  );
  const list = d.form.createDiv({ cls: "ga-pack-members" });
  for (const m of pack.members) {
    const row = list.createDiv();
    const info = row.createDiv();
    info.createEl("strong", { text: m.name });
    info.createEl("small", { text: m.file || "\u0411\u0435\u0437 \u043B\u0438\u0441\u0442\u0430 \xB7 \u043F\u043E\u0441\u0442\u043E\u044F\u043D\u043D\u044B\u0435 \u043F\u0430\u0440\u0430\u043C\u0435\u0442\u0440\u044B" });
    const delay = field(row, "\u0417\u0430\u0434\u0435\u0440\u0436\u043A\u0430, \u0440\u0430\u0443\u043D\u0434\u043E\u0432", String(m.delay), (v) => m.delay = +v, "number");
    delay.min = "0";
    delay.max = "999";
    delay.required = true;
  }
  d.submit("\u0421\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C", () => {
    const all = p.data.packs ??= [];
    pack.name = name.value.trim();
    if (!pack.name || all.some((t) => t.name === pack.name && t.id !== pack.id))
      throw Error("\u0423\u043A\u0430\u0436\u0438\u0442\u0435 \u0443\u043D\u0438\u043A\u0430\u043B\u044C\u043D\u043E\u0435 \u043D\u0430\u0437\u0432\u0430\u043D\u0438\u0435");
    if (!pack.members.some((m) => m.delay === 0)) throw Error("\u0425\u043E\u0442\u044F \u0431\u044B \u043E\u0434\u0438\u043D \u0436\u0435\u0442\u043E\u043D \u0434\u043E\u043B\u0436\u0435\u043D \u043F\u043E\u044F\u0432\u0438\u0442\u044C\u0441\u044F \u0441\u0440\u0430\u0437\u0443");
    const old = all.find((t) => t.id === pack.id);
    if (old) Object.assign(old, pack);
    else all.push(pack);
    p.save();
    done?.();
    new import_obsidian4.Notice("\u0421\u0442\u043E\u043B\u043A\u043D\u043E\u0432\u0435\u043D\u0438\u0435 \u0441\u043E\u0445\u0440\u0430\u043D\u0435\u043D\u043E \xB7 " + pack.name);
  });
}
function deploy(p, map, pack, target, aspect, selectGroup) {
  const d = new Dialog(p.app, "\u0420\u0430\u0437\u043C\u0435\u0441\u0442\u0438\u0442\u044C \xB7 " + pack.name);
  const members = structuredClone(pack.members);
  const groups2 = /* @__PURE__ */ new Map();
  for (const m of members) {
    if (!groups2.has(m.delay)) groups2.set(m.delay, []);
    groups2.get(m.delay).push(m.name);
  }
  for (const [n, names] of [...groups2].sort(([a], [b]) => a - b)) {
    d.form.createEl("strong", { text: n ? "\u0420\u0430\u0443\u043D\u0434 " + (turnOf(p.data, map).round + n) : "\u0421\u0440\u0430\u0437\u0443" });
    d.help(names.join(", "));
  }
  d.help("\u041B\u0438\u0441\u0442\u044B \u0431\u0443\u0434\u0443\u0442 \u043F\u0440\u043E\u0447\u0438\u0442\u0430\u043D\u044B \u0437\u0430\u043D\u043E\u0432\u043E. \u0414\u043B\u044F \u043A\u0430\u0436\u0434\u043E\u0433\u043E \u0436\u0435\u0442\u043E\u043D\u0430 \u0434\u0438\u0430\u043F\u0430\u0437\u043E\u043D\u044B \u0440\u0430\u0437\u044B\u0433\u0440\u044B\u0432\u0430\u044E\u0442\u0441\u044F \u043D\u0435\u0437\u0430\u0432\u0438\u0441\u0438\u043C\u043E.");
  d.submit("\u0420\u0430\u0437\u043C\u0435\u0441\u0442\u0438\u0442\u044C \u043D\u0430 \u043A\u0430\u0440\u0442\u0435", async () => {
    const cache = /* @__PURE__ */ new Map();
    async function load(member) {
      if (!member.file && !member.sheetId) return;
      const vault = p.app.vault;
      const file = member.sheetId ? vault.getMarkdownFiles().find((f) => p.sheetId(f) === member.sheetId) : vault.getFileByPath(member.file);
      if (!file) {
        if (member.file && !member.sheetId) throw Error("\u0424\u0430\u0439\u043B \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D \xB7 " + member.file);
        return;
      }
      member.file = file.path;
      if (!cache.has(file.path)) {
        const text = await vault.read(file);
        if (!p.sheetId(file) && !/^gurps-id:/m.test(text) && !/^```gurps\s*$/m.test(text)) return;
        cache.set(file.path, readSheet(text, file.basename).sheet);
      }
      return cache.get(file.path);
    }
    const [first, ...rest] = await buildWaves({ ...pack, members }, map, target, aspect, load);
    if (!p.data.maps.includes(map) || p.data.current !== map.id)
      throw Error("\u041A\u0430\u0440\u0442\u0430 \u0438\u0437\u043C\u0435\u043D\u0438\u043B\u0430\u0441\u044C. \u0412\u044B\u0431\u0435\u0440\u0438\u0442\u0435 \u0442\u043E\u0447\u043A\u0443 \u0437\u0430\u043D\u043E\u0432\u043E.");
    map.actors.push(...first.actors);
    (map.waves ??= []).push(...rest);
    record2(map, "\u0420\u0430\u0441\u0441\u0442\u0430\u043D\u043E\u0432\u043A\u0430 \xB7 " + pack.name + " \xB7 " + first.actors.length);
    selectGroup(first.actors);
    p.refresh();
  });
}
function reserves(p, map) {
  const d = new Dialog(p.app, "\u041F\u043E\u0434\u043A\u0440\u0435\u043F\u043B\u0435\u043D\u0438\u0435 \xB7 " + map.name);
  const round = turnOf(p.data, map).round;
  for (const wave of map.waves ?? []) {
    d.form.createEl("strong", { text: "\u0420\u0430\u0443\u043D\u0434 " + (round + wave.delay) + " \xB7 " + wave.name });
    d.help(wave.actors.map((a) => a.name).join(", "));
    const bar = d.form.createDiv({ cls: "ga-tabs" });
    button(bar, "\u0412\u0432\u0435\u0441\u0442\u0438 \u0441\u0435\u0439\u0447\u0430\u0441", "users", () => {
      arrive(map, wave);
      record2(map, wave.name + " \xB7 \u043F\u043E\u0434\u043A\u0440\u0435\u043F\u043B\u0435\u043D\u0438\u0435 \u0432\u0432\u0435\u0434\u0435\u043D\u043E");
      d.close();
      p.refresh();
    });
    button(
      bar,
      "\u041E\u0442\u043C\u0435\u043D\u0438\u0442\u044C \u0432\u043E\u043B\u043D\u0443",
      "trash-2",
      () => confirmAction(p.app, "\u0423\u0431\u0440\u0430\u0442\u044C \u043E\u0436\u0438\u0434\u0430\u044E\u0449\u0443\u044E \u0433\u0440\u0443\u043F\u043F\u0443?", () => {
        map.waves = map.waves?.filter((v) => v !== wave);
        p.refresh();
        d.close();
      })
    );
  }
  button(d.form, "\u0417\u0430\u043A\u0440\u044B\u0442\u044C", "x", () => d.close());
  d.open();
}
function journal(p, steps, terrain) {
  const first = steps[0];
  const links = steps.map((s) => s.row?.file).filter(Boolean);
  const detail = steps.map(
    ({ table, total, row }) => [
      table + " \xB7 " + total,
      row?.text || (!row ? "\u0411\u0435\u0437 \u0432\u0441\u0442\u0440\u0435\u0447\u0438" : ""),
      row?.loot ? "\u0414\u043E\u0431\u044B\u0447\u0430 \u2014 " + row.loot : "",
      row?.file ? "[[" + row.file.slice(0, -3) + "]]" : "",
      p.data.packs?.find((t) => t.id === row?.pack)?.name
    ].filter(Boolean).join(" \xB7 ")
  ).join("\n");
  (p.data.cards ??= []).unshift({
    id: crypto.randomUUID(),
    at: p.data.minute,
    map: p.data.current,
    file: links.at(-1) ?? "",
    title: [first.table, terrain].filter(Boolean).join(" \xB7 "),
    text: detail
  });
  p.save();
  new import_obsidian4.Notice("\u0412\u0441\u0442\u0440\u0435\u0447\u0430 \u0434\u043E\u0431\u0430\u0432\u043B\u0435\u043D\u0430 \u0432 \u0436\u0443\u0440\u043D\u0430\u043B");
}
function encounters(p, tools = {}, start = "tables") {
  const d = new Dialog(p.app, "\u0412\u0441\u0442\u0440\u0435\u0447\u0438");
  d.modalEl.addClass("ga-encounters");
  const nav = d.form.createDiv({ cls: "ga-tabs" });
  const inner = d.form.createDiv({ cls: "ga-encounter-body" });
  const map = p.data.maps.find((m) => m.id === p.data.current);
  let selected = p.data.tables?.[0]?.id ?? "";
  let terrain = map?.terrain ?? "";
  const tablesTab = button(nav, "\u0422\u0430\u0431\u043B\u0438\u0446\u044B 3d6", "dices", () => tables());
  const packsTab = button(nav, "\u0421\u0442\u043E\u043B\u043A\u043D\u043E\u0432\u0435\u043D\u0438\u044F", "swords", packs);
  button(nav, "\u0417\u0430\u043A\u0440\u044B\u0442\u044C", "x", () => d.close(), true);
  function reset(tab) {
    for (const t of [tablesTab, packsTab]) t.toggleClass("mod-cta", t === tab);
    inner.empty();
  }
  function drop(pack) {
    d.close();
    if (tools.drop) return tools.drop(pack);
    void p.show().then((atlas) => atlas?.choosePlacement(pack));
  }
  function packs() {
    reset(packsTab);
    if (tools.save)
      button(inner, "\u0421\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C \u0432\u044B\u0434\u0435\u043B\u0435\u043D\u0438\u0435", "save", () => {
        d.close();
        tools.save?.();
      });
    if (map?.waves?.length)
      button(inner, "\u041E\u0436\u0438\u0434\u0430\u044E\u0442 \u043F\u043E\u0434\u043A\u0440\u0435\u043F\u043B\u0435\u043D\u0438\u044F \xB7 " + map.waves.length, "users", () => {
        d.close();
        reserves(p, map);
      });
    if (!p.data.packs?.length)
      inner.createDiv({
        cls: "ga-hint",
        text: "\u0412\u044B\u0434\u0435\u043B\u0438\u0442\u0435 \u0436\u0435\u0442\u043E\u043D\u044B \u0432 \u0430\u0442\u043B\u0430\u0441\u0435 \u0438 \u043D\u0430\u0436\u043C\u0438\u0442\u0435 \u043F\u0440\u0430\u0432\u043E\u0439 \u043A\u043D\u043E\u043F\u043A\u043E\u0439 \u043D\u0430 \u0441\u0432\u043E\u0431\u043E\u0434\u043D\u043E\u043C \u043C\u0435\u0441\u0442\u0435 \u043A\u0430\u0440\u0442\u044B \u2192 \xAB\u0421\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C \u0441\u0442\u043E\u043B\u043A\u043D\u043E\u0432\u0435\u043D\u0438\u0435\xBB."
      });
    for (const pack of p.data.packs ?? []) {
      const card = inner.createDiv({ cls: "ga-table-entry" });
      card.createEl("strong", { text: pack.name });
      card.createDiv({
        cls: "ga-hint",
        text: pack.members.map((m) => m.name + (m.delay ? " (+" + m.delay + ")" : "")).join(", ")
      });
      const bar = card.createDiv({ cls: "ga-tabs" });
      button(bar, "\u0420\u0430\u0437\u043C\u0435\u0441\u0442\u0438\u0442\u044C", "map-pin", () => drop(pack));
      button(bar, "\u0418\u0437\u043C\u0435\u043D\u0438\u0442\u044C", "pencil", () => packEditor(p, structuredClone(pack), packs), true);
      button(
        bar,
        "\u0423\u0434\u0430\u043B\u0438\u0442\u044C",
        "trash-2",
        () => {
          if (p.data.tables?.some((t) => t.rows.some((r) => r.pack === pack.id)))
            return void new import_obsidian4.Notice("\u0421\u043D\u0430\u0447\u0430\u043B\u0430 \u0443\u0431\u0435\u0440\u0438\u0442\u0435 \u0441\u0442\u043E\u043B\u043A\u043D\u043E\u0432\u0435\u043D\u0438\u0435 \u0438\u0437 \u0442\u0430\u0431\u043B\u0438\u0446 \u0432\u0441\u0442\u0440\u0435\u0447.");
          confirmAction(p.app, "\u0423\u0434\u0430\u043B\u0438\u0442\u044C \u0448\u0430\u0431\u043B\u043E\u043D \xAB" + pack.name + "\xBB? \u0416\u0435\u0442\u043E\u043D\u044B \u043D\u0430 \u043A\u0430\u0440\u0442\u0435 \u043E\u0441\u0442\u0430\u043D\u0443\u0442\u0441\u044F.", () => {
            p.data.packs = p.data.packs?.filter((a) => a !== pack);
            p.save();
            packs();
          });
        },
        true
      );
    }
  }
  function tables() {
    reset(tablesTab);
    const all = p.data.tables ?? [];
    const table = all.find((t) => t.id === selected) ?? all[0];
    const bar = inner.createDiv({ cls: "ga-tabs" });
    function change(id) {
      selected = id;
      tables();
    }
    if (table) {
      selected = table.id;
      const choice = select(bar, format2(all), selected);
      choice.onchange = () => change(choice.value);
      button(bar, "\u0418\u0437\u043C\u0435\u043D\u0438\u0442\u044C \u0442\u0430\u0431\u043B\u0438\u0446\u0443", "pencil", () => editTable(p, change, table), true);
    }
    button(bar, "\u041D\u043E\u0432\u0430\u044F \u0442\u0430\u0431\u043B\u0438\u0446\u0430", "plus", () => editTable(p, change));
    if (!table) {
      inner.createDiv({
        cls: "ga-hint",
        text: "\u0417\u0430\u0434\u0430\u0439\u0442\u0435 \u0434\u0438\u0430\u043F\u0430\u0437\u043E\u043D\u044B \u0441\u0443\u043C\u043C \u043E\u0442 3 \u0434\u043E 18. \u041A \u043A\u0430\u0436\u0434\u043E\u043C\u0443 \u0438\u0441\u0445\u043E\u0434\u0443 \u043C\u043E\u0436\u043D\u043E \u0434\u043E\u0431\u0430\u0432\u0438\u0442\u044C \u0434\u043E\u0431\u044B\u0447\u0443, \u0437\u0430\u043C\u0435\u0442\u043A\u0443 \u0438\u043B\u0438 \u0441\u043B\u0435\u0434\u0443\u044E\u0449\u0443\u044E \u0442\u0430\u0431\u043B\u0438\u0446\u0443."
      });
      return;
    }
    const places = [...new Set(all.flatMap((t) => t.rows.map((r) => r.terrain)).filter(Boolean))];
    if (terrain && !places.includes(terrain)) places.push(terrain);
    const site = picker(
      inner,
      "\u041C\u0435\u0441\u0442\u043D\u043E\u0441\u0442\u044C",
      places.map((name) => [name, name]),
      terrain,
      (v) => {
        terrain = v;
        if (map) {
          map.terrain = v;
          p.save();
        }
        tables();
      }
    );
    site.options[0].text = "\u0411\u0435\u0437 \u0443\u0441\u043B\u043E\u0432\u0438\u0439";
    const bands = inner.createDiv({ cls: "ga-roll-bands" });
    for (let n = 3; n <= 18; n++) {
      const r = outcome(table, terrain, n);
      const cell = bands.createSpan({ text: String(n) });
      cell.toggleClass("has-result", !!r);
      cell.title = r?.text || r?.loot || r?.file || all.find((t) => t.id === r?.next)?.name || p.data.packs?.find((t) => t.id === r?.pack)?.name || "\u0411\u0435\u0437 \u0432\u0441\u0442\u0440\u0435\u0447\u0438";
    }
    const result = inner.createDiv({ cls: "ga-rolled" });
    function roll2() {
      const steps = rollTable(all, selected, terrain);
      result.empty();
      for (const step of steps) {
        if (step === steps[0])
          for (const [i, cell] of [...bands.children].entries())
            cell.toggleClass("is-rolled", i + 3 === step.total);
        const card = result.createDiv({ cls: "ga-table-entry" });
        const { dice, total, row } = step;
        card.createEl("small", { text: step.table + " \xB7 " + dice.join(" + ") + " = " + total });
        if (!row) {
          card.createEl("strong", { text: "\u0411\u0435\u0437 \u0432\u0441\u0442\u0440\u0435\u0447\u0438" });
          continue;
        }
        if (row.text) card.createEl("strong", { text: row.text });
        if (row.loot) card.createDiv({ text: "\u0414\u043E\u0431\u044B\u0447\u0430 \u2014 " + row.loot });
        if (row.file)
          button(card, row.file.slice(0, -3), "file-text", () => {
            d.close();
            void p.openNote(row.file, "tab");
          });
        const pack = p.data.packs?.find((t) => t.id === row.pack);
        if (pack) button(card, "\u0420\u0430\u0437\u043C\u0435\u0441\u0442\u0438\u0442\u044C \xB7 " + pack.name, "swords", () => drop(pack));
      }
      const log = button(result, "\u0417\u0430\u043F\u0438\u0441\u0430\u0442\u044C \u0432 \u0436\u0443\u0440\u043D\u0430\u043B", "notebook-pen", () => {
        journal(p, steps, terrain);
        log.disabled = true;
      });
    }
    const cast = button(inner, "\u0411\u0440\u043E\u0441\u0438\u0442\u044C 3d6", "dices", () => guard(roll2));
    cast.addClass("mod-cta");
    inner.insertBefore(cast, result);
  }
  if (start === "packs") packs();
  else tables();
  d.form.onsubmit = (e) => e.preventDefault();
  d.open();
}

// src/audience.ts
var import_obsidian5 = require("obsidian");

// src/geometry.ts
function frame(w, h, aspect, camera) {
  const width = Math.min(w, h * aspect) * camera.zoom, height = width / aspect;
  return { width, height, left: w / 2 - camera.x * width, top: h / 2 - camera.y * height };
}
function project(f, p) {
  return { x: f.left + f.width * p.x, y: f.top + f.height * p.y };
}
function metres(a, b, widthKm, aspect) {
  return Math.hypot(b.x - a.x, (b.y - a.y) / aspect) * widthKm * 1e3;
}
function tokenDiameter(pixels) {
  return Math.max(16, pixels);
}
function scaleStep(pxPerMetre) {
  if (pxPerMetre >= 14) return 1;
  const power = 10 ** Math.floor(Math.log10(14 / pxPerMetre));
  return [1, 2, 5, 10].find((n) => n * power * pxPerMetre >= 14) * power;
}
var rowHeight = Math.sqrt(3) / 2;
function snap(p, widthKm, aspect) {
  const w = widthKm * 1e3, h = w / aspect, x = p.x * w, y = p.y * h;
  let best = Infinity, result = p;
  const closest = Math.round(y / rowHeight);
  for (let row = closest - 1; row <= closest + 1; row++) {
    const offset = row % 2 / 2;
    const cx = Math.round(x - offset) + offset, cy = row * rowHeight;
    const dist = Math.hypot(cx - x, cy - y);
    if (dist < best && cx >= 0 && cx <= w && cy >= 0 && cy <= h) {
      best = dist;
      result = { x: cx / w, y: cy / h };
    }
  }
  return result;
}
function groupDelta(points, delta) {
  function axis(key) {
    const values = points.map((p) => p[key]);
    return Math.max(-Math.min(...values), Math.min(1 - Math.max(...values), delta[key]));
  }
  return { x: axis("x"), y: axis("y") };
}
function inside(p, points) {
  let hit = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const a = points[i], b = points[j];
    if (a.y > p.y !== b.y > p.y && p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x) hit = !hit;
  }
  return hit;
}
function visible(p, mask) {
  for (let i = mask.length - 1; i >= 0; i--) if (inside(p, mask[i].points)) return mask[i].reveal;
  return false;
}
var whole = [
  { x: 0, y: 0 },
  { x: 1, y: 0 },
  { x: 1, y: 1 },
  { x: 0, y: 1 }
];

// src/overlay.ts
function canvasContext(canvas, w, h) {
  const ratio = Math.min(2, canvas.ownerDocument.defaultView?.devicePixelRatio ?? 1);
  const width = Math.round(w * ratio), height = Math.round(h * ratio);
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  const ctx = canvas.getContext("2d");
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, w, h);
  return ctx;
}
function grid(ctx, f, map) {
  const scale = f.width / (map.widthKm * 1e3), step = scaleStep(scale);
  const dx = step * scale, dy = dx * rowHeight, r = dx / Math.sqrt(3);
  const w = ctx.canvas.clientWidth, h = ctx.canvas.clientHeight;
  ctx.save();
  ctx.beginPath();
  ctx.rect(f.left, f.top, f.width, f.height);
  ctx.clip();
  ctx.beginPath();
  const start = Math.max(0, Math.floor(-f.top / dy) - 1), end = Math.ceil((Math.min(h, f.top + f.height) - f.top) / dy) + 1;
  const first = Math.max(-1, Math.floor(-f.left / dx) - 1), last = Math.ceil((Math.min(w, f.left + f.width) - f.left) / dx) + 1;
  for (let row = start; row <= end; row++) {
    const y = f.top + row * dy;
    for (let col = first; col <= last; col++) {
      const x = f.left + (col + row % 2 / 2) * dx;
      ctx.moveTo(x - dx / 2, y + r / 2);
      ctx.lineTo(x - dx / 2, y - r / 2);
      ctx.lineTo(x, y - r);
      ctx.lineTo(x + dx / 2, y - r / 2);
    }
  }
  ctx.lineWidth = 2;
  ctx.strokeStyle = "rgba(0,10,20,.32)";
  ctx.stroke();
  ctx.lineWidth = 0.85;
  ctx.strokeStyle = "rgba(248,246,226,.58)";
  ctx.stroke();
  ctx.restore();
  return step;
}
function path(ctx, f, points) {
  ctx.beginPath();
  for (const [i, p] of points.entries()) {
    const { x, y } = project(f, p);
    if (i) ctx.lineTo(x, y);
    else ctx.moveTo(x, y);
  }
  ctx.closePath();
}
function fog(ctx, f, mask, opacity) {
  ctx.save();
  ctx.fillStyle = "rgba(5,10,18," + opacity + ")";
  ctx.fillRect(f.left, f.top, f.width, f.height);
  for (const patch of mask) {
    path(ctx, f, patch.points);
    ctx.globalCompositeOperation = "destination-out";
    ctx.fill("evenodd");
    if (!patch.reveal) {
      ctx.globalCompositeOperation = "source-over";
      ctx.fill("evenodd");
    }
  }
  ctx.restore();
}
function draft(ctx, f, points, show) {
  ctx.save();
  ctx.strokeStyle = show ? "#7af5ce" : "#ff896f";
  ctx.fillStyle = show ? "#7af5ce33" : "#ff896f33";
  path(ctx, f, points);
  ctx.fill("evenodd");
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = ctx.strokeStyle;
  for (const pt of points) {
    const { x, y } = project(f, pt);
    ctx.beginPath();
    ctx.arc(x, y, 4, 0, 2 * Math.PI);
    ctx.fill();
  }
  ctx.restore();
}
var lengthLabel = (m) => m < 1e3 ? +m.toFixed(2) + " \u043C" : +(m / 1e3).toFixed(3) + " \u043A\u043C";
function measure(ctx, f, map, mark) {
  const a = project(f, mark.from), b = project(f, mark.to), r = Math.hypot(b.x - a.x, b.y - a.y);
  const theta = Math.atan2(b.y - a.y, b.x - a.x);
  const half = (mark.angle ?? 120) * Math.PI / 360;
  const value = metres(mark.from, mark.to, map.widthKm, f.width / f.height);
  ctx.save();
  ctx.lineWidth = 2;
  ctx.strokeStyle = "#ffdb87";
  ctx.fillStyle = "#ffbc432b";
  ctx.shadowColor = "#12171e";
  ctx.shadowBlur = 3;
  ctx.beginPath();
  if (mark.kind === "cone") {
    ctx.moveTo(a.x, a.y);
    ctx.arc(a.x, a.y, r, theta - half, theta + half);
    ctx.closePath();
  } else if (mark.kind === "radius") ctx.arc(a.x, a.y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
  ctx.fillStyle = "#ffdb87";
  for (const pt of [a, b]) {
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  const caption = (mark.kind === "radius" ? "R \xB7 " : mark.kind === "cone" ? (mark.angle ?? 120) + "\xB0 \xB7 " : "") + lengthLabel(value);
  ctx.font = "bold 13px Segoe UI, sans-serif";
  const w = ctx.measureText(caption).width + 18;
  const x = Math.max(0, Math.min(ctx.canvas.clientWidth - w, b.x + 9)), y = Math.max(1, Math.min(ctx.canvas.clientHeight - 27, b.y - 32));
  ctx.fillStyle = "#14232d";
  ctx.beginPath();
  ctx.roundRect(x, y, w, 26, 6);
  ctx.fill();
  ctx.fillStyle = "#ffdb87";
  ctx.fillText(caption, x + 9, y + 18);
  ctx.restore();
}

// src/audience.ts
var AUDIENCE = "gurps-audience";
function registerAudience(p) {
  p.registerView(AUDIENCE, (leaf) => new Audience(leaf, p));
}
function audience(p) {
  return p.app.workspace.getLeavesOfType(AUDIENCE);
}
async function showAudience(p) {
  const ws = p.app.workspace;
  let leaf = audience(p)[0];
  if (!leaf) {
    leaf = ws.openPopoutLeaf();
    await leaf.setViewState({ type: AUDIENCE, active: true });
  }
  await ws.revealLeaf(leaf);
}
function syncAudience(p, map, camera) {
  for (const leaf of audience(p)) {
    if (leaf.view instanceof Audience) leaf.view.draw(map, camera);
  }
}
var Audience = class extends import_obsidian5.ItemView {
  constructor(leaf, p) {
    super(leaf);
    this.p = p;
  }
  p;
  canvas;
  mask;
  image;
  roofs = /* @__PURE__ */ new Map();
  key = "";
  camera = { x: 0.5, y: 0.5, zoom: 1 };
  observer;
  getDisplayText() {
    return "\u041A\u0430\u0440\u0442\u0430 \u0434\u043B\u044F \u0438\u0433\u0440\u043E\u043A\u043E\u0432";
  }
  getViewType() {
    return AUDIENCE;
  }
  getIcon() {
    return "monitor";
  }
  async onOpen() {
    const root = this.contentEl;
    root.empty();
    root.addClass("ga-audience");
    this.canvas = root.createEl("canvas");
    this.mask = root.ownerDocument.createDocumentFragment().createEl("canvas");
    this.observer = new ResizeObserver(() => this.draw());
    this.observer.observe(root);
    this.draw();
  }
  async onClose() {
    this.observer?.disconnect();
    if (this.image) this.image.onload = null;
    this.roofs.clear();
  }
  draw(scene, camera) {
    if (!this.canvas) return;
    const p = this.p, root = this.contentEl, w = root.clientWidth, h = root.clientHeight;
    const ctx = canvasContext(this.canvas, w, h);
    if (!w || !h) return;
    const map = p.data.maps.find((m) => m.id === p.data.current);
    if (!map) return;
    const key = map.id + "|" + map.image;
    if (this.key !== key) {
      this.key = key;
      this.roofs.clear();
      this.camera = { x: 0.5, y: 0.5, zoom: 1 };
      const file = p.app.vault.getFileByPath(map.image);
      const img2 = this.image = root.ownerDocument.createDocumentFragment().createEl("img");
      img2.onload = () => {
        if (this.image === img2) this.draw();
      };
      if (file) img2.src = p.app.vault.getResourcePath(file);
    }
    if (scene === map && camera) this.camera = camera;
    const img = this.image;
    const patches = map.sight?.mask ?? [];
    if (!img?.naturalWidth || !patches.length) return;
    const f = frame(w, h, img.naturalWidth / img.naturalHeight, this.camera);
    const mask = canvasContext(this.mask, w, h);
    fog(mask, f, patches, 1);
    ctx.drawImage(img, f.left, f.top, f.width, f.height);
    ctx.save();
    ctx.beginPath();
    ctx.rect(f.left, f.top, f.width, f.height);
    ctx.clip();
    for (const house of map.houses ?? []) {
      if (!house.outside) continue;
      let roof = this.roofs.get(house.outside);
      if (!roof) {
        const file = p.app.vault.getFileByPath(house.outside);
        if (!file) continue;
        roof = root.ownerDocument.createDocumentFragment().createEl("img");
        this.roofs.set(house.outside, roof);
        roof.onload = () => {
          if (this.roofs.get(house.outside) === roof) this.draw();
        };
        roof.src = p.app.vault.getResourcePath(file);
      }
      if (!roof.naturalWidth) continue;
      const { x, y } = project(f, house.point);
      const width = f.width * house.widthM / (map.widthKm * 1e3), height = width * roof.naturalHeight / roof.naturalWidth;
      ctx.drawImage(roof, x - width / 2, y - height / 2, width, height);
    }
    ctx.restore();
    ctx.fillStyle = "rgba(4,9,25," + darkness(p.data.minute) + ")";
    ctx.fillRect(f.left, f.top, f.width, f.height);
    if (map.sight?.grid) grid(ctx, f, map);
    ctx.drawImage(this.mask, 0, 0, w, h);
    ctx.font = "600 13px Segoe UI, sans-serif";
    ctx.textAlign = "center";
    const label2 = (title, x, y) => {
      const width = ctx.measureText(title).width + 16;
      ctx.fillStyle = "#10191fef";
      ctx.fillRect(x - width / 2, y - 14, width, 21);
      ctx.fillStyle = "white";
      ctx.fillText(title, x, y);
    };
    for (const pin of map.pins) {
      if (!pin.public || !visible(pin.point, patches)) continue;
      const { x, y } = project(f, pin.point);
      label2(pin.name, x, y);
    }
    for (const actor of map.actors) {
      const at = position(actor, p.data.minute);
      if (actor.secret || !visible(at, patches)) continue;
      const { x, y } = project(f, at);
      const radius = tokenDiameter(f.width / (map.widthKm * 1e3)) * (actor.size ?? 1) / 2;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, 2 * Math.PI);
      ctx.fillStyle = "#14232d";
      ctx.fill();
      ctx.strokeStyle = { player: "#38cdbc", npc: "#efb353", enemy: "#fa6d68" }[actor.kind];
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = "white";
      ctx.save();
      ctx.font = "600 " + Math.min(96, Math.max(11, radius)) + "px Segoe UI, sans-serif";
      ctx.textBaseline = "middle";
      ctx.fillText(actor.name.slice(0, 1), x, y);
      ctx.restore();
      label2(actor.name, x, y + radius + 18);
    }
  }
};

// src/battle-ui.ts
var import_obsidian6 = require("obsidian");
var options2 = (names) => names.map((n) => [n, n]);
var sign = (n) => n > 0 ? "+" + n : String(n);
function numberInput(el) {
  el.type = "number";
  el.step = "1";
  return el;
}
function stances(p, map, a) {
  const d = new Dialog(p.app, a.name + " \xB7 \u043C\u0430\u043D\u0451\u0432\u0440 \u0438 \u0441\u043E\u0441\u0442\u043E\u044F\u043D\u0438\u044F");
  const s = structuredClone(stance(a));
  const move = d.pick("\u041C\u0430\u043D\u0451\u0432\u0440", options2(maneuvers), s.maneuver);
  const posture = d.pick("\u041F\u043E\u043B\u043E\u0436\u0435\u043D\u0438\u0435", options2(postures), s.posture);
  const status = a.instance ? d.input("\u041F\u043E\u0441\u0442\u043E\u044F\u043D\u043D\u043E\u0435 \u0441\u043E\u0441\u0442\u043E\u044F\u043D\u0438\u0435", a.instance.status) : null;
  const list = d.form.createDiv({ cls: "ga-effects-list" });
  function draw() {
    list.empty();
    s.effects.forEach((effect2, i) => {
      const row = list.createDiv({ cls: "ga-line" });
      const name = row.createEl("input", {
        value: effect2.name,
        placeholder: "\u0421\u043E\u0441\u0442\u043E\u044F\u043D\u0438\u0435",
        attr: { "aria-label": "\u0421\u043E\u0441\u0442\u043E\u044F\u043D\u0438\u0435" }
      });
      name.oninput = () => effect2.name = name.value.trim();
      const time = numberInput(
        row.createEl("input", {
          value: String(effect2.remaining ?? ""),
          placeholder: "\u221E",
          attr: { "aria-label": "\u0425\u043E\u0434\u043E\u0432" }
        })
      );
      time.min = "1";
      time.max = "9999";
      time.oninput = () => effect2.remaining = time.value ? Number(time.value) : void 0;
      button(
        row,
        "\u0421\u043D\u044F\u0442\u044C",
        "x",
        () => {
          s.effects.splice(i, 1);
          draw();
        },
        true
      );
    });
  }
  draw();
  const bar = d.form.createDiv({ cls: "ga-tabs" });
  for (const label2 of ["\u041E\u0433\u043B\u0443\u0448\u0451\u043D", "\u0428\u043E\u043A", "\u0413\u043E\u0440\u0438\u0442", "\u0414\u0440\u0443\u0433\u043E\u0435"])
    button(bar, label2, "plus", () => {
      s.effects.push({ name: label2 === "\u0414\u0440\u0443\u0433\u043E\u0435" ? "" : label2, remaining: 1 });
      draw();
    });
  d.help(
    "\u0421\u0440\u043E\u043A \u0432 \u0445\u043E\u0434\u0430\u0445 \u043F\u0435\u0440\u0441\u043E\u043D\u0430\u0436\u0430. 1 \u2014 \u0434\u043E \u043D\u0430\u0447\u0430\u043B\u0430 \u0435\u0433\u043E \u0441\u043B\u0435\u0434\u0443\u044E\u0449\u0435\u0433\u043E \u0445\u043E\u0434\u0430. \u041F\u0443\u0441\u0442\u043E\u0435 \u043F\u043E\u043B\u0435 \u043E\u0441\u0442\u0430\u0432\u043B\u044F\u0435\u0442 \u044D\u0444\u0444\u0435\u043A\u0442 \u0434\u043E \u0440\u0443\u0447\u043D\u043E\u0433\u043E \u0441\u043D\u044F\u0442\u0438\u044F."
  );
  d.submit("\u041F\u0440\u0438\u043C\u0435\u043D\u0438\u0442\u044C", () => {
    if (s.effects.some(
      (e) => !e.name || e.remaining !== void 0 && (!Number.isInteger(e.remaining) || e.remaining < 1)
    ))
      throw Error("\u0423\u043A\u0430\u0436\u0438\u0442\u0435 \u043D\u0430\u0437\u0432\u0430\u043D\u0438\u0435 \u0438 \u0446\u0435\u043B\u043E\u0435 \u0447\u0438\u0441\u043B\u043E \u0445\u043E\u0434\u043E\u0432");
    s.maneuver = move.value;
    s.posture = posture.value;
    a.stance = s;
    if (status && a.instance) a.instance.status = status.value.trim();
    record2(map, a.name + " \xB7 " + (labels2(a) || "\u0421\u0442\u043E\u044F"));
    p.refresh();
  });
}
function breakdown(items) {
  return items.filter((v) => v.on).map((v) => v.name + " " + sign(v.value)).join(" \xB7 ") || "\u0411\u0435\u0437 \u043F\u043E\u043F\u0440\u0430\u0432\u043E\u043A";
}
function adjustmentsForm(d, map) {
  const items = structuredClone(adjustments(map));
  const box = d.form.createDiv({ cls: "ga-mods" });
  const readout = d.help("");
  const update = () => readout.setText(breakdown(items) + " \u2192 " + sign(sum(items)));
  for (const item of items) {
    const row = box.createEl("label");
    const tick = row.createEl("input", { type: "checkbox" });
    tick.checked = item.on;
    tick.onchange = () => {
      item.on = tick.checked;
      update();
    };
    row.createSpan({ text: item.name });
    const input = numberInput(
      row.createEl("input", { value: String(item.value), attr: { "aria-label": item.name } })
    );
    input.min = "-999";
    input.max = "999";
    input.oninput = () => {
      item.value = Number(input.value);
      item.on = tick.checked = true;
      update();
    };
  }
  update();
  return items;
}
function modifierDialog(p, map) {
  const d = new Dialog(p.app, "\u041F\u043E\u043F\u0440\u0430\u0432\u043A\u0438 \xB7 " + map.name);
  d.help(
    "\u0412\u043A\u043B\u044E\u0447\u0451\u043D\u043D\u044B\u0435 \u043F\u043E\u043F\u0440\u0430\u0432\u043A\u0438 \u0434\u0435\u0439\u0441\u0442\u0432\u0443\u044E\u0442 \u043D\u0430 \u043F\u0440\u043E\u0432\u0435\u0440\u043A\u0438 3d6 \u043D\u0430 \u044D\u0442\u043E\u0439 \u043A\u0430\u0440\u0442\u0435, \u0432\u043A\u043B\u044E\u0447\u0430\u044F \u043F\u0440\u043E\u0432\u0435\u0440\u043A\u0438 \u0438\u0437 \u043B\u0438\u0441\u0442\u043E\u0432. \u041D\u0430 \u0443\u0440\u043E\u043D \u043D\u0435 \u0432\u043B\u0438\u044F\u044E\u0442."
  );
  const items = adjustmentsForm(d, map);
  d.submit("\u0421\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C \u043D\u0430 \u043A\u0430\u0440\u0442\u0435", () => {
    ;
    (map.battle ??= {}).adjustments = items;
    p.refresh();
  });
}
function groupDialog(p, map, group) {
  const d = new Dialog(
    p.app,
    group.length === 1 ? "\u041F\u0440\u043E\u0432\u0435\u0440\u043A\u0430 \xB7 " + group[0].name : "\u0413\u0440\u0443\u043F\u043F\u043E\u0432\u0430\u044F \u043F\u0440\u043E\u0432\u0435\u0440\u043A\u0430 \xB7 " + group.length
  );
  const actors = group.map((actor) => ({ actor, values: checks(actor) }));
  const keys = [...new Set(actors.flatMap((a) => [...a.values.keys()]))];
  if (!keys.length) return void new import_obsidian6.Notice("\u0421\u043D\u0430\u0447\u0430\u043B\u0430 \u0437\u0430\u0434\u0430\u0439\u0442\u0435 \u043F\u0430\u0440\u0430\u043C\u0435\u0442\u0440\u044B \u0436\u0435\u0442\u043E\u043D\u043E\u0432");
  const skill = d.pick("\u0425\u0430\u0440\u0430\u043A\u0442\u0435\u0440\u0438\u0441\u0442\u0438\u043A\u0430 \u0438\u043B\u0438 \u043D\u0430\u0432\u044B\u043A", options2(keys), keys[0]);
  const mods = adjustmentsForm(d, map);
  const extra = numberInput(d.input("\u0420\u0430\u0437\u043E\u0432\u0430\u044F \u043F\u043E\u043F\u0440\u0430\u0432\u043A\u0430", "0"));
  const results = d.form.createDiv({ cls: "ga-group-results" });
  function draw(roll2 = false) {
    const delta = sum(mods) + asNumber(extra);
    results.empty();
    for (const { actor, values } of actors) {
      const row = results.createDiv();
      const base = values.get(skill.value);
      row.createEl("strong", { text: actor.name });
      if (base === void 0) {
        row.createSpan({ text: "\u041D\u0435\u0442 \u0437\u043D\u0430\u0447\u0435\u043D\u0438\u044F" });
        continue;
      }
      row.createSpan({ text: base + " " + sign(delta) + " = " + (base + delta) });
      if (roll2) {
        const result = testRoll(base, delta);
        const detail = result.dice.join(" + ") + " = " + result.total + " \xB7 " + result.outcome + " (" + sign(result.margin) + ")";
        row.createEl("small", {
          text: detail,
          cls: result.outcome.includes("\u0443\u0441\u043F\u0435\u0445") || result.outcome === "\u0423\u0441\u043F\u0435\u0445" ? "ga-good" : "ga-low"
        });
        record2(map, actor.name + " \xB7 " + skill.value + " " + result.target + " \xB7 " + detail);
      }
    }
    if (roll2) p.refresh();
  }
  draw();
  extra.min = "-10000";
  extra.max = "10000";
  extra.required = true;
  d.form.oninput = d.form.onchange = () => {
    if (d.form.checkValidity()) draw();
    else results.empty();
  };
  d.help("\u041F\u043E\u043F\u0440\u0430\u0432\u043A\u0438 \u0437\u0434\u0435\u0441\u044C \u0440\u0430\u0437\u043E\u0432\u044B\u0435. \u0420\u0430\u0437\u043D\u0438\u0446\u0430 \u0432 \u0441\u043A\u043E\u0431\u043A\u0430\u0445 \u2014 \u0438\u0442\u043E\u0433\u043E\u0432\u044B\u0439 \u0443\u0440\u043E\u0432\u0435\u043D\u044C \u043C\u0438\u043D\u0443\u0441 \u0441\u0443\u043C\u043C\u0430 3d6.");
  const buttons = d.form.createDiv({ cls: "ga-actions" });
  button(buttons, "\u0413\u043E\u0442\u043E\u0432\u043E", "check", () => d.close());
  const run = () => {
    try {
      if (d.form.reportValidity()) draw(true);
    } catch (e) {
      new import_obsidian6.Notice(String(e));
    }
  };
  button(buttons, "\u0411\u0440\u043E\u0441\u0438\u0442\u044C 3d6", "dices", run).addClass("mod-cta");
  d.form.onsubmit = (e) => {
    e.preventDefault();
    run();
  };
  d.open();
}
function strikeDialog(p, map, preferred) {
  const targets = order(map).filter((a) => a.instance);
  if (!targets.length) return void new import_obsidian6.Notice("\u0414\u043B\u044F \u0440\u0430\u0441\u0447\u0451\u0442\u0430 \u0443\u0440\u043E\u043D\u0430 \u0437\u0430\u0434\u0430\u0439\u0442\u0435 \u043F\u0430\u0440\u0430\u043C\u0435\u0442\u0440\u044B \u0445\u043E\u0442\u044F \u0431\u044B \u043E\u0434\u043D\u043E\u043C\u0443 \u0436\u0435\u0442\u043E\u043D\u0443");
  const attacker = map.actors.find((a) => a.id === turnOf(p.data, map).actor);
  const d = new Dialog(p.app, "\u041F\u043E\u043F\u0430\u0434\u0430\u043D\u0438\u0435" + (attacker ? " \xB7 " + attacker.name : ""));
  d.form.addClass("ga-strike");
  const target = d.pick(
    "\u0426\u0435\u043B\u044C",
    targets.map((a) => [a.id, a.name + " \xB7 " + a.instance.hp + " HP"]),
    (preferred?.instance ? preferred : targets.find((a) => a !== attacker) ?? targets[0]).id
  );
  const get = () => targets.find((a) => a.id === target.value);
  const zone = d.pick("\u0417\u043E\u043D\u0430", options2(areas), areas[0]);
  const type = d.pick(
    "\u0422\u0438\u043F \u0443\u0440\u043E\u043D\u0430",
    Object.entries(damageTypes).map(([v, n]) => [v, n + " \xB7 " + v]),
    "cr"
  );
  const armor = numberInput(d.input("DR \u0437\u043E\u043D\u044B \u0431\u0435\u0437 \u043A\u043E\u0441\u0442\u0435\u0439", String(get().instance.stats.DR)));
  const raw = numberInput(d.input("\u0411\u0430\u0437\u043E\u0432\u044B\u0439 \u0443\u0440\u043E\u043D", "1"));
  const dice = d.input("\u0411\u0440\u043E\u0441\u043E\u043A \u0443\u0440\u043E\u043D\u0430", "1d6");
  const attacks = attacker?.instance?.rolls.filter((r) => r.damage && !r.name.startsWith(inactive)) ?? [];
  if (attacks.length) {
    const pick = d.pick(
      "\u0410\u0442\u0430\u043A\u0430",
      attacks.map((r, i) => [String(i), r.name + " \xB7 " + r.damage]),
      "0"
    );
    dice.value = attacks[0].damage;
    pick.onchange = () => {
      dice.value = attacks[+pick.value].damage;
    };
  }
  const faces = d.help("");
  button(d.form, "\u0411\u0440\u043E\u0441\u0438\u0442\u044C \u0443\u0440\u043E\u043D", "dices", () => {
    try {
      const { count, modifier } = damageDice(dice.value);
      if (count < 1 || count > 100) throw Error("\u041E\u0442 1 \u0434\u043E 100 \u043A\u0443\u0431\u0438\u043A\u043E\u0432");
      const values = Array.from({ length: count }, () => 1 + Math.floor(Math.random() * 6));
      const total = values.reduce((a, b) => a + b) + modifier;
      raw.value = String(Math.max(type.value === "cr" ? 0 : 1, total));
      faces.setText(values.join(" + ") + " " + sign(modifier) + " = " + total);
      update();
    } catch (e) {
      new import_obsidian6.Notice(String(e));
    }
  });
  const preview = d.form.createDiv({ cls: "ga-impact" });
  function calculate() {
    const victim = get(), s = victim.instance;
    const result = injury(
      asNumber(raw, 0, 1e6),
      asNumber(armor, 0, 1e6),
      type.value,
      zone.value,
      s.stats.HP
    );
    const detail = raw.value + " \u2212 DR " + result.dr + " \u2192 " + result.through + " \xD7 " + result.factor + (Number.isFinite(result.cap) ? " \xB7 \u043F\u0440\u0435\u0434\u0435\u043B " + result.cap : "");
    return { victim, s, result, detail };
  }
  function update() {
    try {
      const { s, result, detail } = calculate();
      preview.empty();
      preview.createSpan({ text: detail });
      preview.createEl("strong", {
        text: "\u2212" + result.loss + " HP   \xB7   " + s.hp + " \u2192 " + (s.hp - result.loss)
      });
    } catch {
      preview.setText("\u041F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u0437\u043D\u0430\u0447\u0435\u043D\u0438\u044F \u0443\u0440\u043E\u043D\u0430 \u0438 DR");
    }
  }
  target.onchange = () => {
    armor.value = String(get().instance.stats.DR);
    update();
  };
  d.form.oninput = update;
  d.form.onchange = update;
  update();
  d.help(
    "\u0420\u0430\u0441\u0447\u0451\u0442 \u0434\u043B\u044F \u043E\u0431\u044B\u0447\u043D\u043E\u0433\u043E \u0447\u0435\u043B\u043E\u0432\u0435\u043A\u0430. \u0414\u043B\u044F \u0447\u0435\u0440\u0435\u043F\u0430 \u0434\u043E\u0431\u0430\u0432\u043B\u044F\u0435\u0442\u0441\u044F DR 2. \u041E\u0441\u043E\u0431\u044B\u0435 \u0441\u0432\u043E\u0439\u0441\u0442\u0432\u0430, \u0434\u0435\u043B\u0438\u0442\u0435\u043B\u044C \u0431\u0440\u043E\u043D\u0438 \u0438 \u043F\u043E\u0441\u043B\u0435\u0434\u0441\u0442\u0432\u0438\u044F \u0442\u0440\u0430\u0432\u043C\u044B \u0443\u0447\u0438\u0442\u044B\u0432\u0430\u0439\u0442\u0435 \u0432\u0440\u0443\u0447\u043D\u0443\u044E."
  );
  d.submit("\u041F\u0440\u0438\u043C\u0435\u043D\u0438\u0442\u044C \u043A HP", () => {
    const { victim, result } = calculate();
    applyStrike(
      map,
      victim,
      result.loss,
      victim.name + " \xB7 " + zone.value + " \xB7 " + type.value + " \xB7 \u2212" + result.loss + " HP"
    );
    p.refresh();
  });
}
function undo(p, map) {
  try {
    undoStrike(map);
    p.refresh();
  } catch (e) {
    new import_obsidian6.Notice(String(e));
  }
}
function roundBar(p, map, root, focus) {
  const turn = turnOf(p.data, map);
  const orderList = order(map);
  const strip = root.createDiv({ cls: "ga-rounds" });
  const here = orderList.findIndex((a) => a.id === turn.actor);
  strip.createEl("strong", { text: "\u0420\u0430\u0443\u043D\u0434 " + turn.round });
  const track = strip.createDiv({ cls: "ga-turn-track" });
  for (const [i, a] of orderList.entries()) {
    const b = button(track, i + 1 + "  " + a.name, "", () => focus(a));
    b.toggleClass("is-done", i < here);
    b.toggleClass("is-current", i === here);
  }
  const active = track.querySelector(".is-current");
  if (active) track.scrollLeft = active.offsetLeft - track.clientWidth / 2 + active.clientWidth / 2;
  button(
    strip,
    "\u0421\u0431\u0440\u043E\u0441\u0438\u0442\u044C \u0445\u043E\u0434\u044B",
    "rotate-ccw",
    () => {
      resetTurns(p.data, map);
      p.refresh();
    },
    true
  );
  button(strip, here < 0 ? "\u041D\u0430\u0447\u0430\u0442\u044C \u0431\u043E\u0439" : "\u0421\u043B\u0435\u0434\u0443\u044E\u0449\u0438\u0439 \u0445\u043E\u0434", "step-forward", () => {
    const next = advance(p.data, map);
    if (next) focus(next);
    p.refresh();
  }).addClass("mod-cta");
}

// src/library.ts
var import_obsidian7 = require("obsidian");

// src/mentor.ts
var hosts = ["mentor.gurps.ru", "gurps.gmentor.ru", "gmentor.ru", "www.gmentor.ru"];
function mentorUrl(input) {
  let link;
  try {
    link = new URL(input);
  } catch {
    throw Error("\u0412\u0441\u0442\u0430\u0432\u044C\u0442\u0435 \u043F\u043E\u043B\u043D\u0443\u044E \u0441\u0441\u044B\u043B\u043A\u0443 GMentor");
  }
  const short = link.pathname.match(/^\/(v?)([a-f0-9]{32})\/?$/i);
  const viewer = short?.[1] ? short[2] : link.searchParams.get("v");
  const id = viewer ?? short?.[2] ?? link.searchParams.get("c");
  if (!hosts.includes(link.hostname) || !/^https?:$/.test(link.protocol) || !short && link.pathname !== "/editor.phtml" || !id || !/^[a-f0-9]{32}$/i.test(id))
    throw Error("\u0412\u0441\u0442\u0430\u0432\u044C\u0442\u0435 \u0441\u0441\u044B\u043B\u043A\u0443 \u043D\u0430 \u043B\u0438\u0441\u0442 GMentor \u0432\u0438\u0434\u0430 /v\u2026 \u0438\u043B\u0438 editor.phtml?v=\u2026");
  const key = viewer ? [...viewer].reverse().join("") : id;
  return {
    data: "https://" + link.hostname + "/chars/" + key,
    view: "https://" + link.hostname + "/v" + [...key].reverse().join("")
  };
}
function field2(node, key) {
  return node.querySelector(":scope > " + key)?.textContent?.trim().replace(/\s+/g, " ") ?? "";
}
function number(node, key) {
  return Number(field2(node, key)) || 0;
}
function clean(s) {
  return s.replace(/[\p{Cc}`<>[\]#*|~{}\\]/gu, " ").replace(/\s+/g, " ").trim();
}
function label(item) {
  const title = field2(item, "name-loc") || field2(item, "name") || field2(item, "description-loc") || field2(item, "description");
  const spec = field2(item, "specialization");
  const prefix = item.getAttribute("stopped") === "yes" ? "(\u0432\u044B\u043A\u043B.) " : "";
  return prefix + clean(title + (spec && !title.includes(spec) ? " (" + spec + ")" : ""));
}
function matches(condition, value) {
  if (!condition) return true;
  const mode = condition.getAttribute("compare") ?? "is";
  const needle = condition.textContent.trim().toLowerCase();
  const subject = value.toLowerCase();
  switch (mode) {
    case "is anything":
      return true;
    case "is":
      return needle === subject;
    case "is not":
      return needle !== subject;
    case "contains":
      return subject.includes(needle);
    case "does not contain":
      return !subject.includes(needle);
    case "starts with":
      return subject.startsWith(needle);
    case "does not starts with":
      return !subject.startsWith(needle);
    case "ends with":
      return subject.endsWith(needle);
    case "does not ends with":
      return !subject.endsWith(needle);
    default:
      return false;
  }
}
function attribute(name) {
  const aliases = {
    perception: "PER",
    speed: "\u0421\u043A\u043E\u0440\u043E\u0441\u0442\u044C",
    move: "\u0425\u043E\u0434",
    dodge: "\u0423\u043A\u043B\u043E\u043D\u0435\u043D\u0438\u0435"
  };
  return aliases[name.toLowerCase()] ?? name.toUpperCase();
}
function prerequisite(node, objects) {
  const rule = { not: node.getAttribute("has") === "no" };
  if (node.localName === "prereq_list") {
    rule.all = node.getAttribute("all") === "yes";
    rule.children = [...node.children].filter((c) => c.localName !== "when_tl").map((c) => prerequisite(c, objects));
    return rule;
  }
  const stat = node.localName === "attribute_prereq";
  if (stat) rule.names = [attribute(node.getAttribute("which") ?? "")];
  else {
    const tag = node.localName.replace("_prereq", "");
    const conditions = [...node.children].filter(
      (c) => !["level", "levels", "quantity", "any"].includes(c.localName)
    );
    rule.names = objects.filter(
      (obj) => obj.localName === tag && conditions.every((c) => /^[a-z_-]+$/.test(c.localName) && matches(c, field2(obj, c.localName)))
    ).map((obj) => traitName(label(obj)));
    if (!rule.names.length) rule.label = clean(field2(node, "name") || field2(node, "college") || tag);
    rule.count = number(node, "quantity") || 1;
  }
  const level = stat ? node : node.querySelector(":scope > level, :scope > levels");
  if (level) {
    if (level.getAttribute("compare") !== "at most") rule.min = Number(level.textContent);
    if (level.getAttribute("compare") !== "at least") rule.max = Number(level.textContent);
  }
  return rule;
}
function parseMentor(source) {
  const parsed = new DOMParser().parseFromString(source, "text/html");
  const root = parsed.querySelector("character");
  const profile2 = root?.querySelector(":scope > profile");
  if (!root || !profile2 || !["st", "dx", "iq", "ht"].every((k) => field2(root, k)))
    throw Error("\u0412 \u043E\u0442\u0432\u0435\u0442\u0435 \u043D\u0435\u0442 \u043B\u0438\u0441\u0442\u0430 GURPS. \u041F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u0441\u0441\u044B\u043B\u043A\u0443 \u0438 \u0434\u043E\u0441\u0442\u0443\u043F \u043A \u043F\u0440\u043E\u0441\u043C\u043E\u0442\u0440\u0443.");
  const name = clean(field2(profile2, "name")) || "\u0411\u0435\u0437 \u0438\u043C\u0435\u043D\u0438";
  const sheet = blank(name);
  const details = {
    player_name: "\u0418\u0433\u0440\u043E\u043A",
    campaign: "\u041A\u0430\u043C\u043F\u0430\u043D\u0438\u044F",
    race: "\u0420\u0430\u0441\u0430",
    age: "\u0412\u043E\u0437\u0440\u0430\u0441\u0442",
    gender: "\u041F\u043E\u043B",
    height: "\u0420\u043E\u0441\u0442",
    weight: "\u0412\u0435\u0441",
    tech_level: "\u0422\u0423",
    notes: "\u041E\u043F\u0438\u0441\u0430\u043D\u0438\u0435"
  };
  for (const [k, v] of Object.entries(details)) sheet.profile[v] = clean(field2(profile2, k));
  sheet.profile.\u041E\u0447\u043A\u0438 = String(number(root, "total_points"));
  const delta = (key) => {
    const n = number(root, key);
    return n ? (n > 0 ? "+" : "") + n : "";
  };
  for (const k of ["st", "dx", "iq", "ht"]) sheet.stats[k.toUpperCase()] = field2(root, k);
  for (const k of ["will", "perception"]) {
    sheet.stats[attribute(k)] = root.getAttribute("will-free") === "yes" ? String(10 + number(root, k)) : "IQ" + delta(k);
  }
  Object.assign(sheet.stats, {
    HP: "ST" + delta("hp"),
    FP: "HT" + delta("fp"),
    \u0421\u043A\u043E\u0440\u043E\u0441\u0442\u044C: delta("speed"),
    \u0425\u043E\u0434: delta("move")
  });
  const traits = [...root.querySelectorAll("advantage_list advantage")];
  const gear = [...root.querySelectorAll("equipment_list equipment")];
  const skills = [...root.querySelectorAll("skill_list skill, spell_list spell, skill_list technique")];
  function containers(obj) {
    const parts = [];
    for (let node = obj.parentElement; node; node = node.parentElement) {
      if (node.localName.endsWith("_container")) parts.unshift(label(node) || "\u0413\u0440\u0443\u043F\u043F\u0430");
    }
    return parts;
  }
  const objects = [...traits, ...skills];
  for (const obj of [...traits, ...gear]) {
    const item = obj.localName === "equipment";
    const level = field2(obj, "levels");
    const qty = number(obj, "quantity");
    const disabled = item && ["not carried", "carried"].includes(obj.getAttribute("state") ?? "");
    const text = (disabled ? "(\u0432\u044B\u043A\u043B.) " : "") + label(obj) + (level ? " \xB7 \u0443\u0440. " + clean(level) : "") + (qty > 1 ? " \xD7 " + qty : "");
    if (!text) continue;
    const list = item ? sheet.gear : sheet.traits;
    fileUnder(sheet, item ? "\u0421\u043D\u0430\u0440\u044F\u0436\u0435\u043D\u0438\u0435" : "\u0427\u0435\u0440\u0442\u044B", list.length, containers(obj));
    list.push(text);
    for (const parent of [obj, ...obj.querySelectorAll(':scope > modifier[enabled="yes"]')]) {
      for (const rule of parent.querySelectorAll(
        ":scope > attribute_bonus, :scope > skill_bonus, :scope > spell_bonus"
      )) {
        const amount = number(rule, "amount");
        const perLevel = !!rule.querySelector(':scope > amount[per_level="yes"]');
        const add = (target) => {
          if (amount) sheet.effects.push({ source: traitName(text), target, amount, perLevel });
        };
        if (rule.localName === "attribute_bonus") {
          const key = attribute(field2(rule, "attribute"));
          if (!rule.querySelector("attribute[limitation]") && [
            "ST",
            "DX",
            "IQ",
            "HT",
            "WILL",
            "PER",
            "HP",
            "FP",
            "\u0421\u043A\u043E\u0440\u043E\u0441\u0442\u044C",
            "\u0425\u043E\u0434",
            "\u0423\u043A\u043B\u043E\u043D\u0435\u043D\u0438\u0435",
            "DR"
          ].includes(key))
            add(key);
          continue;
        }
        const spell = rule.localName === "spell_bonus";
        for (const skill of skills) {
          if (spell !== (skill.localName === "spell")) continue;
          const nameRule = rule.querySelector(":scope > name");
          if (!matches(nameRule, field2(skill, "name"))) continue;
          if (!matches(rule.querySelector(":scope > specialization"), field2(skill, "specialization")))
            continue;
          if (spell && !nameRule && rule.getAttribute("all_colleges") !== "yes" && !matches(rule.querySelector(":scope > college_name"), field2(skill, "college")))
            continue;
          add(label(skill));
        }
      }
    }
  }
  const untrained = [];
  for (const item of skills) {
    const spell = item.localName === "spell";
    const technique = item.localName === "technique";
    const points = number(item, "points");
    const diff = spell ? (item.getAttribute("base_stat") || "IQ") + (item.getAttribute("very_hard") === "yes" ? "/VH" : "/H") : (technique ? "DX/" : "") + field2(item, "difficulty");
    const value = diff.toUpperCase().replace("PERCEPTION/", "PER/") + "@" + points;
    const defaults = [...item.querySelectorAll(":scope > default")].flatMap((d) => {
      const type = field2(d, "type");
      const modifier = number(d, "modifier");
      if (["ST", "DX", "IQ", "HT", "WILL", "PER"].includes(attribute(type)))
        return [{ name: attribute(type), modifier }];
      return skills.filter(
        (s) => s !== item && !s.hasAttribute("stopped") && number(s, "points") > 0 && [field2(s, "name"), field2(s, "name-loc")].includes(field2(d, "name")) && (!field2(d, "specialization") || field2(d, "specialization") === field2(s, "specialization"))
      ).map((s) => ({ name: label(s), modifier }));
    });
    if (!training(value) || (!points || technique) && !defaults.length || diff.endsWith("/W") && points < 3) {
      untrained.push(label(item) + " \xB7 " + clean(diff) + " \xB7 " + points + " \u043E\u0447\u043A.");
      continue;
    }
    const group = spell ? "\u0417\u0430\u043A\u043B\u0438\u043D\u0430\u043D\u0438\u044F" : technique ? "\u0422\u0435\u0445\u043D\u0438\u043A\u0438" : "\u041D\u0430\u0432\u044B\u043A\u0438";
    const req = item.querySelector(":scope > prereq_list");
    fileUnder(sheet, group, sheet.lists[group].length, containers(item));
    sheet.lists[group].push({
      name: label(item),
      value,
      damage: "",
      defaults,
      technique,
      requires: req ? prerequisite(req, objects) : void 0
    });
  }
  const initial = instantiate(sheet);
  if (number(root, "hp_lost") > 0) sheet.hp = String(initial.hp - number(root, "hp_lost"));
  if (number(root, "fp_lost") > 0) sheet.fp = String(initial.fp - number(root, "fp_lost"));
  sheet.notes = [clean(field2(root, "notes")), ...untrained].filter(Boolean).join("\n");
  const portrait = field2(profile2, "portrait").replace(/\s/g, "");
  return { name, body: newBody(sheet), portrait, sheet };
}
function sheetText(name, id, body, source = "", portrait = "") {
  const lines2 = ["---", "tags:", "  - gurps/character/" + id, "gurps-id: " + id];
  if (portrait) lines2.push("gurps-portrait: " + JSON.stringify(portrait));
  lines2.push("cssclasses: [ga-character-note]", "---", "");
  const content = ["# " + name, ""];
  if (portrait) content.push("![[" + portrait + "|200]]", "");
  if (source) content.push("[\u041E\u0442\u043A\u0440\u044B\u0442\u044C \u0432 GMentor](" + source + ")", "");
  return [...lines2, sheetBlock([...content, body].join("\n")), "", ""].join("\n");
}

// src/catalog.ts
var categories = [...groups, "\u0427\u0435\u0440\u0442\u044B", "\u0421\u043D\u0430\u0440\u044F\u0436\u0435\u043D\u0438\u0435"];
var titleOf = (r) => typeof r.item === "string" ? r.item : r.item.name;
function snapshot(s) {
  const rows = [];
  for (const category of categories) {
    const list = category === "\u0427\u0435\u0440\u0442\u044B" ? s.traits : category === "\u0421\u043D\u0430\u0440\u044F\u0436\u0435\u043D\u0438\u0435" ? s.gear : s.lists[category];
    const tree = s.organization?.[category];
    list.forEach((item, i) => {
      const folders = tree && pathTo(tree, tree.slots[i]) || [];
      const effects = typeof item === "string" ? s.effects.filter((e) => e.source === traitName(item)) : void 0;
      rows.push({ category, item, folders, effects });
    });
  }
  return rows;
}
function addRecord(s, r) {
  const { category, item, folders } = r;
  if (category === "\u0427\u0435\u0440\u0442\u044B" || category === "\u0421\u043D\u0430\u0440\u044F\u0436\u0435\u043D\u0438\u0435") {
    if (typeof item !== "string") throw Error("\u041D\u0435\u043A\u043E\u0440\u0440\u0435\u043A\u0442\u043D\u0430\u044F \u0437\u0430\u043F\u0438\u0441\u044C");
    const list = category === "\u0427\u0435\u0440\u0442\u044B" ? s.traits : s.gear;
    if (list.some((x) => traitName(x) === traitName(item))) throw Error("\u0423\u0436\u0435 \u0435\u0441\u0442\u044C \u0432 \u043B\u0438\u0441\u0442\u0435");
    fileUnder(s, category, list.length, folders);
    list.push(item);
    if (r.effects) s.effects.push(...structuredClone(r.effects));
  } else {
    if (typeof item === "string") throw Error("\u041D\u0435\u043A\u043E\u0440\u0440\u0435\u043A\u0442\u043D\u0430\u044F \u0437\u0430\u043F\u0438\u0441\u044C");
    const list = s.lists[category];
    if (list.some((x) => activeName(x.name) === activeName(item.name))) throw Error("\u0423\u0436\u0435 \u0435\u0441\u0442\u044C \u0432 \u043B\u0438\u0441\u0442\u0435");
    fileUnder(s, category, list.length, folders);
    list.push(structuredClone(item));
  }
}
var clean2 = (s) => (typeof s === "string" || typeof s === "number" ? String(s) : "").replace(/[\r\n=`|]/g, " ").trim();
function gcs(source) {
  const data = JSON.parse(source.replace(/^\uFEFF/, ""));
  if (!record(data)) throw Error("\u041E\u0436\u0438\u0434\u0430\u043B\u0441\u044F \u0444\u0430\u0439\u043B GCS \u0432 \u0444\u043E\u0440\u043C\u0430\u0442\u0435 JSON");
  const rows = [];
  let skipped = 0;
  function walk(group, items, path2) {
    if (!Array.isArray(items)) return;
    for (const entry of items) {
      if (!record(entry)) {
        skipped++;
        continue;
      }
      const base = clean2(entry.name || entry.description);
      if (Array.isArray(entry.children) && entry.children.length) {
        walk(group, entry.children, base ? [...path2, base] : path2);
        continue;
      }
      if (!base) {
        skipped++;
        continue;
      }
      const name = base + (entry.specialization ? " (" + clean2(entry.specialization) + ")" : "");
      const folders = path2.length ? path2 : Array.isArray(entry.tags) && entry.tags.length ? [clean2(entry.tags[0])] : [];
      const info = [
        clean2(entry.reference),
        (typeof entry.local_notes === "string" ? entry.local_notes : "").replace(/<script[\s\S]*?<\/script>/gi, "").trim()
      ].filter(Boolean).join(" \xB7 ");
      let category = group;
      let item;
      if (group === "\u0427\u0435\u0440\u0442\u044B") item = name + (entry.levels ? " \xB7 \u0443\u0440. " + clean2(entry.levels) : "");
      else if (group === "\u0421\u043D\u0430\u0440\u044F\u0436\u0435\u043D\u0438\u0435")
        item = name + (Number(entry.quantity) > 1 ? " \xD7 " + clean2(entry.quantity) : "");
      else {
        const difficulty = clean2(entry.difficulty).toUpperCase();
        const technique = group === "\u041D\u0430\u0432\u044B\u043A\u0438" && !!entry.default && ["A", "H"].includes(difficulty);
        if (technique) category = "\u0422\u0435\u0445\u043D\u0438\u043A\u0438";
        const diff = technique ? "DX/" + difficulty : difficulty;
        const value = diff + "@" + Math.max(diff.endsWith("/W") ? 3 : 1, Number(entry.points) || 0);
        if (!training(value)) {
          skipped++;
          continue;
        }
        const baseDefaults = technique ? [entry.default] : Array.isArray(entry.defaults) ? entry.defaults : [];
        const defaults = baseDefaults.flatMap((d) => {
          if (!record(d)) return [];
          const spec = record(d.specialization) ? clean2(d.specialization.qualifier) : "";
          const type = clean2(d.type).toUpperCase();
          const name2 = type === "SKILL" ? (record(d.name) ? clean2(d.name.qualifier) : clean2(d.name)) + (spec ? " (" + spec + ")" : "") : ["ST", "DX", "IQ", "HT", "WILL", "PER"].includes(type) ? type : "";
          return name2 ? [{ name: name2, modifier: Number(d.modifier) || 0 }] : [];
        });
        if (technique && !defaults.length) {
          skipped++;
          continue;
        }
        item = { name, value, damage: "", defaults, technique };
      }
      rows.push({ category, item, folders, info });
    }
  }
  for (const [type, category] of [
    ["skill", "\u041D\u0430\u0432\u044B\u043A\u0438"],
    ["spell", "\u0417\u0430\u043A\u043B\u0438\u043D\u0430\u043D\u0438\u044F"],
    ["trait", "\u0427\u0435\u0440\u0442\u044B"],
    ["equipment", "\u0421\u043D\u0430\u0440\u044F\u0436\u0435\u043D\u0438\u0435"]
  ]) {
    if (data.file_type === type + "_list") walk(category, data.rows, []);
    else walk(category, data[type === "equipment" ? "equipment" : type + "s"], []);
  }
  if (!rows.length) throw Error("\u041D\u0435\u0442 \u043F\u043E\u0434\u0434\u0435\u0440\u0436\u0438\u0432\u0430\u0435\u043C\u044B\u0445 \u0437\u0430\u043F\u0438\u0441\u0435\u0439 GCS. \u041F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u0444\u043E\u0440\u043C\u0430\u0442 \u0444\u0430\u0439\u043B\u0430.");
  return { rows, skipped };
}
function catalogText(rows) {
  if (!rows.length) throw Error("\u0412 \u043F\u043E\u0434\u0431\u043E\u0440\u043A\u0435 \u043D\u0435\u0442 \u0437\u0430\u043F\u0438\u0441\u0435\u0439");
  const json = JSON.stringify(rows).replace(/`/g, "\\u0060").replace(/</g, "\\u003c");
  return "---\ngurps-library: true\ntags: [gurps/library]\n---\n\n```gurps-catalog\n" + json + "\n```\n";
}
function parseCatalog(text) {
  const match = /^```gurps-catalog\s*\n([\s\S]*?)\n```/m.exec(text);
  const rows = JSON.parse(match?.[1] ?? text);
  if (!listOf(rows, isRecordItem)) throw Error("\u041D\u0435\u0432\u0435\u0440\u043D\u044B\u0439 \u0444\u043E\u0440\u043C\u0430\u0442 \u043F\u043E\u0434\u0431\u043E\u0440\u043A\u0438");
  return rows;
}
function isRecordItem(v) {
  if (!record(v) || !categories.some((category) => v.category === category) || !strings(v.folders) || v.info !== void 0 && typeof v.info !== "string" || v.effects !== void 0 && !listOf(v.effects, effect))
    return false;
  return v.category === "\u0427\u0435\u0440\u0442\u044B" || v.category === "\u0421\u043D\u0430\u0440\u044F\u0436\u0435\u043D\u0438\u0435" ? typeof v.item === "string" : isEntry(v.item);
}

// src/library.ts
function catalogFiles(p) {
  return p.app.vault.getMarkdownFiles().filter((f) => p.app.metadataCache.getFileCache(f)?.frontmatter?.["gurps-library"]);
}
function choices(files) {
  return files.map((f) => [f.path, f.path.slice(0, -3)]);
}
function browser(root, rows, category, add) {
  root.empty();
  const controls = root.createDiv({ cls: "ga-tabs ga-search-controls" });
  const selectGroup = category ? null : select(controls, [["", "\u0412\u0441\u0435 \u0440\u0430\u0437\u0434\u0435\u043B\u044B"], ...categories.map((c) => [c, c])], "");
  const search = controls.createEl("input", { type: "search", placeholder: "\u041D\u0430\u0439\u0442\u0438 \u0437\u0430\u043F\u0438\u0441\u044C \u0438\u043B\u0438 \u043F\u0430\u043F\u043A\u0443" });
  const count = root.createDiv({ cls: "ga-hint" });
  const list = root.createDiv({ cls: "ga-library" });
  const added = /* @__PURE__ */ new Set();
  function draw() {
    list.empty();
    const key = category || selectGroup?.value;
    const q = search.value.toLowerCase().trim();
    const found = rows.filter(
      (r) => (!key || r.category === key) && [...r.folders, titleOf(r), r.info].join(" ").toLowerCase().includes(q)
    );
    count.setText("\u041D\u0430\u0439\u0434\u0435\u043D\u043E \xB7 " + found.length);
    let pos = 0;
    function page() {
      for (const r of found.slice(pos, pos + 75)) {
        const line = list.createDiv({ cls: "ga-catalog-row" });
        const label2 = line.createDiv();
        label2.createEl("strong", { text: titleOf(r) });
        label2.createEl("small", {
          text: [
            r.category,
            ...r.folders,
            typeof r.item === "string" ? "" : r.item.value,
            typeof r.item !== "string" && r.item.technique ? "\u041E\u0441\u043D\u043E\u0432\u0430 \u2014 " + r.item.defaults?.map((d) => d.name).join(", ") : "",
            r.info
          ].filter(Boolean).join(" \xB7 ")
        });
        if (add) {
          const b = button(
            line,
            "\u0414\u043E\u0431\u0430\u0432\u0438\u0442\u044C \u0432 \u043B\u0438\u0441\u0442",
            "plus",
            () => {
              try {
                add(r);
                added.add(r);
                b.disabled = true;
                b.setText("\u2713");
              } catch (e) {
                new import_obsidian7.Notice(String(e));
              }
            },
            true
          );
          b.disabled = added.has(r);
        }
      }
      pos += 75;
      if (pos < found.length) {
        const more = button(list, "\u041F\u043E\u043A\u0430\u0437\u0430\u0442\u044C \u0435\u0449\u0451", "chevron-down", () => {
          more.remove();
          page();
        });
      }
    }
    page();
  }
  search.oninput = draw;
  if (selectGroup) selectGroup.onchange = draw;
  draw();
}
function importCatalog(p, done) {
  const d = new Dialog(p.app, "\u0421\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C \u043F\u043E\u0434\u0431\u043E\u0440\u043A\u0443 \u0432 \u0445\u0440\u0430\u043D\u0438\u043B\u0438\u0449\u0435");
  const name = d.input("\u041D\u0430\u0437\u0432\u0430\u043D\u0438\u0435 \u043F\u043E\u0434\u0431\u043E\u0440\u043A\u0438");
  const sheets = p.app.vault.getMarkdownFiles().filter((f) => p.sheetId(f));
  const type = d.pick(
    "\u0418\u0441\u0442\u043E\u0447\u043D\u0438\u043A",
    [
      ["sheet", "\u041B\u0438\u0441\u0442 \u0438\u0437 \u0445\u0440\u0430\u043D\u0438\u043B\u0438\u0449\u0430"],
      ["mentor", "\u0421\u0441\u044B\u043B\u043A\u0430 \u043D\u0430 \u043B\u0438\u0441\u0442 GMentor"],
      ["gcs", "\u0424\u0430\u0439\u043B \u0431\u0438\u0431\u043B\u0438\u043E\u0442\u0435\u043A\u0438 GCS"]
    ],
    "sheet"
  );
  const sheet = d.pick("\u041B\u0438\u0441\u0442", [["", "\u0412\u044B\u0431\u0435\u0440\u0438\u0442\u0435 \u043B\u0438\u0441\u0442"], ...choices(sheets)]);
  const url = d.input("\u0421\u0441\u044B\u043B\u043A\u0430 GMentor", "", "https://mentor.gurps.ru/v\u2026");
  const file = d.form.createEl("input", { type: "file", attr: { accept: ".gcs,.skl,.eqp,.adq,.spl,.json" } });
  const help = d.help("");
  const update = () => {
    sheet.parentElement.hidden = type.value !== "sheet";
    url.parentElement.hidden = type.value !== "mentor";
    file.hidden = type.value !== "gcs";
    help.setText(
      type.value === "gcs" ? "GCS JSON \xB7 .skl, .eqp, .adq, .spl, .gcs. \u041F\u0435\u0440\u0435\u043D\u043E\u0441\u044F\u0442\u0441\u044F \u0438\u043C\u0435\u043D\u0430, \u043F\u0430\u043F\u043A\u0438, \u0441\u0441\u044B\u043B\u043A\u0438 \u043D\u0430 \u0441\u0442\u0440\u0430\u043D\u0438\u0446\u044B \u0438 \u0431\u0430\u0437\u043E\u0432\u044B\u0435 \u0444\u043E\u0440\u043C\u0443\u043B\u044B. \u0421\u043B\u043E\u0436\u043D\u044B\u0435 \u0443\u0441\u043B\u043E\u0432\u0438\u044F \u0438 \u044D\u0444\u0444\u0435\u043A\u0442\u044B \u043F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u0432\u0440\u0443\u0447\u043D\u0443\u044E." : "\u0421\u043E\u0445\u0440\u0430\u043D\u044F\u044E\u0442\u0441\u044F \u0437\u0430\u043F\u0438\u0441\u0438 \u0438 \u0438\u0445 \u0437\u0430\u0432\u0438\u0441\u0438\u043C\u043E\u0441\u0442\u0438 \u0431\u0435\u0437 \u043F\u043E\u0440\u0442\u0440\u0435\u0442\u0430, \u043B\u0438\u0447\u043D\u044B\u0445 \u0434\u0430\u043D\u043D\u044B\u0445 \u0438 \u0434\u043D\u0435\u0432\u043D\u0438\u043A\u0430."
    );
  };
  type.onchange = update;
  update();
  d.submit("\u0421\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C", async () => {
    let rows, label2 = name.value.trim(), skipped = 0;
    if (type.value === "gcs") {
      const input = file.files?.[0];
      if (!input) throw Error("\u0412\u044B\u0431\u0435\u0440\u0438\u0442\u0435 \u0444\u0430\u0439\u043B GCS");
      const result = gcs(await input.text());
      rows = result.rows;
      skipped = result.skipped;
      label2 ||= input.name.replace(/\.[^.]*$/, "");
    } else if (type.value === "mentor") {
      const response = await (0, import_obsidian7.requestUrl)({ url: mentorUrl(url.value.trim()).data });
      const source = parseMentor(response.text).sheet;
      rows = snapshot(source);
      label2 ||= source.name;
    } else {
      const f = sheets.find((f2) => f2.path === sheet.value);
      if (!f) throw Error("\u0412\u044B\u0431\u0435\u0440\u0438\u0442\u0435 \u043B\u0438\u0441\u0442");
      rows = snapshot(readSheet(await p.app.vault.read(f), f.basename).sheet);
      label2 ||= f.basename;
    }
    const text = catalogText(rows);
    const path2 = await p.sheetPath(label2, "\u0411\u0438\u0431\u043B\u0438\u043E\u0442\u0435\u043A\u0430 GURPS");
    const saved = await p.app.vault.create(path2 + ".md", text);
    new import_obsidian7.Notice("\u0421\u043E\u0445\u0440\u0430\u043D\u0435\u043D\u043E \u0437\u0430\u043F\u0438\u0441\u0435\u0439 \xB7 " + rows.length + (skipped ? " \xB7 \u043F\u0440\u043E\u043F\u0443\u0449\u0435\u043D\u043E " + skipped : ""));
    done(saved, rows);
  });
}
function library(p, sheet, group, refresh) {
  const d = new Dialog(p.app, group ? "\u0411\u0438\u0431\u043B\u0438\u043E\u0442\u0435\u043A\u0430 \xB7 " + group : "\u0411\u0438\u0431\u043B\u0438\u043E\u0442\u0435\u043A\u0430 GURPS");
  const catalogs = catalogFiles(p);
  const sheets = p.app.vault.getMarkdownFiles().filter((f) => p.sheetId(f));
  const source = d.pick(
    "\u041F\u043E\u0434\u0431\u043E\u0440\u043A\u0430 \u0438\u043B\u0438 \u043B\u0438\u0441\u0442",
    [["", "\u0412\u044B\u0431\u0435\u0440\u0438\u0442\u0435 \u0438\u0441\u0442\u043E\u0447\u043D\u0438\u043A"], ...choices(catalogs), ...choices(sheets)],
    catalogs[0]?.path ?? ""
  );
  const area = d.form.createDiv();
  const display = (rows) => browser(
    area,
    rows,
    group,
    sheet ? (r) => {
      addRecord(sheet, r);
      refresh?.();
    } : void 0
  );
  async function load() {
    area.empty();
    const file = p.app.vault.getFileByPath(source.value);
    if (!file) return;
    try {
      const text = await p.app.vault.read(file);
      if (file.path !== source.value) return;
      display(p.sheetId(file) ? snapshot(readSheet(text, file.basename).sheet) : parseCatalog(text));
    } catch (e) {
      new import_obsidian7.Notice(String(e));
    }
  }
  source.onchange = load;
  if (source.value) void load();
  if (!sheet)
    d.help("\u0427\u0442\u043E\u0431\u044B \u043F\u0435\u0440\u0435\u043D\u0435\u0441\u0442\u0438 \u0437\u0430\u043F\u0438\u0441\u044C, \u043E\u0442\u043A\u0440\u043E\u0439\u0442\u0435 \u043D\u0443\u0436\u043D\u0443\u044E \u0432\u043A\u043B\u0430\u0434\u043A\u0443 \u0432 \u0440\u0435\u0434\u0430\u043A\u0442\u043E\u0440\u0435 \u043F\u0435\u0440\u0441\u043E\u043D\u0430\u0436\u0430 \u0438 \u043D\u0430\u0436\u043C\u0438\u0442\u0435 \xAB\u0411\u0438\u0431\u043B\u0438\u043E\u0442\u0435\u043A\u0430\xBB.");
  const bar = d.form.createDiv({ cls: "ga-tabs" });
  button(
    bar,
    "\u041D\u043E\u0432\u0430\u044F \u043F\u043E\u0434\u0431\u043E\u0440\u043A\u0430",
    "library-big",
    () => importCatalog(p, (file, rows) => {
      source.createEl("option", { value: file.path, text: file.basename });
      source.value = file.path;
      display(rows);
    })
  );
  button(bar, "\u0413\u043E\u0442\u043E\u0432\u043E", "check", () => d.close());
  d.open();
}
function registerLibrary(p) {
  p.addCommand({ id: "library", name: "\u0411\u0438\u0431\u043B\u0438\u043E\u0442\u0435\u043A\u0430 GURPS", callback: () => library(p) });
  p.registerMarkdownCodeBlockProcessor("gurps-catalog", (text, el) => {
    try {
      browser(el, parseCatalog(text));
    } catch (e) {
      el.setText(String(e));
    }
  });
}

// src/main.ts
var import_obsidian15 = require("obsidian");

// src/house-ui.ts
var import_obsidian8 = require("obsidian");
function imageField(p, d, label2, original = "") {
  const image = d.pick(label2, [["", "\u0411\u0435\u0437 \u0438\u0437\u043E\u0431\u0440\u0430\u0436\u0435\u043D\u0438\u044F"], ...imageChoices(p.app)], original);
  if (original && !image.value) image.createEl("option", { value: original, text: original }).selected = true;
  const upload = d.form.createEl("input", {
    type: "file",
    attr: { accept: ".png,.svg,.jpg,.jpeg,.webp,.gif,.bmp,.avif", "aria-label": label2 }
  });
  upload.onchange = () => {
    if (upload.files?.length) image.value = "";
  };
  image.onchange = () => {
    upload.value = "";
  };
  return async () => {
    const file = upload.files?.[0];
    if (!file) return image.value;
    if (!imageType.test(file.name)) throw Error("\u0412\u044B\u0431\u0435\u0440\u0438\u0442\u0435 \u0438\u0437\u043E\u0431\u0440\u0430\u0436\u0435\u043D\u0438\u0435 \u043A\u0430\u0440\u0442\u044B");
    const vault = p.app.vault;
    if (!vault.getAbstractFileByPath("\u041A\u0430\u0440\u0442\u044B")) await vault.createFolder("\u041A\u0430\u0440\u0442\u044B");
    let path2 = "\u041A\u0430\u0440\u0442\u044B/" + file.name;
    if (vault.getAbstractFileByPath(path2)) path2 = "\u041A\u0430\u0440\u0442\u044B/" + crypto.randomUUID().slice(0, 8) + "-" + file.name;
    await vault.createBinary(path2, await file.arrayBuffer());
    return path2;
  };
}
function floorSource(p, d, map, label2 = "\u0421\u043E\u0437\u0434\u0430\u0442\u044C \u043D\u043E\u0432\u044B\u0439 \u043F\u043B\u0430\u043D") {
  const available = p.data.maps.filter((m) => m !== map && !houseOf(p.data, m) && !m.houses?.length);
  if (!available.length) return;
  const choices2 = available.map((m) => [m.id, m.name]);
  const pick = d.pick("\u0412\u0437\u044F\u0442\u044C \u0433\u043E\u0442\u043E\u0432\u0443\u044E \u043A\u0430\u0440\u0442\u0443", [["", label2], ...choices2]);
  const offset = d.form.children.length;
  return {
    selected: () => available.find((m) => m.id === pick.value),
    bindFields() {
      const fields = Array.from(d.form.children).slice(offset);
      pick.onchange = () => fields.forEach((field4) => field4.toggleClass("ga-hidden-floor", !!pick.value));
    }
  };
}
function editHouse(p, map, point, existing) {
  const d = new Dialog(p.app, existing ? "\u041D\u0430\u0441\u0442\u0440\u043E\u0438\u0442\u044C \u0437\u0434\u0430\u043D\u0438\u0435" : "\u041D\u043E\u0432\u043E\u0435 \u0437\u0434\u0430\u043D\u0438\u0435");
  d.modalEl.addClass("ga-house-dialog");
  const name = d.input("\u041D\u0430\u0437\u0432\u0430\u043D\u0438\u0435", existing?.name, "\u0420\u0430\u0442\u0443\u0448\u0430");
  const width = d.input("\u0428\u0438\u0440\u0438\u043D\u0430 \u0437\u0434\u0430\u043D\u0438\u044F, \u043C", String(existing?.widthM ?? 12));
  const zoom = d.input("\u0412\u0445\u043E\u0434 \u043F\u0440\u0438 \u043F\u0440\u0438\u0431\u043B\u0438\u0436\u0435\u043D\u0438\u0438 \xD7", String(existing?.zoom ?? 3));
  const outside = imageField(p, d, "\u0412\u0438\u0434 \u0441\u043D\u0430\u0440\u0443\u0436\u0438 \xB7 \u043D\u0435\u043E\u0431\u044F\u0437\u0430\u0442\u0435\u043B\u044C\u043D\u043E", existing?.outside);
  const floors = existing ? floorList(p.data, existing) : [];
  const first = floors.length ? d.pick(
    "\u042D\u0442\u0430\u0436 \u043F\u0440\u0438 \u0432\u0445\u043E\u0434\u0435",
    floors.map((f) => [f.id, f.name]),
    existing?.entry ?? floors[0].id
  ) : null;
  const source = !floors.length ? floorSource(p, d, map, "\u0421\u043E\u0437\u0434\u0430\u0442\u044C \u043D\u043E\u0432\u044B\u0439 \u043F\u043B\u0430\u043D \u0438\u043B\u0438 \u0434\u043E\u0431\u0430\u0432\u0438\u0442\u044C \u043F\u043E\u0437\u0436\u0435") : null;
  const interior = !floors.length ? imageField(p, d, "\u041F\u043B\u0430\u043D \u043F\u0435\u0440\u0432\u043E\u0433\u043E \u044D\u0442\u0430\u0436\u0430 \xB7 \u043D\u0435\u043E\u0431\u044F\u0437\u0430\u0442\u0435\u043B\u044C\u043D\u043E") : null;
  const floorName = interior ? d.input("\u041D\u0430\u0437\u0432\u0430\u043D\u0438\u0435 \u044D\u0442\u0430\u0436\u0430", "\u042D\u0442\u0430\u0436 1") : null;
  source?.bindFields();
  d.help(
    "\u0411\u0435\u0437 \u0432\u043D\u0435\u0448\u043D\u0435\u0439 \u043A\u0430\u0440\u0442\u0438\u043D\u043A\u0438 \u043F\u043E\u044F\u0432\u0438\u0442\u0441\u044F \u0437\u043D\u0430\u0447\u043E\u043A \u0434\u043E\u043C\u0430. \u041F\u0440\u0438\u0431\u043B\u0438\u0436\u0430\u0439\u0442\u0435 \u043A\u0430\u0440\u0442\u0443 \u043D\u0430\u0434 \u0437\u0434\u0430\u043D\u0438\u0435\u043C \u0434\u043B\u044F \u0432\u0445\u043E\u0434\u0430. \u0423\u043A\u0430\u0436\u0438\u0442\u0435 0, \u0447\u0442\u043E\u0431\u044B \u0432\u0445\u043E\u0434\u0438\u0442\u044C \u0442\u043E\u043B\u044C\u043A\u043E \u043F\u043E \u043A\u043B\u0438\u043A\u0443. \u0414\u043E\u043F\u043E\u043B\u043D\u0438\u0442\u0435\u043B\u044C\u043D\u044B\u0435 \u044D\u0442\u0430\u0436\u0438 \u0434\u043E\u0441\u0442\u0443\u043F\u043D\u044B \u0432\u043D\u0443\u0442\u0440\u0438."
  );
  if (existing)
    button(d.form, "\u0423\u0431\u0440\u0430\u0442\u044C \u0437\u0434\u0430\u043D\u0438\u0435", "trash-2", () => {
      confirmAction(p.app, "\u0423\u0431\u0440\u0430\u0442\u044C \u0437\u0434\u0430\u043D\u0438\u0435? \u041F\u043B\u0430\u043D\u044B \u0435\u0433\u043E \u044D\u0442\u0430\u0436\u0435\u0439 \u043E\u0441\u0442\u0430\u043D\u0443\u0442\u0441\u044F \u043E\u0442\u0434\u0435\u043B\u044C\u043D\u044B\u043C\u0438 \u043A\u0430\u0440\u0442\u0430\u043C\u0438.", () => {
        map.houses = map.houses?.filter((h) => h !== existing);
        for (const m of floors) m.building = crypto.randomUUID();
        d.close();
        p.refresh();
      });
    });
  d.submit(existing ? "\u0421\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C" : "\u0414\u043E\u0431\u0430\u0432\u0438\u0442\u044C \u0437\u0434\u0430\u043D\u0438\u0435", async () => {
    if (!name.value.trim()) throw Error("\u0423\u043A\u0430\u0436\u0438\u0442\u0435 \u043D\u0430\u0437\u0432\u0430\u043D\u0438\u0435 \u0434\u043E\u043C\u0430");
    const widthM = asNumber(width, 0.1, 1e7, false), threshold = asNumber(zoom, 0, 25e3, false);
    if (threshold > 0 && threshold < 1) throw Error("\u0414\u043B\u044F \u0430\u0432\u0442\u043E\u043C\u0430\u0442\u0438\u0447\u0435\u0441\u043A\u043E\u0433\u043E \u0432\u0445\u043E\u0434\u0430 \u0432\u044B\u0431\u0435\u0440\u0438\u0442\u0435 \u043C\u0430\u0441\u0448\u0442\u0430\u0431 \u043E\u0442 1");
    const linked = source?.selected();
    const image = linked ? "" : await interior?.();
    const house = existing ?? {
      id: crypto.randomUUID(),
      point,
      name: "",
      outside: "",
      zoom: 0,
      widthM
    };
    Object.assign(house, { name: name.value.trim(), widthM, zoom: threshold, outside: await outside() });
    if (!existing) (map.houses ??= []).push(house);
    if (linked) {
      linked.building = house.id;
      house.entry = linked.id;
    } else if (image) {
      const id = crypto.randomUUID();
      p.data.maps.push({
        id,
        name: floorName?.value.trim() || "\u042D\u0442\u0430\u0436 1",
        building: house.id,
        image,
        widthKm: widthM / 1e3,
        actors: [],
        pins: []
      });
      house.entry = id;
    } else if (first) house.entry = first.value;
    p.refresh();
  });
}
function transfer(p, source, target, actors, at, go) {
  if (!actors.length) return void new import_obsidian8.Notice("\u0412\u044B\u0434\u0435\u043B\u0438\u0442\u0435 \u0436\u0435\u0442\u043E\u043D\u044B");
  const d = new Dialog(p.app, "\u041F\u0435\u0440\u0435\u0439\u0442\u0438 \xB7 " + target.name);
  d.help(actors.map((a) => a.name).join(", "));
  d.help(
    "\u0416\u0435\u0442\u043E\u043D\u044B \u043F\u0435\u0440\u0435\u0439\u0434\u0443\u0442 \u043D\u0430 \u0434\u0440\u0443\u0433\u0443\u044E \u043A\u0430\u0440\u0442\u0443 \u0441\u043E \u0441\u0432\u043E\u0438\u043C\u0438 HP, FP \u0438 \u0441\u043E\u0441\u0442\u043E\u044F\u043D\u0438\u044F\u043C\u0438. \u0418\u0445 \u043F\u0440\u0435\u0436\u043D\u0438\u0435 \u043C\u0430\u0440\u0448\u0440\u0443\u0442\u044B \u0431\u0443\u0434\u0443\u0442 \u0441\u043D\u044F\u0442\u044B. \u041F\u0435\u0440\u0435\u043C\u043E\u0442\u043A\u0430 \u0432\u0440\u0435\u043C\u0435\u043D\u0438 \u043D\u0435 \u043E\u0442\u043C\u0435\u043D\u044F\u0435\u0442 \u043F\u0435\u0440\u0435\u0445\u043E\u0434 \u043C\u0435\u0436\u0434\u0443 \u043A\u0430\u0440\u0442\u0430\u043C\u0438."
  );
  d.submit("\u041F\u0435\u0440\u0435\u0432\u0435\u0441\u0442\u0438 \u0438 \u043E\u0442\u043A\u0440\u044B\u0442\u044C", () => {
    if (actors.some((a) => !source.actors.includes(a))) throw Error("\u0421\u043E\u0441\u0442\u0430\u0432 \u0433\u0440\u0443\u043F\u043F\u044B \u0438\u0437\u043C\u0435\u043D\u0438\u043B\u0441\u044F");
    const cols = Math.ceil(Math.sqrt(actors.length));
    const dx = Math.min(1 / (target.widthKm * 1e3), 0.7 / cols), dy = Math.min(dx * (target.aspect ?? 1), 0.7 / cols);
    const rows = Math.ceil(actors.length / cols);
    const x = Math.max(0, Math.min(1 - dx * (cols - 1), at.x - (cols - 1) * dx / 2));
    const y = Math.max(0, Math.min(1 - dy * (rows - 1), at.y - (rows - 1) * dy / 2));
    source.actors = source.actors.filter((a) => !actors.includes(a));
    actors.forEach((a, i) => {
      a.origin = { x: x + i % cols * dx, y: y + Math.floor(i / cols) * dy };
      a.legs = [];
      target.actors.push(a);
    });
    go();
  });
}

// src/tactics.ts
var import_obsidian9 = require("obsidian");
var Tactics = class {
  constructor(p, redraw, selectActor) {
    this.p = p;
    this.redraw = redraw;
    this.selectActor = selectActor;
  }
  p;
  redraw;
  selectActor;
  tool = "hand";
  points = [];
  cursor;
  measurement;
  angle = 120;
  overlay;
  scale;
  guide;
  buttons = /* @__PURE__ */ new Map();
  battle = false;
  scene;
  frame;
  showMask = false;
  drag;
  last;
  get masking() {
    return this.tool === "hide" || this.tool === "reveal";
  }
  pick(tool) {
    this.tool = tool;
    this.points = [];
    this.cursor = void 0;
    this.updateGuide();
    this.redraw();
  }
  updateGuide() {
    this.guide.empty();
    for (const [key, b] of this.buttons) b.setAttribute("aria-pressed", String(key === this.tool));
    this.overlay.parentElement?.toggleClass("ga-measuring", this.tool !== "hand");
    if (this.masking) {
      this.guide.createSpan({
        text: (this.tool === "hide" ? "\u0421\u043A\u0440\u044B\u0442\u044C" : "\u041E\u0442\u043A\u0440\u044B\u0442\u044C") + " \xB7 \u0442\u043E\u0447\u0435\u043A " + this.points.length
      });
      button(
        this.guide,
        "\u0423\u0431\u0440\u0430\u0442\u044C \u0442\u043E\u0447\u043A\u0443",
        "undo-2",
        () => {
          this.points.pop();
          this.updateGuide();
          this.redraw();
        },
        true
      );
      button(this.guide, "\u0417\u0430\u043C\u043A\u043D\u0443\u0442\u044C", "check", () => this.finish()).disabled = this.points.length < 3;
    } else if (this.tool !== "hand") {
      this.guide.createSpan({ text: "\u041F\u0440\u043E\u0442\u044F\u043D\u0438\u0442\u0435 \u043E\u0442 \u0446\u0435\u043D\u0442\u0440\u0430 \u0438\u043B\u0438 \u0436\u0435\u0442\u043E\u043D\u0430" });
      if (this.tool === "cone") {
        const angle = select(
          this.guide,
          [30, 60, 90, 120, 180, 240, 270].map((n) => [String(n), n + "\xB0"]),
          String(this.angle)
        );
        angle.onchange = () => {
          this.angle = +angle.value;
          if (this.measurement) this.measurement.angle = this.angle;
          this.redraw();
        };
      }
    }
    if (this.measurement && this.tool === "hand") {
      this.guide.createSpan({
        text: this.measurement.kind === "ruler" ? "\u041B\u0438\u043D\u0435\u0439\u043A\u0430" : this.measurement.kind === "cone" ? "\u0414\u0443\u0433\u0430 \u043E\u0431\u0437\u043E\u0440\u0430" : "\u0420\u0430\u0434\u0438\u0443\u0441"
      });
    }
    const mark = this.measurement;
    if (mark && mark.kind !== "ruler" && this.tool === "hand" && this.frame && this.scene) {
      const aspect = this.frame.width / this.frame.height, km = this.scene.widthKm;
      const radius = metres(mark.from, mark.to, km, aspect);
      const input = this.guide.createEl("input", {
        value: String(+radius.toFixed(2)),
        attr: { "aria-label": "\u0422\u043E\u0447\u043D\u044B\u0439 \u0440\u0430\u0434\u0438\u0443\u0441 \u0432 \u043C\u0435\u0442\u0440\u0430\u0445" }
      });
      input.type = "number";
      input.step = "any";
      input.min = "0";
      this.guide.createSpan({ text: "\u043C" });
      input.onchange = () => {
        if (!input.value || !input.checkValidity() || !Number.isFinite(+input.value)) return;
        const angle = Math.atan2((mark.to.y - mark.from.y) / aspect, mark.to.x - mark.from.x);
        const length = +input.value / (km * 1e3);
        mark.to = {
          x: mark.from.x + Math.cos(angle) * length,
          y: mark.from.y + Math.sin(angle) * length * aspect
        };
        this.redraw();
      };
      input.onkeydown = (e) => {
        if (e.key === "Enter") input.blur();
      };
    }
    if (this.tool !== "hand" || this.measurement)
      button(
        this.guide,
        "\u041E\u0447\u0438\u0441\u0442\u0438\u0442\u044C \xB7 Esc",
        "x",
        () => {
          this.measurement = void 0;
          this.pick("hand");
        },
        true
      );
  }
  commitMask(reveal, points) {
    const sight = this.scene.sight ??= {};
    (sight.mask ??= []).push({ reveal, points });
    this.showMask = true;
    this.p.save();
    this.pick("hand");
  }
  finish() {
    if (this.points.length < 3) return void new import_obsidian9.Notice("\u041E\u0442\u043C\u0435\u0442\u044C\u0442\u0435 \u0445\u043E\u0442\u044F \u0431\u044B \u0442\u0440\u0438 \u0442\u043E\u0447\u043A\u0438");
    this.commitMask(this.tool === "reveal", this.points);
  }
  audienceMenu(b) {
    const menu = new import_obsidian9.Menu();
    const action2 = (title, icon2, fn) => menu.addItem((i) => i.setTitle(title).setIcon(icon2).onClick(fn));
    if (audience(this.p).length)
      action2("\u0417\u0430\u043A\u0440\u044B\u0442\u044C \u043E\u043A\u043D\u043E \u0438\u0433\u0440\u043E\u043A\u043E\u0432", "monitor-off", () => {
        for (const leaf of audience(this.p)) leaf.detach();
        this.redraw();
      });
    else
      action2(
        "\u041E\u043A\u043D\u043E \u0438\u0433\u0440\u043E\u043A\u043E\u0432",
        "monitor",
        asyncAction(async () => {
          await showAudience(this.p);
          this.redraw();
          if (!this.scene?.sight?.mask?.length)
            new import_obsidian9.Notice("\u041A\u0430\u0440\u0442\u0430 \u0437\u0430\u043A\u0440\u044B\u0442\u0430. \u041E\u0442\u043A\u0440\u043E\u0439\u0442\u0435 \u043E\u0431\u043B\u0430\u0441\u0442\u044C \u0447\u0435\u0440\u0435\u0437 \u043C\u0435\u043D\u044E \xAB\u0418\u0433\u0440\u043E\u043A\u0438\xBB.");
        })
      );
    menu.addSeparator();
    action2("\u041E\u0442\u043A\u0440\u044B\u0442\u044C \u043E\u0431\u043B\u0430\u0441\u0442\u044C", "scan", () => this.pick("reveal"));
    action2("\u0421\u043A\u0440\u044B\u0442\u044C \u043E\u0431\u043B\u0430\u0441\u0442\u044C", "scan-line", () => this.pick("hide"));
    action2("\u041E\u0442\u043A\u0440\u044B\u0442\u044C \u0432\u0441\u044E \u043A\u0430\u0440\u0442\u0443", "eye", () => {
      const d = new Dialog(this.p.app, "\u041E\u0442\u043A\u0440\u044B\u0442\u044C \u043A\u0430\u0440\u0442\u0443 \u0446\u0435\u043B\u0438\u043A\u043E\u043C?");
      d.help(
        "\u0418\u0433\u0440\u043E\u043A\u0438 \u0443\u0432\u0438\u0434\u044F\u0442 \u0432\u0441\u0435 \u043A\u043E\u043C\u043D\u0430\u0442\u044B \u0438 \u0432\u0441\u0435 \u0436\u0435\u0442\u043E\u043D\u044B, \u043A\u0440\u043E\u043C\u0435 \u043E\u0442\u043C\u0435\u0447\u0435\u043D\u043D\u044B\u0445 \u043A\u0430\u043A \u0441\u043A\u0440\u044B\u0442\u044B\u0435. \u041C\u0435\u0442\u043A\u0438 \u0432\u0438\u0434\u043D\u044B \u0442\u043E\u043B\u044C\u043A\u043E \u0441 \u0440\u0430\u0437\u0440\u0435\u0448\u0435\u043D\u0438\u044F \u043C\u0430\u0441\u0442\u0435\u0440\u0430."
      );
      d.submit("\u041E\u0442\u043A\u0440\u044B\u0442\u044C", () => this.commitMask(true, whole));
    });
    action2("\u0417\u0430\u043A\u0440\u044B\u0442\u044C \u0432\u0441\u044E \u043A\u0430\u0440\u0442\u0443", "eye-off", () => this.commitMask(false, whole));
    if (this.scene?.sight?.mask?.length)
      action2("\u041E\u0442\u043C\u0435\u043D\u0438\u0442\u044C \u043F\u043E\u0441\u043B\u0435\u0434\u043D\u0435\u0435 \u0438\u0437\u043C\u0435\u043D\u0435\u043D\u0438\u0435", "undo-2", () => {
        this.scene?.sight?.mask?.pop();
        this.p.save();
        this.pick("hand");
      });
    action2(this.showMask ? "\u0423\u0431\u0440\u0430\u0442\u044C \u043C\u0430\u0441\u043A\u0443 \u0443 \u043C\u0430\u0441\u0442\u0435\u0440\u0430" : "\u041F\u043E\u043A\u0430\u0437\u0430\u0442\u044C \u043C\u0430\u0441\u043A\u0443 \u0443 \u043C\u0430\u0441\u0442\u0435\u0440\u0430", "contrast", () => {
      this.showMask = !this.showMask;
      this.redraw();
    });
    const rect = b.getBoundingClientRect();
    menu.showAtPosition({ x: rect.left, y: rect.bottom });
  }
  mount(stage, bar, map, battle) {
    if (map !== this.scene) {
      this.measurement = void 0;
      this.last = void 0;
      this.showMask = false;
    }
    this.frame = void 0;
    this.scene = map;
    this.battle = battle;
    this.tool = "hand";
    this.points = [];
    this.drag = void 0;
    this.buttons.clear();
    const players = button(bar, "\u0418\u0433\u0440\u043E\u043A\u0438", "monitor", () => this.audienceMenu(players));
    this.overlay = stage.createEl("canvas", { cls: "ga-overlay" });
    const bar2 = stage.createDiv({ cls: "ga-instruments" });
    const tool = (id, name, icon2) => {
      const b = button(bar2, name, icon2, () => this.pick(this.tool === id ? "hand" : id), true);
      this.buttons.set(id, b);
    };
    tool("hand", "\u0412\u044B\u0431\u043E\u0440 \u0438 \u043F\u0435\u0440\u0435\u0442\u0430\u0441\u043A\u0438\u0432\u0430\u043D\u0438\u0435", "hand");
    tool("ruler", "\u041B\u0438\u043D\u0435\u0439\u043A\u0430", "ruler");
    tool("radius", "\u0420\u0430\u0434\u0438\u0443\u0441", "circle-dashed");
    tool("cone", "\u0414\u0443\u0433\u0430 \u043E\u0431\u0437\u043E\u0440\u0430", "scan-eye");
    const sight = map.sight ??= {};
    const hex = button(
      bar2,
      "\u041C\u0435\u0442\u0440\u043E\u0432\u044B\u0435 \u0433\u0435\u043A\u0441\u044B",
      "hexagon",
      () => {
        sight.grid = !(sight.grid ?? battle);
        hex.setAttribute("aria-pressed", String(sight.grid));
        this.p.save();
        this.redraw();
      },
      true
    );
    hex.setAttribute("aria-pressed", String(sight.grid ?? battle));
    const magnet = button(
      bar2,
      "\u041F\u0440\u0438\u0432\u044F\u0437\u043A\u0430 \u043A \u0433\u0435\u043A\u0441\u0430\u043C 1 \u043C",
      "magnet",
      () => {
        sight.snap = !sight.snap;
        magnet.setAttribute("aria-pressed", String(!!sight.snap));
        this.p.save();
      },
      true
    );
    magnet.setAttribute("aria-pressed", String(!!sight.snap));
    this.scale = bar2.createSpan();
    this.guide = stage.createDiv({ cls: "ga-guide" });
    this.updateGuide();
    stage.tabIndex = 0;
    stage.onkeydown = (e) => {
      if (e.key === "Escape") {
        this.measurement = void 0;
        this.pick("hand");
      }
      if (this.masking && e.key === "Enter") {
        e.preventDefault();
        this.finish();
      }
    };
    stage.addEventListener(
      "pointerdown",
      (e) => {
        if (e.button !== 0 || this.tool === "hand" || e.target.closest(".ga-tools,.ga-instruments,.ga-floors,.ga-guide") || !this.frame)
          return;
        e.preventDefault();
        e.stopPropagation();
        stage.focus({ preventScroll: true });
        const at = this.coords(e);
        if (this.masking) {
          if (this.points.length >= 3 && metres(at, this.points[0], map.widthKm, this.frame.width / this.frame.height) * this.frame.width / (map.widthKm * 1e3) < 9)
            return this.finish();
          this.points.push(at);
          this.updateGuide();
          this.redraw();
          return;
        }
        const token = e.target.closest(".ga-token");
        const a = map.actors.find((a2) => a2.id === token?.dataset.actor);
        this.measurement = {
          kind: this.tool,
          from: a ? position(a, this.p.data.minute) : at,
          to: at,
          angle: this.angle,
          actor: a?.id
        };
        stage.setPointerCapture(e.pointerId);
        const update = (ev) => {
          if (this.measurement) this.measurement.to = this.coords(ev);
          this.redraw();
        };
        stage.onpointermove = update;
        stage.onpointerup = (ev) => {
          update(ev);
          this.pick("hand");
        };
        stage.onlostpointercapture = () => {
          stage.onpointermove = stage.onpointerup = null;
        };
      },
      true
    );
    stage.addEventListener("pointermove", (e) => {
      if (!this.masking || !this.frame) return;
      this.cursor = this.coords(e);
      this.redraw();
    });
    stage.addEventListener(
      "contextmenu",
      (e) => {
        if (this.tool === "hand") return;
        e.preventDefault();
        e.stopPropagation();
        if (this.masking && this.points.length >= 3) this.finish();
        else this.pick("hand");
      },
      true
    );
  }
  coords(e) {
    const rect = this.overlay.getBoundingClientRect(), f = this.frame;
    return {
      x: clamp((e.clientX - rect.left - f.left) / f.width, 0, 1),
      y: clamp((e.clientY - rect.top - f.top) / f.height, 0, 1)
    };
  }
  draw(f, camera) {
    const firstFrame = !this.frame;
    this.frame = f;
    if (firstFrame && this.measurement) this.updateGuide();
    const map = this.scene;
    const w = this.overlay.clientWidth, h = this.overlay.clientHeight;
    const ctx = canvasContext(this.overlay, w, h);
    if (this.masking || this.showMask) fog(ctx, f, map.sight?.mask ?? [], 0.56);
    const enabled = map.sight?.grid ?? this.battle;
    this.scale.setText(enabled ? lengthLabel(grid(ctx, f, map)) : "");
    if (this.measurement) {
      const mark = this.measurement;
      const a = map.actors.find((a2) => a2.id === mark.actor);
      if (a && mark.kind !== "ruler" && this.tool === "hand") {
        const origin = this.preview(a) ?? position(a, this.p.data.minute);
        measure(ctx, f, map, {
          ...mark,
          from: origin,
          to: { x: origin.x + mark.to.x - mark.from.x, y: origin.y + mark.to.y - mark.from.y }
        });
      } else measure(ctx, f, map, mark);
    }
    if (this.masking)
      draft(ctx, f, this.cursor ? [...this.points, this.cursor] : this.points, this.tool === "reveal");
    if (this.drag) {
      const i = this.drag.group.indexOf(this.drag.actor);
      measure(ctx, f, map, { kind: "ruler", from: this.drag.starts[i], to: this.drag.to[i] });
    }
    syncAudience(this.p, map, camera);
  }
  preview(a) {
    if (this.drag) return this.drag.to[this.drag.group.indexOf(a)];
  }
  get canUndo() {
    return !!this.last && this.last.group.every(
      (a, i) => this.scene?.actors.includes(a) && JSON.stringify(a.legs) === JSON.stringify(this.last.saved[i])
    );
  }
  undo() {
    if (!this.canUndo) return;
    this.last.group.forEach((a, i) => a.legs = this.last.legs[i]);
    this.last = void 0;
    this.p.save();
    this.redraw();
  }
  draggable(el, a, selected) {
    el.dataset.actor = a.id;
    el.ondragstart = (e) => e.preventDefault();
    let suppress = false;
    el.addEventListener(
      "click",
      (e) => {
        if (suppress) {
          e.stopImmediatePropagation();
          e.preventDefault();
          suppress = false;
        }
      },
      true
    );
    el.onpointerdown = (e) => {
      if (e.button !== 0 || this.tool !== "hand" || !this.frame) return;
      e.stopPropagation();
      suppress = false;
      const map = this.scene, minute = this.p.data.minute, f = this.frame;
      const group = selected.has(a.id) ? map.actors.filter((v) => selected.has(v.id)) : [a];
      const starts = group.map((actor) => position(actor, minute));
      const first = starts[group.indexOf(a)];
      el.setPointerCapture(e.pointerId);
      const update = (ev) => {
        const x = ev.clientX - e.clientX, y = ev.clientY - e.clientY;
        if (!suppress && Math.hypot(x, y) < 4) return;
        if (!suppress && !selected.has(a.id)) this.selectActor(a);
        suppress = true;
        const pt = { x: first.x + x / f.width, y: first.y + y / f.height };
        const destination = map.sight?.snap && !ev.altKey ? snap(pt, map.widthKm, f.width / f.height) : pt;
        const delta = groupDelta(starts, { x: destination.x - first.x, y: destination.y - first.y });
        const to = starts.map((p) => ({ x: p.x + delta.x, y: p.y + delta.y }));
        this.drag = { group, minute, actor: a, starts, to };
        this.redraw();
      };
      el.onpointermove = update;
      el.onpointerup = (ev) => {
        update(ev);
        const pending = this.drag;
        this.drag = void 0;
        if (!pending) return;
        if (pending.to.every((pt, i) => pt.x === starts[i].x && pt.y === starts[i].y)) {
          this.redraw();
          return;
        }
        const apply = () => {
          const legs = structuredClone(group.map((v) => v.legs));
          group.forEach((v, i) => relocate(v, minute, pending.to[i]));
          this.last = { group, legs, saved: structuredClone(group.map((v) => v.legs)) };
          this.p.save();
          this.redraw();
        };
        if (group.some((v) => v.legs.some((l) => l.end > minute))) {
          this.redraw();
          const d = new Dialog(this.p.app, "\u0418\u0437\u043C\u0435\u043D\u0438\u0442\u044C \u043F\u043E\u0437\u0438\u0446\u0438\u044E \u0441\u0435\u0439\u0447\u0430\u0441?");
          d.help(
            "\u0411\u0443\u0434\u0443\u0449\u0438\u0435 \u0443\u0447\u0430\u0441\u0442\u043A\u0438 \u043C\u0430\u0440\u0448\u0440\u0443\u0442\u043E\u0432 \u0432\u044B\u0434\u0435\u043B\u0435\u043D\u043D\u044B\u0445 \u0436\u0435\u0442\u043E\u043D\u043E\u0432 \u0431\u0443\u0434\u0443\u0442 \u043E\u0442\u043C\u0435\u043D\u0435\u043D\u044B. \u0423\u0436\u0435 \u043F\u0440\u043E\u0439\u0434\u0435\u043D\u043D\u044B\u0439 \u043F\u0443\u0442\u044C \u0441\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u0441\u044F."
          );
          d.submit("\u041F\u0435\u0440\u0435\u0441\u0442\u0430\u0432\u0438\u0442\u044C", apply);
        } else apply();
      };
      el.onlostpointercapture = () => {
        el.onpointermove = el.onpointerup = null;
        if (this.drag) {
          this.drag = void 0;
          this.redraw();
        }
      };
    };
  }
};

// src/atlas.ts
var import_obsidian12 = require("obsidian");

// src/colors.ts
var palette = ["#e56565", "#ea904b", "#d8ac3f", "#7eaf55", "#2fb39b", "#5098e5", "#9877dc", "#da74a5"];
function tint(element, value) {
  if (!value || !/^#[0-9a-f]{6}$/i.test(value)) return;
  element.addClass("ga-tinted");
  element.style.setProperty("--folder-ink", value);
}
function colorPicker(dialog, current = "") {
  const box = dialog.form.createDiv({ cls: "ga-palette" });
  box.createSpan({ text: "\u0426\u0432\u0435\u0442 \u043F\u0430\u043F\u043A\u0438" });
  const swatches = box.createDiv();
  const clear = button(swatches, "\u0411\u0435\u0437 \u0446\u0432\u0435\u0442\u0430", "ban", () => apply(""), true);
  const chips = palette.map((color, i) => {
    const chip = button(
      swatches,
      ["\u041A\u0440\u0430\u0441\u043D\u044B\u0439", "\u041E\u0440\u0430\u043D\u0436\u0435\u0432\u044B\u0439", "\u0417\u043E\u043B\u043E\u0442\u043E\u0439", "\u0417\u0435\u043B\u0451\u043D\u044B\u0439", "\u0411\u0438\u0440\u044E\u0437\u043E\u0432\u044B\u0439", "\u0421\u0438\u043D\u0438\u0439", "\u0424\u0438\u043E\u043B\u0435\u0442\u043E\u0432\u044B\u0439", "\u0420\u043E\u0437\u043E\u0432\u044B\u0439"][i],
      "",
      () => apply(color),
      true
    );
    chip.style.setProperty("--swatch", color);
    chip.addClass("ga-swatch");
    return chip;
  });
  const custom = swatches.createEl("input", {
    type: "color",
    attr: { title: "\u0421\u0432\u043E\u0439 \u0446\u0432\u0435\u0442", "aria-label": "\u0421\u0432\u043E\u0439 \u0446\u0432\u0435\u0442" }
  });
  custom.value = current || palette[4];
  custom.oninput = () => apply(custom.value);
  custom.onchange = custom.oninput;
  function apply(value) {
    current = value;
    clear.setAttribute("aria-pressed", String(!value));
    chips.forEach((c, i) => c.setAttribute("aria-pressed", String(palette[i] === value)));
    if (value) custom.value = value;
    box.style.setProperty("--swatch", value || "transparent");
  }
  apply(current);
  return () => current;
}

// src/folder-ui.ts
function folderControls(app, s, key, head, commit, query = "") {
  const tree = s.organization?.[key] ?? { folders: [], slots: [] };
  const choices2 = (exclude = "") => [
    ["", "\u0411\u0435\u0437 \u043F\u0430\u043F\u043A\u0438"],
    ...tree.folders.flatMap((f) => {
      const path2 = pathTo(tree, f.id, exclude);
      return path2 ? [[f.id, path2.join(" / ")]] : [];
    })
  ];
  function edit(parent = "", folder) {
    const d = new Dialog(app, folder ? "\u0418\u0437\u043C\u0435\u043D\u0438\u0442\u044C \u043F\u0430\u043F\u043A\u0443" : "\u041D\u043E\u0432\u0430\u044F \u043F\u0430\u043F\u043A\u0430 \xB7 " + key);
    const name = d.input("\u041D\u0430\u0437\u0432\u0430\u043D\u0438\u0435", folder?.name);
    const dest = d.pick("\u0420\u0430\u0441\u043F\u043E\u043B\u043E\u0436\u0435\u043D\u0438\u0435", choices2(folder?.id), parent);
    const color = colorPicker(d, folder?.color);
    if (folder)
      button(
        d.form,
        "\u0423\u0434\u0430\u043B\u0438\u0442\u044C \u043F\u0430\u043F\u043A\u0443",
        "trash-2",
        () => confirmAction(app, "\u0421\u043E\u0434\u0435\u0440\u0436\u0438\u043C\u043E\u0435 \xAB" + folder.name + "\xBB \u043F\u0435\u0440\u0435\u043C\u0435\u0441\u0442\u0438\u0442\u0441\u044F \u043D\u0430 \u0443\u0440\u043E\u0432\u0435\u043D\u044C \u0432\u044B\u0448\u0435.", () => {
          commit((t) => removeFolder(t, folder.id));
          d.close();
        })
      );
    d.submit(folder ? "\u0421\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C" : "\u0421\u043E\u0437\u0434\u0430\u0442\u044C", () => {
      const id = putFolder(structuredClone(tree), name.value, dest.value, folder?.id);
      commit((t) => {
        putFolder(t, name.value, dest.value, id);
        t.folders.find((f) => f.id === id).color = color() || void 0;
      });
    });
  }
  button(head, "\u041D\u043E\u0432\u0430\u044F \u043F\u0430\u043F\u043A\u0430", "folder-plus", () => edit(), head.hasClass("ga-section-head"));
  function move(row, i) {
    if (!tree.folders.length) return;
    const b = button(
      row,
      "\u041F\u0435\u0440\u0435\u043C\u0435\u0441\u0442\u0438\u0442\u044C \u0432 \u043F\u0430\u043F\u043A\u0443",
      "folder-input",
      () => {
        const d = new Dialog(app, "\u041F\u0435\u0440\u0435\u043C\u0435\u0441\u0442\u0438\u0442\u044C \xB7 " + key);
        const dest = d.pick("\u041F\u0430\u043F\u043A\u0430", choices2(), tree.slots[i] || "");
        d.submit(
          "\u041F\u0435\u0440\u0435\u043C\u0435\u0441\u0442\u0438\u0442\u044C",
          () => commit((t) => {
            t.slots[i] = dest.value;
          })
        );
      },
      true
    );
    b.addClass("ga-file-move");
    row.addClass("ga-movable");
    row.draggable = !row.closest(".ga-editor");
    row.ondragstart = (e) => {
      if (e.dataTransfer) e.dataTransfer.setData("text/x-gurps-row", nonce + ":" + i);
    };
  }
  const nonce = crypto.randomUUID();
  const target = (el, id) => {
    el.ondragover = (e) => {
      if (e.dataTransfer?.types.includes("text/x-gurps-row")) {
        e.preventDefault();
        el.addClass("ga-over");
      }
    };
    el.ondragleave = () => el.removeClass("ga-over");
    el.ondrop = (e) => {
      el.removeClass("ga-over");
      const [from, index] = (e.dataTransfer?.getData("text/x-gurps-row") ?? "").split(":");
      if (from !== nonce) return;
      e.preventDefault();
      commit((t) => {
        t.slots[+index] = id;
      });
    };
  };
  target(head, "");
  function draw(parent, count, row) {
    const bins = /* @__PURE__ */ new Map();
    const ids = new Set(tree.folders.map((f) => f.id));
    for (let i = 0; i < count; i++) {
      const id = ids.has(tree.slots[i]) ? tree.slots[i] : "";
      if (!bins.has(id)) bins.set(id, []);
      bins.get(id).push(i);
    }
    function branch(box, id, showAll) {
      let total = 0;
      for (const f of tree.folders.filter((v) => v.parent === id)) {
        const wrap = box.createDiv({ cls: "ga-folder" });
        const title = wrap.createDiv({ cls: "ga-folder-title" });
        tint(title, f.color);
        target(title, f.id);
        const closed = f.closed && !query;
        const fold = button(
          title,
          f.name,
          closed ? "chevron-right" : "chevron-down",
          () => commit((t) => {
            const item = t.folders.find((v) => v.id === f.id);
            item.closed = !item.closed;
          })
        );
        fold.setAttribute("aria-expanded", String(!closed));
        const inner = wrap.createDiv({ cls: "ga-branch" });
        const match = showAll || f.name.toLowerCase().includes(query);
        const size = branch(inner, f.id, match);
        if (query && !match && !size) {
          wrap.remove();
          continue;
        }
        total += size;
        inner.hidden = !!closed;
        title.createSpan({ text: String(size) });
        button(title, "\u0412\u043B\u043E\u0436\u0435\u043D\u043D\u0430\u044F \u043F\u0430\u043F\u043A\u0430", "folder-plus", () => edit(f.id), true);
        button(title, "\u041D\u0430\u0437\u0432\u0430\u043D\u0438\u0435, \u0446\u0432\u0435\u0442 \u0438 \u0440\u0430\u0441\u043F\u043E\u043B\u043E\u0436\u0435\u043D\u0438\u0435", "ellipsis", () => edit(f.parent, f), true);
      }
      for (const i of bins.get(id) ?? []) {
        const before = box.childElementCount;
        row(box, i, showAll);
        if (before < box.childElementCount) {
          const el = box.lastElementChild;
          move(el.querySelector(".ga-entry") ?? el, i);
          total++;
        }
      }
      return total;
    }
    branch(parent, "", false);
  }
  return draw;
}
function editorTree(app, sheet, key, parent, redraw) {
  const bar = parent.createDiv({ cls: "ga-folder-bar" });
  parent.prepend(bar);
  return () => {
    bar.empty();
    return folderControls(app, sheet, key, bar, (apply) => {
      apply(layout(sheet, key));
      redraw();
    });
  };
}

// src/editor.ts
var import_obsidian10 = require("obsidian");
function field3(parent, label2, value, set, hint = "") {
  const box = parent.createEl("label");
  if (label2) box.createSpan({ text: label2 });
  const input = box.createEl("input", {
    type: "text",
    value,
    placeholder: hint,
    attr: { "aria-label": label2 || hint }
  });
  input.oninput = () => set(input.value.trim());
  return input;
}
function lines(plugin, parent, items, label2, sheet, refresh) {
  const key = items === sheet.traits ? "\u0427\u0435\u0440\u0442\u044B" : "\u0421\u043D\u0430\u0440\u044F\u0436\u0435\u043D\u0438\u0435";
  const draw = editorTree(plugin.app, sheet, key, parent, () => {
    render();
    refresh();
  });
  const list = parent.createDiv({ cls: "ga-lines" });
  const render = () => {
    list.empty();
    draw()(list, items.length, (box, i) => {
      const value = items[i];
      const row = box.createDiv({ cls: "ga-line" });
      const enabled = row.createEl("input", {
        type: "checkbox",
        attr: { "aria-label": "\u0423\u0447\u0438\u0442\u044B\u0432\u0430\u0442\u044C \u043F\u0440\u0438 \u0440\u0430\u0441\u0447\u0451\u0442\u0435" }
      });
      enabled.checked = !value.startsWith(inactive);
      const update = (s) => {
        items[i] = (enabled.checked ? "" : inactive) + s;
      };
      const original = traitName(value);
      const input = field3(row, "", value.replace(/^\(выкл\.\) /, ""), update, label2);
      enabled.onchange = () => {
        update(input.value.trim());
        refresh();
      };
      input.onchange = () => {
        const next = traitName(items[i]);
        if (next && original && next !== original) {
          for (const effect2 of sheet.effects) if (effect2.source === original) effect2.source = next;
          render();
        }
        refresh();
      };
      button(
        row,
        "\u0423\u0431\u0440\u0430\u0442\u044C",
        "x",
        () => {
          const source = traitName(items[i]);
          items.splice(i, 1);
          dropIndex(sheet, key, i);
          if (!items.some((item) => traitName(item) === source)) {
            for (let j = sheet.effects.length - 1; j >= 0; j--)
              if (sheet.effects[j].source === source) {
                sheet.effects.splice(j, 1);
                dropIndex(sheet, "\u041C\u043E\u0434\u0438\u0444\u0438\u043A\u0430\u0442\u043E\u0440\u044B", j);
              }
          }
          render();
          refresh();
        },
        true
      );
    });
  };
  render();
  button(
    parent,
    "\u0411\u0438\u0431\u043B\u0438\u043E\u0442\u0435\u043A\u0430",
    "library",
    () => library(plugin, sheet, items === sheet.traits ? "\u0427\u0435\u0440\u0442\u044B" : "\u0421\u043D\u0430\u0440\u044F\u0436\u0435\u043D\u0438\u0435", () => {
      render();
      refresh();
    })
  );
  button(parent, "\u0414\u043E\u0431\u0430\u0432\u0438\u0442\u044C", "plus", () => {
    items.push("");
    render();
    list.lastElementChild?.querySelector("input[type=text]")?.focus();
  });
}
function effectsPanel(plugin, page, sheet, refresh) {
  page.empty();
  page.createDiv({
    cls: "ga-hint",
    text: "\u0418\u0441\u0442\u043E\u0447\u043D\u0438\u043A \u2192 \u043F\u0430\u0440\u0430\u043C\u0435\u0442\u0440 \u0438\u043B\u0438 \u043D\u0430\u0432\u044B\u043A \u2192 \u043F\u043E\u043F\u0440\u0430\u0432\u043A\u0430. \u0414\u043B\u044F \u043F\u043E\u0443\u0440\u043E\u0432\u043D\u0435\u0432\u043E\u0439 \u0447\u0435\u0440\u0442\u044B \u0443\u043A\u0430\u0436\u0438\u0442\u0435 \u0443\u0440\u043E\u0432\u0435\u043D\u044C \u0432 \u0435\u0451 \u043D\u0430\u0437\u0432\u0430\u043D\u0438\u0438, \u043D\u0430\u043F\u0440\u0438\u043C\u0435\u0440 \xAB\u0422\u0430\u043B\u0430\u043D\u0442 \xB7 \u0443\u0440. 2\xBB."
  });
  const sources = [...new Set([...sheet.traits, ...sheet.gear].filter(Boolean).map(traitName))];
  const targets = [...attributes, ...groups.flatMap((g) => sheet.lists[g].map((e) => e.name))];
  const options3 = (values, selected) => [.../* @__PURE__ */ new Set([selected, ...values])].map((v) => [v, v]);
  const draw = editorTree(
    plugin.app,
    sheet,
    "\u041C\u043E\u0434\u0438\u0444\u0438\u043A\u0430\u0442\u043E\u0440\u044B",
    page,
    () => effectsPanel(plugin, page, sheet, refresh)
  );
  draw()(page, sheet.effects.length, (box, index) => {
    const effect2 = sheet.effects[index];
    const row = box.createDiv({ cls: "ga-effect" });
    const source = select(row, options3(sources, effect2.source), effect2.source);
    const target = select(row, options3(targets, effect2.target), effect2.target);
    source.onchange = () => {
      effect2.source = source.value;
      refresh();
    };
    target.onchange = () => {
      effect2.target = target.value;
      refresh();
    };
    field3(row, "", String(effect2.amount), (v) => effect2.amount = Number(v.replace(",", ".")), "\xB1");
    const label2 = row.createEl("label", { cls: "ga-tick" });
    const per = label2.createEl("input", { type: "checkbox" });
    label2.createSpan({ text: "\u0417\u0430 \u0443\u0440." });
    per.checked = effect2.perLevel;
    per.onchange = () => {
      effect2.perLevel = per.checked;
      refresh();
    };
    button(
      row,
      "\u0423\u0431\u0440\u0430\u0442\u044C",
      "x",
      () => {
        sheet.effects.splice(index, 1);
        dropIndex(sheet, "\u041C\u043E\u0434\u0438\u0444\u0438\u043A\u0430\u0442\u043E\u0440\u044B", index);
        effectsPanel(plugin, page, sheet, refresh);
        refresh();
      },
      true
    );
  });
  button(page, "\u0414\u043E\u0431\u0430\u0432\u0438\u0442\u044C \u043C\u043E\u0434\u0438\u0444\u0438\u043A\u0430\u0442\u043E\u0440", "plus", () => {
    if (!sources.length) return void new import_obsidian10.Notice("\u0421\u043D\u0430\u0447\u0430\u043B\u0430 \u0434\u043E\u0431\u0430\u0432\u044C\u0442\u0435 \u0447\u0435\u0440\u0442\u0443 \u0438\u043B\u0438 \u043F\u0440\u0435\u0434\u043C\u0435\u0442");
    sheet.effects.push({ source: sources[0], target: "DX", amount: 1, perLevel: false });
    effectsPanel(plugin, page, sheet, refresh);
    refresh();
  });
}
function entries(plugin, parent, items, sheet, attack, refresh) {
  const group = groups.find((g) => sheet.lists[g] === items);
  const draw = editorTree(plugin.app, sheet, group, parent, () => {
    render();
    refresh();
  });
  const rows = parent.createDiv({ cls: "ga-lines" });
  const render = () => {
    rows.empty();
    draw()(rows, items.length, (box, i) => {
      const entry = items[i];
      const block = box.createDiv({ cls: "ga-skill" });
      const row = block.createDiv({ cls: "ga-line ga-entry" });
      const original = activeName(entry.name);
      const enabled = row.createEl("input", { type: "checkbox", attr: { "aria-label": "\u0423\u0447\u0438\u0442\u044B\u0432\u0430\u0442\u044C \u043D\u0430\u0432\u044B\u043A" } });
      enabled.checked = !entry.name.startsWith(inactive);
      const title = field3(
        row,
        "",
        original,
        (v) => entry.name = enabledName(v, enabled.checked),
        "\u041D\u0430\u0437\u0432\u0430\u043D\u0438\u0435"
      );
      enabled.onchange = () => {
        entry.name = enabledName(entry.name, enabled.checked);
        render();
        refresh();
      };
      title.onchange = () => {
        const next = activeName(entry.name);
        if (original && next && original !== next) {
          for (const e of sheet.effects) if (e.target === original) e.target = next;
          for (const g of groups)
            for (const other of sheet.lists[g]) {
              for (const d of other.defaults ?? []) if (d.name === original) d.name = next;
              if (other.value === "@" + original) other.value = "@" + next;
            }
          render();
          refresh();
        }
      };
      const level = row.createEl("strong", { cls: "ga-level" });
      const index = () => groups.flatMap((group2) => sheet.lists[group2]).indexOf(entry);
      level.dataset.group = group;
      level.dataset.index = String(i);
      button(
        row,
        "\u041F\u0440\u043E\u0432\u0435\u0440\u043A\u0430",
        "dices",
        () => {
          try {
            const sample2 = instantiate(sheet);
            plugin.dice(entry.name, +sample2.rolls[index()].value);
          } catch (e) {
            new import_obsidian10.Notice(String(e));
          }
        },
        true
      );
      button(
        row,
        "\u0423\u0431\u0440\u0430\u0442\u044C",
        "x",
        () => {
          items.splice(i, 1);
          dropIndex(sheet, group, i);
          render();
          refresh();
        },
        true
      );
      const settings = block.createDiv({ cls: "ga-line ga-settings" });
      const rule = training(entry.value);
      const mode = select(
        settings,
        [
          ["fixed", "\u0417\u043D\u0430\u0447\u0435\u043D\u0438\u0435"],
          ["trained", "\u0417\u0430 \u043E\u0447\u043A\u0438"],
          ["related", "\u041E\u0442 \u043D\u0430\u0432\u044B\u043A\u0430"]
        ],
        rule ? "trained" : entry.value.startsWith("@") ? "related" : "fixed"
      );
      mode.onchange = () => {
        entry.value = mode.value === "trained" ? "DX/A@2" : mode.value === "related" ? "@" + (sheet.lists.\u041D\u0430\u0432\u044B\u043A\u0438.find((r) => r !== entry)?.name ?? "") : "10";
        render();
        refresh();
      };
      if (rule) {
        const options3 = (values) => values.map((v) => [v, v]);
        const attr = select(settings, options3(["ST", "DX", "IQ", "HT", "WILL", "PER"]), rule.attribute);
        const difficulty = select(settings, options3(["E", "A", "H", "VH", "W"]), rule.difficulty);
        const set = () => {
          entry.value = attr.value + "/" + difficulty.value + "@" + points.value;
          refresh();
        };
        const points = field3(settings, "", String(rule.points), set, "\u041E\u0447\u043A\u0438");
        points.title = "\u0412\u043B\u043E\u0436\u0435\u043D\u043D\u044B\u0435 \u043E\u0447\u043A\u0438";
        attr.onchange = difficulty.onchange = set;
        settings.createSpan({ text: "\u043E\u0447\u043A." });
      } else {
        field3(
          settings,
          "",
          entry.value,
          (v) => entry.value = v,
          entry.value.startsWith("@") ? "@\u0410\u043A\u0440\u043E\u0431\u0430\u0442\u0438\u043A\u0430-2" : "12 \u0438\u043B\u0438 DX+1"
        );
      }
      if (attack || entry.damage) field3(settings, "", entry.damage, (v) => entry.damage = v, "\u0423\u0440\u043E\u043D");
      if (entry.defaults?.length)
        block.createDiv({
          cls: "ga-hint",
          text: "\u041F\u043E \u0443\u043C\u043E\u043B\u0447\u0430\u043D\u0438\u044E \u2014 " + entry.defaults.map((d) => d.name + (d.modifier >= 0 ? "+" : "") + d.modifier).join(", ")
        });
      const req = block.createDiv({ cls: "ga-tabs" });
      if (entry.requires) {
        req.createSpan({ cls: "ga-hint", text: "\u0422\u0440\u0435\u0431\u043E\u0432\u0430\u043D\u0438\u044F \u2014 " + requirementLabel(entry.requires) });
        button(
          req,
          "\u0423\u0431\u0440\u0430\u0442\u044C \u0442\u0440\u0435\u0431\u043E\u0432\u0430\u043D\u0438\u044F",
          "x",
          () => {
            delete entry.requires;
            render();
            refresh();
          },
          true
        );
      }
      button(
        req,
        "\u0414\u043E\u0431\u0430\u0432\u0438\u0442\u044C \u0442\u0440\u0435\u0431\u043E\u0432\u0430\u043D\u0438\u0435",
        "link",
        () => {
          const dialog = new Dialog(plugin.app, "\u0422\u0440\u0435\u0431\u043E\u0432\u0430\u043D\u0438\u0435 \xB7 " + entry.name);
          const options3 = [
            ...attributes,
            ...sheet.traits.map(traitName),
            ...groups.flatMap((g) => sheet.lists[g].filter((r) => r !== entry).map((r) => r.name))
          ];
          const choice = dialog.pick(
            "\u0425\u0430\u0440\u0430\u043A\u0442\u0435\u0440\u0438\u0441\u0442\u0438\u043A\u0430, \u0447\u0435\u0440\u0442\u0430 \u0438\u043B\u0438 \u043D\u0430\u0432\u044B\u043A",
            options3.map((v) => [v, v]),
            options3[0]
          );
          const minimum = dialog.input("\u041C\u0438\u043D\u0438\u043C\u0430\u043B\u044C\u043D\u044B\u0439 \u0443\u0440\u043E\u0432\u0435\u043D\u044C", "1");
          dialog.submit("\u0414\u043E\u0431\u0430\u0432\u0438\u0442\u044C", () => {
            const condition = { names: [choice.value], min: asNumber(minimum) };
            entry.requires = entry.requires ? { all: true, children: [entry.requires, condition] } : condition;
            render();
            refresh();
          });
        },
        true
      );
    });
  };
  render();
  button(
    parent,
    "\u0411\u0438\u0431\u043B\u0438\u043E\u0442\u0435\u043A\u0430",
    "library",
    () => library(plugin, sheet, group, () => {
      render();
      refresh();
    })
  );
  button(parent, "\u0414\u043E\u0431\u0430\u0432\u0438\u0442\u044C", "plus", () => {
    items.push({ name: "", value: attack ? "DX" : "DX/A@2", damage: "" });
    render();
    refresh();
    rows.lastElementChild?.querySelector("input[type=text]")?.focus();
  });
}
async function editSheet(plugin, file, initial = "\u041F\u0435\u0440\u0441\u043E\u043D\u0430\u0436") {
  try {
    const vault = plugin.app.vault;
    const original = file ? await vault.read(file) : "";
    const parsed = readSheet(original, file?.basename ?? "");
    const sheet = parsed.sheet;
    const dialog = new Dialog(plugin.app, file ? "\u041B\u0438\u0441\u0442 \xB7 " + file.basename : "\u0421\u043E\u0437\u0434\u0430\u0442\u044C \u043B\u0438\u0441\u0442");
    dialog.modalEl.addClass("ga-large", "ga-sheet-editor");
    dialog.form.addClass("ga-editor");
    dialog.form.addEventListener("keydown", (event) => {
      if (event.key === "Enter" && event.target && "tagName" in event.target && event.target.tagName === "INPUT")
        event.preventDefault();
    });
    const tabs = dialog.form.createDiv({ cls: "ga-tabs ga-editor-nav" });
    const pages2 = dialog.form.createDiv({ cls: "ga-pages" });
    const icons2 = {
      \u041F\u0435\u0440\u0441\u043E\u043D\u0430\u0436: "user-round",
      \u041F\u0430\u0440\u0430\u043C\u0435\u0442\u0440\u044B: "sliders-horizontal",
      \u041D\u0430\u0432\u044B\u043A\u0438: "graduation-cap",
      \u0417\u0430\u043A\u043B\u0438\u043D\u0430\u043D\u0438\u044F: "wand-sparkles",
      \u0422\u0435\u0445\u043D\u0438\u043A\u0438: "target",
      \u0410\u0442\u0430\u043A\u0438: "swords",
      \u0427\u0435\u0440\u0442\u044B: "sparkles",
      \u0421\u043D\u0430\u0440\u044F\u0436\u0435\u043D\u0438\u0435: "backpack",
      \u041C\u043E\u0434\u0438\u0444\u0438\u043A\u0430\u0442\u043E\u0440\u044B: "git-branch",
      \u0414\u043D\u0435\u0432\u043D\u0438\u043A: "notebook-pen"
    };
    let activeTab;
    const tab = (name, onShow) => {
      const page2 = pages2.createDiv({ cls: "ga-page" });
      const b = button(tabs, name, icons2[name], () => {
        pages2.scrollTop = 0;
        for (const other of pages2.children) other.toggleClass("ga-hide", other !== page2);
        for (const other of tabs.children) other.toggleClass("mod-cta", other === b);
        onShow?.();
      });
      if (name === initial) activeTab = b;
      if (pages2.children.length === 1) b.addClass("mod-cta");
      else page2.addClass("ga-hide");
      return page2;
    };
    const base = tab("\u041F\u0435\u0440\u0441\u043E\u043D\u0430\u0436");
    const top = base.createDiv({ cls: "ga-grid" });
    const location = !file ? select(
      top,
      [
        .../* @__PURE__ */ new Set([
          "\u041F\u0435\u0440\u0441\u043E\u043D\u0430\u0436\u0438",
          ...vault.getAllFolders().filter((f) => f.path.startsWith("\u041F\u0435\u0440\u0441\u043E\u043D\u0430\u0436\u0438/")).map((f) => f.path)
        ])
      ].map((f) => [f, f]),
      "\u041F\u0435\u0440\u0441\u043E\u043D\u0430\u0436\u0438"
    ) : null;
    if (location) location.title = "\u041F\u0430\u043F\u043A\u0430 \u0434\u043B\u044F \u043D\u043E\u0432\u043E\u0433\u043E \u043B\u0438\u0441\u0442\u0430";
    field3(top, "\u0418\u043C\u044F", sheet.name, (v) => sheet.name = v);
    const portraitLabel = top.createEl("label");
    portraitLabel.createSpan({ text: "\u041F\u043E\u0440\u0442\u0440\u0435\u0442" });
    const previous = file ? plugin.portraitPath(file) : "";
    const portrait = select(portraitLabel, [["", "\u0411\u0435\u0437 \u043F\u043E\u0440\u0442\u0440\u0435\u0442\u0430"], ...imageChoices(plugin.app)], previous);
    if (previous && !portrait.value)
      portrait.createEl("option", { value: previous, text: previous }).selected = true;
    for (const key of profileKeys) field3(top, key, sheet.profile[key] ?? "", (v) => sheet.profile[key] = v);
    const stats = tab("\u041F\u0430\u0440\u0430\u043C\u0435\u0442\u0440\u044B");
    stats.createDiv({
      cls: "ga-hint",
      text: "\u0427\u0438\u0441\u043B\u043E \u0438\u043B\u0438 \u0434\u0438\u0430\u043F\u0430\u0437\u043E\u043D, \u043D\u0430\u043F\u0440\u0438\u043C\u0435\u0440 8\u201312. \u041F\u0443\u0441\u0442\u043E\u0435 \u043F\u043E\u043B\u0435 \u0431\u0435\u0440\u0451\u0442 \u0440\u0430\u0441\u0447\u0451\u0442\u043D\u043E\u0435 \u0437\u043D\u0430\u0447\u0435\u043D\u0438\u0435. \u0414\u043B\u044F \u0448\u0430\u0431\u043B\u043E\u043D\u0430 \u043E\u0441\u0442\u0430\u0432\u044C\u0442\u0435 \u0442\u0435\u043A\u0443\u0449\u0438\u0435 HP \u0438 FP \u043F\u0443\u0441\u0442\u044B\u043C\u0438."
    });
    const grid2 = stats.createDiv({ cls: "ga-grid" });
    const hints = {
      WILL: "IQ",
      PER: "IQ",
      HP: "ST",
      FP: "HT",
      \u0421\u043A\u043E\u0440\u043E\u0441\u0442\u044C: "(DX + HT) / 4",
      \u0425\u043E\u0434: "\u230A\u0421\u043A\u043E\u0440\u043E\u0441\u0442\u044C\u230B",
      \u0423\u043A\u043B\u043E\u043D\u0435\u043D\u0438\u0435: "\u230A\u0421\u043A\u043E\u0440\u043E\u0441\u0442\u044C\u230B + 3"
    };
    const current = {};
    for (const key of attributes) {
      field3(
        grid2,
        key,
        sheet.stats[key] ?? "",
        (v) => {
          sheet.stats[key] = v;
          if (key === "HP" || key === "FP") {
            current[key].value = "";
            if (key === "HP") sheet.hp = "";
            else sheet.fp = "";
          }
        },
        hints[key] ?? "10"
      );
    }
    current.HP = field3(grid2, "\u0422\u0435\u043A\u0443\u0449\u0438\u0435 HP", sheet.hp, (v) => sheet.hp = v, "\u041C\u0430\u043A\u0441\u0438\u043C\u0443\u043C");
    current.FP = field3(grid2, "\u0422\u0435\u043A\u0443\u0449\u0438\u0435 FP", sheet.fp, (v) => sheet.fp = v, "\u041C\u0430\u043A\u0441\u0438\u043C\u0443\u043C");
    const summary = dialog.form.createDiv({ cls: "ga-summary" });
    const warnings = dialog.form.createDiv({ cls: "ga-warnings" });
    const preview = () => {
      try {
        const sample2 = instantiate(sheet, () => 0);
        const high = instantiate(sheet, () => 1 - Number.EPSILON);
        const value = (k) => sample2.stats[k] + (sample2.stats[k] === high.stats[k] ? "" : "\u2013" + high.stats[k]);
        summary.setText(attributes.map((k) => k + " " + value(k)).join(" \xB7 "));
        warnings.setText(sample2.warnings.join("\n"));
        const all = groups.flatMap((g) => sheet.lists[g]);
        for (const el of pages2.querySelectorAll(".ga-level")) {
          const entry = sheet.lists[el.dataset.group][Number(el.dataset.index)];
          const index = all.indexOf(entry);
          const lo = sample2.rolls[index].value, hi = high.rolls[index].value;
          el.setText(lo === hi ? lo : lo + "\u2013" + hi);
        }
      } catch (e) {
        warnings.setText(String(e));
        summary.setText("");
        for (const el of pages2.querySelectorAll(".ga-level")) el.setText("\u2014");
      }
    };
    pages2.addEventListener("input", preview);
    for (const group of groups) {
      const page2 = tab(group);
      page2.createDiv({
        cls: "ga-hint",
        text: "\u0423\u0440\u043E\u0432\u0435\u043D\u044C \u2014 \u0447\u0438\u0441\u043B\u043E, \u0434\u0438\u0430\u043F\u0430\u0437\u043E\u043D \u0438\u043B\u0438 \u0437\u0430\u0432\u0438\u0441\u0438\u043C\u043E\u0441\u0442\u044C \u043E\u0442 \u0445\u0430\u0440\u0430\u043A\u0442\u0435\u0440\u0438\u0441\u0442\u0438\u043A\u0438, \u043D\u0430\u043F\u0440\u0438\u043C\u0435\u0440 DX+2." + (group === "\u0410\u0442\u0430\u043A\u0438" ? " \u0423\u0440\u043E\u043D \u2014 \u043D\u0430\u043F\u0440\u0438\u043C\u0435\u0440 2d6+1." : "")
      });
      entries(plugin, page2, sheet.lists[group], sheet, group === "\u0410\u0442\u0430\u043A\u0438", preview);
    }
    lines(plugin, tab("\u0427\u0435\u0440\u0442\u044B"), sheet.traits, "\u0427\u0435\u0440\u0442\u0430 \xB7 \u0443\u0440. 1", sheet, preview);
    lines(plugin, tab("\u0421\u043D\u0430\u0440\u044F\u0436\u0435\u043D\u0438\u0435"), sheet.gear, "\u041F\u0440\u0435\u0434\u043C\u0435\u0442 \u0438 \u043A\u043E\u043B\u0438\u0447\u0435\u0441\u0442\u0432\u043E", sheet, preview);
    const effects = tab("\u041C\u043E\u0434\u0438\u0444\u0438\u043A\u0430\u0442\u043E\u0440\u044B", () => effectsPanel(plugin, effects, sheet, preview));
    preview();
    const page = tab("\u0414\u043D\u0435\u0432\u043D\u0438\u043A");
    const notes = page.createEl("textarea", { placeholder: "\u0411\u0438\u043E\u0433\u0440\u0430\u0444\u0438\u044F, \u0446\u0435\u043B\u0438 \u0438 \u0437\u0430\u043C\u0435\u0442\u043A\u0438 \u043C\u0430\u0441\u0442\u0435\u0440\u0430" });
    notes.value = sheet.notes;
    activeTab?.click();
    dialog.submit("\u0421\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C \u043B\u0438\u0441\u0442", async () => {
      if (!sheet.name || /[\r\n]/.test(sheet.name)) throw Error("\u0423\u043A\u0430\u0436\u0438\u0442\u0435 \u0438\u043C\u044F \u043D\u0430 \u0432\u043A\u043B\u0430\u0434\u043A\u0435 \xAB\u041F\u0435\u0440\u0441\u043E\u043D\u0430\u0436\xBB");
      for (const group of groups) {
        for (const entry of sheet.lists[group]) {
          if (!activeName(entry.name) || /[=\r\n]/.test(entry.name) || !entry.value)
            throw Error(group + " \u2014 \u0437\u0430\u043F\u043E\u043B\u043D\u0438\u0442\u0435 \u043D\u0430\u0437\u0432\u0430\u043D\u0438\u0435 \u0438 \u0443\u0440\u043E\u0432\u0435\u043D\u044C \u043A\u0430\u0436\u0434\u043E\u0439 \u0441\u0442\u0440\u043E\u043A\u0438");
        }
      }
      sheet.notes = notes.value;
      if ([...sheet.traits, ...sheet.gear].some((t) => !traitName(t)))
        throw Error("\u0417\u0430\u043F\u043E\u043B\u043D\u0438\u0442\u0435 \u0438\u043B\u0438 \u0443\u0434\u0430\u043B\u0438\u0442\u0435 \u043F\u0443\u0441\u0442\u044B\u0435 \u0441\u0442\u0440\u043E\u043A\u0438 \u0447\u0435\u0440\u0442 \u0438 \u0441\u043D\u0430\u0440\u044F\u0436\u0435\u043D\u0438\u044F");
      if (sheet.effects.some((e) => !Number.isFinite(e.amount)))
        throw Error("\u041F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u0437\u043D\u0430\u0447\u0435\u043D\u0438\u044F \u043C\u043E\u0434\u0438\u0444\u0438\u043A\u0430\u0442\u043E\u0440\u043E\u0432");
      instantiate(sheet, () => 0);
      instantiate(sheet, () => 1 - Number.EPSILON);
      if (file) {
        await vault.process(file, (text) => {
          if (text !== original)
            throw Error("\u0417\u0430\u043C\u0435\u0442\u043A\u0430 \u0438\u0437\u043C\u0435\u043D\u0438\u043B\u0430\u0441\u044C. \u041E\u0442\u043A\u0440\u043E\u0439\u0442\u0435 \u0440\u0435\u0434\u0430\u043A\u0442\u043E\u0440 \u0437\u0430\u043D\u043E\u0432\u043E, \u0447\u0442\u043E\u0431\u044B \u0441\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C \u0432\u043D\u0435\u0448\u043D\u0438\u0435 \u043F\u0440\u0430\u0432\u043A\u0438.");
          const updated = parsed.write(sheet);
          if (previous === portrait.value) return updated;
          const newline = updated.includes("\r\n") ? "\r\n" : "\n";
          const prop = portrait.value ? "gurps-portrait: " + JSON.stringify(portrait.value) + newline : "";
          const embed = portrait.value ? "![[" + portrait.value + "|200]]" + newline + newline : "";
          const cleaned = previous ? updated.replace("![[" + previous + "|200]]" + newline, "") : updated;
          return cleaned.replace(/^gurps-portrait:[^\n]*\n/m, "").replace(/^---\r?\n/, (start) => start + prop).replace(/^# [^\n]*\n(?:\r?\n)?/m, (title) => title + embed);
        });
        new import_obsidian10.Notice("\u041B\u0438\u0441\u0442 \u0441\u043E\u0445\u0440\u0430\u043D\u0451\u043D");
      } else {
        const path2 = await plugin.sheetPath(sheet.name, location?.value);
        const saved = await vault.create(
          path2 + ".md",
          sheetText(sheet.name, crypto.randomUUID(), newBody(sheet), "", portrait.value)
        );
        await plugin.openNote(saved.path, "tab");
      }
    });
  } catch (e) {
    new import_obsidian10.Notice(String(e));
  }
}
function sheetPicker(plugin) {
  const dialog = new Dialog(plugin.app, "\u0420\u0435\u0434\u0430\u043A\u0442\u043E\u0440 \u043F\u0435\u0440\u0441\u043E\u043D\u0430\u0436\u0435\u0439");
  const list = plugin.app.vault.getMarkdownFiles().filter((f) => plugin.sheetId(f));
  const choice = select(
    dialog.form,
    list.sort((a, b) => a.path.localeCompare(b.path, "ru")).map((f) => [f.path, f.path.slice(0, -3)]),
    list[0]?.path ?? ""
  );
  if (!list.length) choice.remove();
  button(dialog.form, "\u0421\u043E\u0437\u0434\u0430\u0442\u044C \u043B\u0438\u0441\u0442", "user-plus", () => {
    dialog.close();
    void editSheet(plugin);
  });
  button(dialog.form, "\u0418\u043C\u043F\u043E\u0440\u0442 \u0438\u0437 GMentor", "download", () => {
    dialog.close();
    plugin.character(true);
  });
  if (list.length)
    dialog.submit(
      "\u0420\u0435\u0434\u0430\u043A\u0442\u0438\u0440\u043E\u0432\u0430\u0442\u044C",
      () => editSheet(
        plugin,
        list.find((f) => f.path === choice.value)
      )
    );
  else dialog.open();
}

// src/board.ts
var import_obsidian11 = require("obsidian");
var BOARD = "gurps-gm-board";
async function templateFor(plugin, path2) {
  if (!path2) return;
  const file = plugin.app.vault.getFileByPath(path2);
  if (!file) return;
  const text = await plugin.app.vault.read(file);
  if (!plugin.sheetId(file) && !/^gurps-id:/m.test(text) && !/^```gurps\s*$/m.test(text)) return;
  return readSheet(text, file.basename).sheet;
}
function instanceDialog(plugin, actor) {
  const dialog = new Dialog(plugin.app, actor.name + " \xB7 \u044D\u043A\u0437\u0435\u043C\u043F\u043B\u044F\u0440");
  const state = actor.instance;
  if (!state) {
    dialog.help("\u0417\u0430\u0433\u0440\u0443\u0437\u0438\u0442\u0435 \u043F\u0430\u0440\u0430\u043C\u0435\u0442\u0440\u044B \u0438\u0437 \u043F\u0440\u0438\u0432\u044F\u0437\u0430\u043D\u043D\u043E\u0433\u043E \u043B\u0438\u0441\u0442\u0430 \u0438\u043B\u0438 \u0437\u0430\u0434\u0430\u0439\u0442\u0435 \u0431\u0430\u0437\u043E\u0432\u044B\u0435 \u0437\u043D\u0430\u0447\u0435\u043D\u0438\u044F \u0434\u043B\u044F \u044D\u0442\u043E\u0433\u043E \u0436\u0435\u0442\u043E\u043D\u0430.");
    dialog.submit("\u0421\u043E\u0437\u0434\u0430\u0442\u044C \u043F\u0430\u0440\u0430\u043C\u0435\u0442\u0440\u044B", async () => {
      const sheet = await templateFor(plugin, actor.file);
      actor.instance = instantiate(sheet ?? readSheet("", actor.name).sheet);
      plugin.refresh();
      instanceDialog(plugin, actor);
    });
    return;
  }
  dialog.modalEl.addClass("ga-large");
  const tabs = dialog.form.createDiv({ cls: "ga-tabs" });
  button(tabs, "\u041F\u043E\u043B\u043D\u043E\u0435 \u0432\u043E\u0441\u0441\u0442\u0430\u043D\u043E\u0432\u043B\u0435\u043D\u0438\u0435", "heart", () => {
    hp.value = String(state.stats.HP);
    fp.value = String(state.stats.FP);
  });
  const file = plugin.resolve(actor);
  if (file && plugin.sheetId(file))
    button(tabs, "\u0420\u0435\u0434\u0430\u043A\u0442\u0438\u0440\u043E\u0432\u0430\u0442\u044C \u0438\u0441\u0445\u043E\u0434\u043D\u044B\u0439 \u043B\u0438\u0441\u0442", "pencil", () => void editSheet(plugin, file));
  const hp = dialog.input("HP \u0438\u0437 " + state.stats.HP, String(state.hp));
  const fp = dialog.input("FP \u0438\u0437 " + state.stats.FP, String(state.fp));
  const initiative = dialog.input("\u0418\u043D\u0438\u0446\u0438\u0430\u0442\u0438\u0432\u0430", String(state.initiative));
  const status = dialog.input("\u0421\u043E\u0441\u0442\u043E\u044F\u043D\u0438\u0435", state.status, "\u041D\u0430\u043F\u0440\u0438\u043C\u0435\u0440, \u043E\u0433\u043B\u0443\u0448\u0451\u043D");
  const notes = dialog.form.createEl("textarea", { placeholder: "\u0417\u0430\u043C\u0435\u0442\u043A\u0438 \u043E\u0431 \u044D\u0442\u043E\u043C \u044D\u043A\u0437\u0435\u043C\u043F\u043B\u044F\u0440\u0435" });
  notes.value = state.notes;
  const checks2 = dialog.form.createDiv({ cls: "ga-checks" });
  if (state.warnings?.length) dialog.form.createDiv({ cls: "ga-warnings", text: state.warnings.join("\n") });
  for (const key of attributes) {
    if (["HP", "FP", "\u0421\u043A\u043E\u0440\u043E\u0441\u0442\u044C", "\u0425\u043E\u0434", "DR"].includes(key)) continue;
    button(checks2, key + " \xB7 " + state.stats[key], "dices", () => plugin.dice(key, state.stats[key]));
  }
  for (const row of state.rolls) {
    button(checks2, row.name + " \xB7 " + row.value, "dices", () => plugin.dice(row.name, +row.value));
    if (row.damage) button(checks2, "\u0423\u0440\u043E\u043D " + row.damage, "swords", () => plugin.damage(row.damage));
  }
  dialog.help("\u0421\u043A\u043E\u0440\u043E\u0441\u0442\u044C " + state.stats.\u0421\u043A\u043E\u0440\u043E\u0441\u0442\u044C + " \xB7 \u0425\u043E\u0434 " + state.stats.\u0425\u043E\u0434 + " \xB7 DR " + state.stats.DR);
  dialog.submit("\u0421\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C", () => {
    Object.assign(state, {
      hp: asNumber(hp, -1e6, state.stats.HP),
      fp: asNumber(fp, -1e6, state.stats.FP),
      initiative: asNumber(initiative, -1e6, 1e6, false),
      status: status.value.trim(),
      notes: notes.value
    });
    plugin.refresh();
  });
}
var Board = class extends import_obsidian11.ItemView {
  constructor(leaf, plugin) {
    super(leaf);
    this.plugin = plugin;
  }
  plugin;
  getViewType() {
    return BOARD;
  }
  getDisplayText() {
    return "\u0414\u043E\u0441\u043A\u0430 \u043C\u0430\u0441\u0442\u0435\u0440\u0430";
  }
  getIcon() {
    return "panels-top-left";
  }
  async onOpen() {
    this.render();
  }
  card(existing, event = false) {
    const data = this.plugin.data;
    const d = new Dialog(
      this.app,
      existing ? "\u0418\u0437\u043C\u0435\u043D\u0438\u0442\u044C \u043A\u0430\u0440\u0442\u043E\u0447\u043A\u0443" : event ? "\u0417\u0430\u043F\u0438\u0441\u044C \u0432 \u0436\u0443\u0440\u043D\u0430\u043B" : "\u041A\u0430\u0440\u0442\u043E\u0447\u043A\u0430 \u043C\u0430\u0441\u0442\u0435\u0440\u0430"
    );
    const title = d.input("\u0417\u0430\u0433\u043E\u043B\u043E\u0432\u043E\u043A", existing?.title, "\u0421\u044E\u0436\u0435\u0442, \u0432\u0441\u0442\u0440\u0435\u0447\u0430 \u0438\u043B\u0438 \u043F\u0435\u0440\u0441\u043E\u043D\u0430\u0436");
    const text = d.form.createEl("textarea", { placeholder: "\u0422\u0435\u043A\u0441\u0442 \u043A\u0430\u0440\u0442\u043E\u0447\u043A\u0438" });
    const timing = d.pick(
      "\u0412\u0440\u0435\u043C\u044F \u0437\u0430\u043F\u0438\u0441\u0438",
      [
        ["none", "\u0411\u0435\u0437 \u0434\u0430\u0442\u044B"],
        ...existing?.at !== void 0 ? [["keep", "\u041E\u0441\u0442\u0430\u0432\u0438\u0442\u044C \xB7 " + stamp(data, existing.at)]] : [],
        ["now", "\u0422\u0435\u043A\u0443\u0449\u0435\u0435 \xB7 " + stamp(data)]
      ],
      existing?.at !== void 0 ? "keep" : event ? "now" : "none"
    );
    text.value = existing?.text ?? "";
    const map = d.pick(
      "\u0413\u0434\u0435 \u043F\u043E\u043A\u0430\u0437\u0430\u0442\u044C",
      [["", "\u0412\u0441\u044F \u043A\u0430\u043C\u043F\u0430\u043D\u0438\u044F"], ...data.maps.map((m) => [m.id, sceneLabel(data, m)])],
      existing?.map ?? data.current
    );
    const file = d.pick(
      "\u0417\u0430\u043A\u0440\u0435\u043F\u0438\u0442\u044C \u0437\u0430\u043C\u0435\u0442\u043A\u0443",
      [
        ["", "\u0411\u0435\u0437 \u0437\u0430\u043C\u0435\u0442\u043A\u0438"],
        ...this.app.vault.getMarkdownFiles().map((f) => [f.path, f.path])
      ],
      existing?.file
    );
    if (existing)
      button(d.form, "\u0423\u0434\u0430\u043B\u0438\u0442\u044C \u043A\u0430\u0440\u0442\u043E\u0447\u043A\u0443", "trash-2", () => {
        confirmAction(this.app, "\u0423\u0431\u0440\u0430\u0442\u044C \xAB" + existing.title + "\xBB \u0441 \u0434\u043E\u0441\u043A\u0438?", () => {
          data.cards = data.cards?.filter((c) => c !== existing);
          this.plugin.save();
          d.close();
        });
      });
    d.submit("\u0421\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C", () => {
      const values = {
        title: title.value.trim() || this.app.vault.getFileByPath(file.value)?.basename || text.value.slice(0, 40),
        text: text.value,
        at: timing.value === "now" ? data.minute : timing.value === "keep" ? existing?.at : void 0,
        map: map.value,
        file: file.value
      };
      if (!values.title) throw Error("\u0414\u043E\u0431\u0430\u0432\u044C\u0442\u0435 \u0437\u0430\u0433\u043E\u043B\u043E\u0432\u043E\u043A, \u0442\u0435\u043A\u0441\u0442 \u0438\u043B\u0438 \u0437\u0430\u043C\u0435\u0442\u043A\u0443");
      if (existing) Object.assign(existing, values);
      else
        (data.cards ??= []).unshift({
          ...values,
          id: crypto.randomUUID()
        });
      this.plugin.save();
    });
  }
  roster(map) {
    const plugin = this.plugin;
    const root = this.contentEl;
    const turn = turnOf(plugin.data, map);
    const actors = order(map);
    const current = actors.findIndex((a) => a.id === turn.actor);
    const bar = root.createDiv({ cls: "ga-tabs" });
    bar.createEl("strong", { text: "\u0420\u0430\u0443\u043D\u0434 " + turn.round });
    button(bar, current < 0 ? "\u041D\u0430\u0447\u0430\u0442\u044C" : "\u0421\u043B\u0435\u0434\u0443\u044E\u0449\u0438\u0439 \u0445\u043E\u0434", "step-forward", () => {
      advance(plugin.data, map);
      plugin.refresh();
    });
    button(
      bar,
      "\u0421\u0431\u0440\u043E\u0441\u0438\u0442\u044C \u0445\u043E\u0434\u044B",
      "rotate-ccw",
      () => {
        resetTurns(plugin.data, map);
        plugin.refresh();
      },
      true
    );
    button(bar, "\u041F\u043E\u043F\u0430\u0434\u0430\u043D\u0438\u0435", "crosshair", () => strikeDialog(plugin, map));
    button(bar, "\u041F\u0440\u043E\u0432\u0435\u0440\u043A\u0430 \u0432\u0441\u0435\u0445", "dices", () => groupDialog(plugin, map, actors));
    button(bar, "\u041F\u043E\u043F\u0440\u0430\u0432\u043A\u0438", "sliders-horizontal", () => modifierDialog(plugin, map));
    if (map.battle?.last) button(bar, "\u041E\u0442\u043C\u0435\u043D\u0438\u0442\u044C \u0443\u0434\u0430\u0440", "undo-2", () => undo(plugin, map));
    for (const actor of actors) {
      const row = root.createDiv({ cls: "ga-combat ga-" + actor.kind });
      if (actor.id === turn.actor) row.addClass("ga-active");
      const state = actor.instance;
      const head = row.createDiv({ cls: "ga-tabs" });
      button(head, actor.name, "user", () => instanceDialog(plugin, actor));
      button(head, "\u041C\u0430\u043D\u0451\u0432\u0440 \u0438 \u0441\u043E\u0441\u0442\u043E\u044F\u043D\u0438\u044F", "activity", () => stances(plugin, map, actor), true);
      if (labels2(actor)) row.createDiv({ text: labels2(actor) });
      if (actor.file)
        button(head, "\u041B\u0438\u0441\u0442", "book-open", () => void plugin.openNote(plugin.resolve(actor)?.path ?? ""), true);
      if (!state) {
        button(head, "\u041F\u0430\u0440\u0430\u043C\u0435\u0442\u0440\u044B", "plus", () => instanceDialog(plugin, actor));
        continue;
      }
      head.createSpan({ text: "\u0418\u041D " + state.initiative + " \xB7 DR " + state.stats.DR, cls: "ga-hint" });
      const counters = row.createDiv({ cls: "ga-tabs" });
      for (const key of ["hp", "fp"]) {
        const max = state.stats[key.toUpperCase()];
        const counter = counters.createDiv({ cls: "ga-counter" });
        button(
          counter,
          "\u22121 " + key,
          "minus",
          () => {
            state[key] = Math.max(-1e6, state[key] - 1);
            plugin.refresh();
          },
          true
        );
        const label2 = counter.createSpan({ text: key.toUpperCase() + " " + state[key] + "/" + max });
        if (state[key] <= max / 3) label2.addClass("ga-low");
        button(
          counter,
          "+1 " + key,
          "plus",
          () => {
            state[key] = Math.min(state[key] + 1, max);
            plugin.refresh();
          },
          true
        );
      }
    }
  }
  render() {
    const root = this.contentEl;
    const data = this.plugin.data;
    const scroll = root.scrollTop;
    root.empty();
    root.addClass("ga-board");
    const banner = root.createDiv({ cls: "ga-banner" });
    banner.createEl("strong", { text: "\u0414\u043E\u0441\u043A\u0430 \u043C\u0430\u0441\u0442\u0435\u0440\u0430" });
    banner.createEl("time", { text: stamp(data) });
    const top = root.createDiv({ cls: "ga-tabs" });
    button(top, "\u0410\u0442\u043B\u0430\u0441", "map", () => void this.plugin.show());
    button(top, "\u041F\u043B\u0430\u043D \u043A\u0430\u043C\u043F\u0430\u043D\u0438\u0438", "gantt-chart", () => void showPlan(this.plugin));
    button(top, "\u0420\u0435\u0434\u0430\u043A\u0442\u043E\u0440", "book-user", () => sheetPicker(this.plugin));
    button(top, "\u0412\u0441\u0442\u0440\u0435\u0447\u0438", "dices", () => encounters(this.plugin));
    button(top, "\u0418\u0442\u043E\u0433\u0438 \u0441\u0435\u0441\u0441\u0438\u0438", "notebook-text", () => sessionDialog(this.plugin));
    button(top, "\u041A\u0443\u0431\u0438\u043A\u0438", "dices", () => this.plugin.dice());
    const map = data.maps.find((m) => m.id === data.current);
    if (map) {
      const maps = select(
        root,
        data.maps.map((m) => [m.id, sceneLabel(data, m)]),
        map.id
      );
      maps.onchange = () => {
        data.current = maps.value;
        this.plugin.refresh();
      };
    }
    if (map?.waves?.length)
      button(root, "\u041F\u043E\u0434\u043A\u0440\u0435\u043F\u043B\u0435\u043D\u0438\u0435 \xB7 " + map.waves.length, "users", () => reserves(this.plugin, map));
    if (map?.actors.length) {
      root.createEl("strong", { cls: "ga-caption", text: "\u0423\u0447\u0430\u0441\u0442\u043D\u0438\u043A\u0438 \xB7 " + map.actors.length });
      this.roster(map);
    }
    root.createEl("strong", { cls: "ga-caption", text: "\u0417\u0430\u043C\u0435\u0442\u043A\u0438 \u0438 \u0441\u043E\u0431\u044B\u0442\u0438\u044F" });
    const toolbar = root.createDiv({ cls: "ga-tabs" });
    button(toolbar, "\u0417\u0430\u0434\u0430\u043D\u0438\u0435", "list-plus", () => planDialog(this.plugin, "\u0417\u0430\u0434\u0430\u043D\u0438\u0435"));
    button(toolbar, "\u041A\u0430\u0440\u0442\u043E\u0447\u043A\u0430", "plus", () => this.card());
    button(toolbar, "\u0417\u0430\u043F\u0438\u0441\u0430\u0442\u044C \u0441\u043E\u0431\u044B\u0442\u0438\u0435", "notebook-pen", () => this.card(void 0, true));
    const cards = data.cards?.filter((c) => !c.map || c.map === data.current) ?? [];
    if (!cards.length)
      root.createDiv({
        cls: "ga-hint",
        text: "\u0414\u043E\u0431\u0430\u0432\u044C\u0442\u0435 \u043A\u043E\u043D\u0441\u043F\u0435\u043A\u0442 \u0441\u0446\u0435\u043D\u044B, \u0437\u0430\u043A\u0440\u0435\u043F\u0438\u0442\u0435 \u0437\u0430\u043C\u0435\u0442\u043A\u0443 \u0438\u043B\u0438 \u0437\u0430\u043F\u0438\u0448\u0438\u0442\u0435 \u0441\u043E\u0431\u044B\u0442\u0438\u0435 \u0441 \u0438\u0433\u0440\u043E\u0432\u044B\u043C \u0432\u0440\u0435\u043C\u0435\u043D\u0435\u043C."
      });
    for (const card of cards) {
      const entry = root.createDiv({ cls: "ga-card" });
      const header = entry.createDiv({ cls: "ga-tabs" });
      header.createEl("strong", { text: card.title });
      button(header, "\u0418\u0437\u043C\u0435\u043D\u0438\u0442\u044C \u043A\u0430\u0440\u0442\u043E\u0447\u043A\u0443", "pencil", () => this.card(card), true);
      if (card.at !== void 0) entry.createDiv({ cls: "ga-hint", text: stamp(data, card.at) });
      if (card.text) entry.createDiv({ cls: "ga-card-text", text: card.text });
      if (card.file)
        button(
          entry,
          this.app.vault.getFileByPath(card.file)?.basename || card.file,
          "file-text",
          () => void this.plugin.openNote(card.file)
        );
    }
    root.scrollTop = scroll;
  }
};

// src/atlas.ts
var VIEW = "gurps-atlas";
var kinds2 = [
  ["player", "\u041F\u0435\u0440\u0441\u043E\u043D\u0430\u0436"],
  ["npc", "NPC"],
  ["enemy", "\u0412\u0440\u0430\u0433"]
];
var icons = { player: "user", npc: "contact", enemy: "skull" };
var uid = () => crypto.randomUUID();
var distance = (km) => km < 1 ? +(km * 1e3).toFixed(2) + " \u043C" : +km.toFixed(2) + " \u043A\u043C";
var Atlas = class extends import_obsidian12.ItemView {
  constructor(leaf, plugin) {
    super(leaf);
    this.plugin = plugin;
    this.tactics = new Tactics(
      plugin,
      () => this.draw(),
      (a) => this.focusActor(a)
    );
  }
  plugin;
  get data() {
    return this.plugin.data;
  }
  get map() {
    return this.data.maps.find((m) => m.id === this.data.current);
  }
  selected = /* @__PURE__ */ new Set();
  back = [];
  cameras = /* @__PURE__ */ new Map();
  stage;
  layer;
  shade;
  status;
  time;
  slider;
  startLabel;
  endLabel;
  span = 1440;
  start = 0;
  fit = 1;
  aspect = 0;
  width = 0;
  left = 0;
  top = 0;
  markers = /* @__PURE__ */ new Map();
  observer;
  panel;
  panelKey = "";
  tactics;
  battle = false;
  undoMove;
  placing;
  placingHouse;
  highlight;
  placementHint;
  opening = "";
  zoomLock = 0;
  getViewType() {
    return VIEW;
  }
  getDisplayText() {
    return "\u0410\u0442\u043B\u0430\u0441 GURPS";
  }
  getIcon() {
    return "map";
  }
  async onOpen() {
    this.render();
  }
  async onClose() {
    this.observer?.disconnect();
  }
  jumpToPlace(place) {
    const map = this.data.maps.find((m) => m.id === place.map);
    if (!map) return void new import_obsidian12.Notice("\u041A\u0430\u0440\u0442\u0430 \u0431\u043E\u043B\u044C\u0448\u0435 \u043D\u0435 \u0441\u0443\u0449\u0435\u0441\u0442\u0432\u0443\u0435\u0442");
    const point = map.pins.find((pin) => pin.id === place.pin)?.point ?? place.point;
    this.cameras.set(map.id, { ...point, zoom: place.zoom });
    this.highlight = point;
    this.visit(map.id);
  }
  choosePlacement(pack) {
    if (!this.map) return void new import_obsidian12.Notice("\u0421\u043D\u0430\u0447\u0430\u043B\u0430 \u0441\u043E\u0437\u0434\u0430\u0439\u0442\u0435 \u043A\u0430\u0440\u0442\u0443");
    this.stopPlacement();
    this.placing = pack;
    this.showHint(pack.name);
  }
  showHint(name) {
    this.placementHint?.remove();
    const hint = this.placementHint = this.stage.createDiv({ cls: "ga-drop-hint" });
    hint.createSpan({ text: name + " \xB7 \u0432\u044B\u0431\u0435\u0440\u0438\u0442\u0435 \u0442\u043E\u0447\u043A\u0443 \u043D\u0430 \u043A\u0430\u0440\u0442\u0435" });
    button(hint, "\u041E\u0442\u043C\u0435\u043D\u0430", "x", () => this.stopPlacement(), true);
    this.stage.addClass("ga-placing");
    this.stage.focus({ preventScroll: true });
  }
  stopPlacement() {
    this.placing = void 0;
    this.placingHouse = void 0;
    this.placementHint?.remove();
    this.stage?.removeClass("ga-placing");
  }
  drop(pack, point) {
    if (!this.map || !this.aspect) return void new import_obsidian12.Notice("\u0414\u043E\u0436\u0434\u0438\u0442\u0435\u0441\u044C \u0437\u0430\u0433\u0440\u0443\u0437\u043A\u0438 \u0438\u0437\u043E\u0431\u0440\u0430\u0436\u0435\u043D\u0438\u044F");
    deploy(
      this.plugin,
      this.map,
      pack,
      point,
      this.aspect,
      (actors) => this.selected = new Set(actors.map((a) => a.id))
    );
  }
  openEncounters(map, point, tab = "tables") {
    const group = map.actors.filter((a) => this.selected.has(a.id));
    encounters(
      this.plugin,
      {
        save: group.length ? () => savePack(this.plugin, map, group, this.aspect) : void 0,
        drop: (pack) => point ? this.drop(pack, point) : this.choosePlacement(pack)
      },
      tab
    );
  }
  visit(id, push = true) {
    if (!this.data.maps.some((m) => m.id === id)) return void new import_obsidian12.Notice("\u041A\u0430\u0440\u0442\u0430 \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D\u0430");
    if (push && this.map && this.map.id !== id) this.back.push(this.map.id);
    this.data.current = id;
    this.selected.clear();
    this.plugin.save();
    this.render();
  }
  url(path2) {
    const file = this.app.vault.getFileByPath(path2);
    return file ? this.app.vault.getResourcePath(file) : "";
  }
  notes() {
    return this.app.vault.getMarkdownFiles().map((f) => {
      const prefix = this.plugin.sheetId(f) ? "\u2605 " : "";
      return [f.path, prefix + f.path.slice(0, -3)];
    }).sort((a, b) => a[1].localeCompare(b[1], "ru"));
  }
  editMap(existing, floorOf, pinAt) {
    const dialog = new Dialog(
      this.app,
      existing ? "\u041D\u0430\u0441\u0442\u0440\u043E\u0438\u0442\u044C \u043A\u0430\u0440\u0442\u0443" : floorOf ? "\u0414\u043E\u0431\u0430\u0432\u0438\u0442\u044C \u044D\u0442\u0430\u0436" : "\u041D\u043E\u0432\u0430\u044F \u043A\u0430\u0440\u0442\u0430"
    );
    const source = floorOf && this.map ? floorSource(this.plugin, dialog, this.map) : void 0;
    const owner = existing ? houseOf(this.data, existing) : void 0;
    const name = dialog.input(
      "\u041D\u0430\u0437\u0432\u0430\u043D\u0438\u0435",
      existing?.name ?? (floorOf ? "\u042D\u0442\u0430\u0436 " + (floorList(this.data, floorOf).length + 1) : ""),
      "\u041D\u0430\u043F\u0440\u0438\u043C\u0435\u0440, \u0421\u0442\u0430\u0440\u0430\u044F \u043A\u0440\u0435\u043F\u043E\u0441\u0442\u044C"
    );
    const getImage = imageField(this.plugin, dialog, "\u0418\u0437\u043E\u0431\u0440\u0430\u0436\u0435\u043D\u0438\u0435 \u0438\u0437 \u0445\u0440\u0430\u043D\u0438\u043B\u0438\u0449\u0430", existing?.image);
    const metric = !!(floorOf || owner);
    const size = dialog.input(
      metric ? "\u0428\u0438\u0440\u0438\u043D\u0430 \u043F\u043B\u0430\u043D\u0430, \u043C" : "\u0428\u0438\u0440\u0438\u043D\u0430 \u0432\u0441\u0435\u0439 \u043A\u0430\u0440\u0442\u044B \u0432 \u043A\u043C",
      String(existing ? existing.widthKm * (metric ? 1e3 : 1) : floorOf?.widthM ?? 100)
    );
    dialog.help(
      metric ? "\u0414\u043B\u044F \u043F\u043B\u0430\u043D\u0430 \u0448\u0438\u0440\u0438\u043D\u043E\u0439 50 \u043C \u0443\u043A\u0430\u0436\u0438\u0442\u0435 50." : "\u041C\u0430\u0441\u0448\u0442\u0430\u0431 \u0437\u0430\u0434\u0430\u0451\u0442 \u0440\u0430\u0437\u043C\u0435\u0440\u044B \u0433\u0435\u043A\u0441\u043E\u0432 \u0438 \u0440\u0430\u0441\u0441\u0442\u043E\u044F\u043D\u0438\u044F. \u0414\u043B\u044F \u043A\u0430\u0440\u0442\u044B \u0448\u0438\u0440\u0438\u043D\u043E\u0439 50 \u043C \u0443\u043A\u0430\u0436\u0438\u0442\u0435 0,05."
    );
    source?.bindFields();
    if (existing)
      button(dialog.form, "\u0423\u0434\u0430\u043B\u0438\u0442\u044C \u043A\u0430\u0440\u0442\u0443", "trash-2", () => {
        confirmAction(
          this.app,
          "\u0423\u0434\u0430\u043B\u0438\u0442\u044C \u043A\u0430\u0440\u0442\u0443 \xAB" + existing.name + "\xBB, \u0435\u0451 \u0436\u0435\u0442\u043E\u043D\u044B, \u043C\u0430\u0440\u0448\u0440\u0443\u0442\u044B \u0438 \u043F\u0435\u0440\u0435\u0445\u043E\u0434\u044B \u043D\u0430 \u043D\u0435\u0451? \u0418\u0437\u043E\u0431\u0440\u0430\u0436\u0435\u043D\u0438\u0435 \u043E\u0441\u0442\u0430\u043D\u0435\u0442\u0441\u044F \u0432 \u0445\u0440\u0430\u043D\u0438\u043B\u0438\u0449\u0435.",
          () => {
            this.data.maps = this.data.maps.filter((m) => m !== existing);
            for (const map of this.data.maps) map.pins = map.pins.filter((p) => p.map !== existing.id);
            for (const card of this.data.cards ?? []) if (card.map === existing.id) card.map = "";
            if (this.data.turns) delete this.data.turns[existing.id];
            this.back = this.back.filter((id) => id !== existing.id);
            if (owner?.house.entry === existing.id) owner.house.entry = void 0;
            this.data.current = owner?.parent.id ?? this.back.pop() ?? this.data.maps[0]?.id ?? "";
            this.selected.clear();
            dialog.close();
            this.changed();
          }
        );
      });
    dialog.submit(existing ? "\u0421\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C" : "\u0421\u043E\u0437\u0434\u0430\u0442\u044C", async () => {
      const linked = source?.selected();
      if (floorOf && linked) {
        linked.building = floorOf.id;
        floorOf.entry ??= linked.id;
        this.visit(linked.id, this.map?.building !== floorOf.id);
        return;
      }
      const widthKm = asNumber(size, metric ? 0.1 : 1e-6, 1e7, false) / (metric ? 1e3 : 1);
      const path2 = await getImage();
      if (!path2) throw Error("\u0412\u044B\u0431\u0435\u0440\u0438\u0442\u0435 \u0438\u0437\u043E\u0431\u0440\u0430\u0436\u0435\u043D\u0438\u0435 \u043A\u0430\u0440\u0442\u044B");
      const title = name.value.trim() || path2.split("/").pop().replace(/\.[^.]+$/, "");
      if (existing) {
        if (existing.image !== path2 && existing.sight) existing.sight.mask = [];
        Object.assign(existing, { image: path2, name: title, widthKm });
        this.changed();
        return;
      }
      const map = {
        id: uid(),
        name: title,
        image: path2,
        widthKm,
        building: floorOf?.id ?? uid(),
        actors: [],
        pins: []
      };
      if (pinAt && this.map)
        this.map.pins.push({ id: uid(), name: title, point: pinAt, map: map.id, file: "" });
      this.data.maps.push(map);
      if (floorOf) floorOf.entry ??= map.id;
      this.visit(map.id, !floorOf || this.map?.building !== floorOf.id);
    });
  }
  changed() {
    this.plugin.save();
    this.render();
  }
  render() {
    this.observer?.disconnect();
    this.opening = "";
    this.aspect = 0;
    this.stopPlacement();
    this.markers.clear();
    this.panel = void 0;
    this.panelKey = "";
    this.undoMove = void 0;
    const root = this.contentEl;
    root.empty();
    root.addClass("ga-root");
    const map = this.map;
    for (const id of this.selected) if (!map?.actors.some((a) => a.id === id)) this.selected.delete(id);
    root.toggleClass("ga-battle", !!map && this.battle);
    const bar = root.createDiv({ cls: "ga-bar" });
    if (map) {
      const toggle2 = button(bar, this.battle ? "\u041A\u0430\u0440\u0442\u0430" : "\u0411\u043E\u0439", this.battle ? "map" : "swords", () => {
        this.battle = !this.battle;
        if (this.battle) {
          const sight = map.sight ??= {};
          sight.grid ??= true;
          this.plugin.save();
        }
        this.render();
      });
      toggle2.addClass("ga-switch-mode");
      toggle2.setAttribute("aria-pressed", String(this.battle));
    }
    if (map) {
      const goBack = button(bar, "\u041D\u0430\u0437\u0430\u0434", "arrow-left", () => this.visit(this.back.pop(), false), true);
      goBack.disabled = !this.back.length;
      const maps = select(
        bar,
        this.data.maps.filter((m) => m === map || !houseOf(this.data, m)).map((m) => [m.id, sceneLabel(this.data, m)]),
        map.id
      );
      maps.title = "\u0412\u0441\u0435 \u043A\u0430\u0440\u0442\u044B";
      maps.onchange = () => this.visit(maps.value);
      if (!this.battle) button(bar, "\u0421\u043E\u0437\u0434\u0430\u0442\u044C \u043A\u0430\u0440\u0442\u0443", "plus", () => this.editMap(), true);
      button(bar, "\u041D\u0430\u0441\u0442\u0440\u043E\u0438\u0442\u044C \u043A\u0430\u0440\u0442\u0443", "settings-2", () => this.editMap(map), true);
      if (!this.battle)
        button(bar, "\u0417\u0434\u0430\u043D\u0438\u0435", "house-plus", () => {
          this.stopPlacement();
          this.placingHouse = "new";
          this.showHint("\u041D\u043E\u0432\u043E\u0435 \u0437\u0434\u0430\u043D\u0438\u0435");
        });
    }
    button(bar, "\u0414\u043E\u0441\u043A\u0430 \u043C\u0430\u0441\u0442\u0435\u0440\u0430", "panels-top-left", () => void this.plugin.board(), this.battle);
    if (!this.battle) {
      const sheets = button(bar, "\u041B\u0438\u0441\u0442\u044B", "book-user", () => {
        const menu = new import_obsidian12.Menu();
        menu.addItem(
          (i) => i.setTitle("\u0420\u0435\u0434\u0430\u043A\u0442\u043E\u0440 \u043F\u0435\u0440\u0441\u043E\u043D\u0430\u0436\u0435\u0439").setIcon("pencil").onClick(() => sheetPicker(this.plugin))
        );
        menu.addItem(
          (i) => i.setTitle("\u0418\u043C\u043F\u043E\u0440\u0442 \u0438\u0437 GMentor").setIcon("download").onClick(() => this.plugin.character(true))
        );
        menu.addItem(
          (i) => i.setTitle("\u0421\u043E\u0437\u0434\u0430\u0442\u044C \u043B\u0438\u0441\u0442").setIcon("plus").onClick(() => this.plugin.character(false))
        );
        menu.addSeparator();
        for (const f of this.app.vault.getMarkdownFiles().filter((f2) => this.plugin.sheetId(f2)).sort((a, b) => a.path.localeCompare(b.path, "ru")))
          menu.addItem(
            (i) => i.setTitle(f.path.replace(/^Персонажи\//, "").slice(0, -3)).setIcon("user").onClick(() => void this.plugin.openNote(f.path))
          );
        const rect = sheets.getBoundingClientRect();
        menu.showAtPosition({ x: rect.left, y: rect.bottom });
      });
    }
    button(bar, "\u041A\u0443\u0431\u0438\u043A\u0438", "dices", () => this.plugin.dice()).addClass("mod-cta");
    if (!map) {
      const intro = root.createDiv({ cls: "ga-intro" });
      (0, import_obsidian12.setIcon)(intro.createDiv(), "map");
      intro.createEl("h2", { text: "\u0410\u0442\u043B\u0430\u0441 \u043A\u0430\u043C\u043F\u0430\u043D\u0438\u0438" });
      intro.createEl("p", {
        text: "\u0412\u044B\u0431\u0435\u0440\u0438\u0442\u0435 \u0438\u0437\u043E\u0431\u0440\u0430\u0436\u0435\u043D\u0438\u0435 \u043C\u0438\u0440\u0430, \u0433\u043E\u0440\u043E\u0434\u0430 \u0438\u043B\u0438 \u0437\u0434\u0430\u043D\u0438\u044F \u0438 \u0437\u0430\u0434\u0430\u0439\u0442\u0435 \u0435\u0433\u043E \u0448\u0438\u0440\u0438\u043D\u0443. \u041A\u0430\u0440\u0442\u044B \u043C\u043E\u0436\u043D\u043E \u0441\u0432\u044F\u0437\u0430\u0442\u044C \u043F\u0435\u0440\u0435\u0445\u043E\u0434\u0430\u043C\u0438."
      });
      button(intro, "\u0421\u043E\u0437\u0434\u0430\u0442\u044C \u043A\u0430\u0440\u0442\u0443", "plus", () => this.editMap()).addClass("mod-cta");
      return;
    }
    const body = root.createDiv({ cls: "ga-map-body" });
    const stage = this.stage = body.createDiv({ cls: "ga-stage" });
    if (this.battle) {
      this.panel = body.createDiv({ cls: "ga-battle-panel" });
      this.battlePanel(map);
      button(
        bar,
        "\u041F\u043E\u043F\u0440\u0430\u0432\u043A\u0438 \xB7 " + sum(adjustments(map)),
        "sliders-horizontal",
        () => modifierDialog(this.plugin, map)
      );
    }
    this.layer = stage.createDiv({ cls: "ga-layer" });
    const image = this.layer.createEl("img");
    image.draggable = false;
    this.shade = this.layer.createDiv({ cls: "ga-night" });
    button(bar, "\u0412\u0441\u0442\u0440\u0435\u0447\u0438", "swords", () => this.openEncounters(map));
    if (map.waves?.length)
      button(bar, "\u041F\u043E\u0434\u043A\u0440\u0435\u043F\u043B\u0435\u043D\u0438\u0435 \xB7 " + map.waves.length, "users", () => reserves(this.plugin, map));
    stage.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape") this.stopPlacement();
    });
    stage.addEventListener(
      "pointerdown",
      (ev) => {
        if (!this.placing && !this.placingHouse || ev.button !== 0 || ev.target.closest("button,.ga-instruments,.ga-guide,.ga-drop-hint"))
          return;
        ev.preventDefault();
        ev.stopImmediatePropagation();
        const rect = stage.getBoundingClientRect();
        const pt = this.point(ev.clientX - rect.left, ev.clientY - rect.top);
        if (!this.aspect || pt.x < 0 || pt.y < 0 || pt.x > 1 || pt.y > 1)
          return void new import_obsidian12.Notice("\u0412\u044B\u0431\u0435\u0440\u0438\u0442\u0435 \u0442\u043E\u0447\u043A\u0443 \u0432\u043D\u0443\u0442\u0440\u0438 \u043A\u0430\u0440\u0442\u044B");
        const pack = this.placing, house = this.placingHouse;
        this.stopPlacement();
        if (house === "new") editHouse(this.plugin, map, pt);
        else if (house) {
          house.point = pt;
          this.changed();
        } else if (pack) this.drop(pack, pt);
      },
      true
    );
    this.tactics.mount(stage, bar, map, this.battle);
    const tools = stage.createDiv({ cls: "ga-tools" });
    button(tools, "\u041F\u0440\u0438\u0431\u043B\u0438\u0437\u0438\u0442\u044C", "plus", () => this.zoom(1.5), true);
    button(tools, "\u041E\u0442\u0434\u0430\u043B\u0438\u0442\u044C", "minus", () => this.zoom(1 / 1.5), true);
    button(tools, "\u0412\u0441\u044F \u043A\u0430\u0440\u0442\u0430", "maximize", () => this.reset(), true);
    this.undoMove = button(tools, "\u041E\u0442\u043C\u0435\u043D\u0438\u0442\u044C \u043F\u0435\u0440\u0435\u0442\u0430\u0441\u043A\u0438\u0432\u0430\u043D\u0438\u0435", "undo-2", () => this.tactics.undo(), true);
    const owner = houseOf(this.data, map);
    if (owner) {
      const { house, parent } = owner;
      const list = stage.createDiv({ cls: "ga-floors" });
      list.createEl("strong", { text: house.name });
      button(list, "\u0412\u044B\u0439\u0442\u0438", "door-open", () => this.leave(parent, house));
      for (const m of floorList(this.data, house)) {
        const b = button(list, m.name, "layers", () => {
          if (m !== map) this.visit(m.id, false);
        });
        if (m === map) b.addClass("mod-cta");
      }
      button(list, "\u0414\u043E\u0431\u0430\u0432\u0438\u0442\u044C \u044D\u0442\u0430\u0436", "plus", () => this.editMap(void 0, house));
      button(list, "\u041F\u0435\u0440\u0435\u0432\u0435\u0441\u0442\u0438 \u0436\u0435\u0442\u043E\u043D\u044B", "footprints", () => this.changeFloor(map, parent, house));
    }
    this.status = root.createDiv({ cls: "ga-status" });
    if (this.battle) roundBar(this.plugin, map, root, (a) => this.focusActor(a));
    else this.timeline(root);
    const loading = stage.createDiv({ cls: "ga-loading", text: "\u0417\u0430\u0433\u0440\u0443\u0437\u043A\u0430 \u043A\u0430\u0440\u0442\u044B\u2026" });
    image.onload = () => {
      if (stage !== this.stage || !stage.isConnected) return;
      loading.remove();
      this.aspect = image.naturalWidth / image.naturalHeight;
      map.aspect = this.aspect;
      this.observer = new ResizeObserver(() => this.layout());
      this.observer.observe(stage);
      this.layout();
      this.populate(map);
      if (this.highlight) {
        const ring = this.layer.createDiv({ cls: "ga-place-focus" });
        this.place(ring, this.highlight);
        this.highlight = void 0;
        ring.onanimationend = () => ring.remove();
      }
      this.interactions(map);
    };
    image.onerror = () => loading.setText("\u0418\u0437\u043E\u0431\u0440\u0430\u0436\u0435\u043D\u0438\u0435 \u043D\u0435\u0434\u043E\u0441\u0442\u0443\u043F\u043D\u043E. \u0412\u044B\u0431\u0435\u0440\u0438\u0442\u0435 \u0444\u0430\u0439\u043B \u0432 \u043D\u0430\u0441\u0442\u0440\u043E\u0439\u043A\u0430\u0445 \u043A\u0430\u0440\u0442\u044B.");
    image.src = this.url(map.image);
  }
  battlePanel(map) {
    const panel = this.panel;
    if (!panel) return;
    const turn = turnOf(this.data, map);
    const key = JSON.stringify([turn.actor, ...this.selected]);
    if (key === this.panelKey) return;
    this.panelKey = key;
    const scroll = panel.querySelector(".ga-fighters")?.scrollTop ?? 0;
    panel.empty();
    const actors = order(map);
    const current = actors.find((a) => a.id === turn.actor);
    const selected = actors.filter((a) => this.selected.has(a.id));
    const focus = selected[0] ?? current ?? actors[0];
    const group = selected.length ? selected : actors;
    const header = panel.createDiv({ cls: "ga-fight-heading" });
    header.createEl("strong", { text: "\u0418\u043D\u0438\u0446\u0438\u0430\u0442\u0438\u0432\u0430" });
    header.createSpan({ text: String(actors.length) });
    if (!focus) {
      panel.createDiv({ cls: "ga-empty", text: "\u0414\u043E\u0431\u0430\u0432\u044C\u0442\u0435 \u0436\u0435\u0442\u043E\u043D\u044B \u0447\u0435\u0440\u0435\u0437 \u043F\u0440\u0430\u0432\u0443\u044E \u043A\u043D\u043E\u043F\u043A\u0443 \u043C\u044B\u0448\u0438." });
      return;
    }
    const list = panel.createDiv({ cls: "ga-fighters" });
    for (const a of actors) {
      const row = list.createEl("button", { cls: "ga-fighter ga-" + a.kind });
      row.toggleClass("is-current", a === current);
      row.toggleClass("is-picked", selected.includes(a));
      row.setAttribute("aria-label", a.name);
      const stats = a.instance;
      const top = row.createDiv();
      top.createEl("strong", { text: a.name });
      top.createSpan({ text: stats ? "\u0418\u041D " + stats.initiative : "\u2014" });
      if (stats) {
        const meters = row.createDiv({ cls: "ga-resources" });
        for (const key2 of ["hp", "fp"]) {
          const max = stats.stats[key2.toUpperCase()];
          const pool = meters.createSpan({ text: key2.toUpperCase() + " " + stats[key2] + "/" + max });
          pool.toggleClass("ga-low", stats[key2] <= max / 3);
          pool.style.setProperty("--fill", 100 * clamp(stats[key2] / Math.max(1, max), 0, 1) + "%");
        }
      }
      const effects = labels2(a);
      if (effects) row.createEl("small", { text: effects });
      row.onclick = (e) => {
        if (e.ctrlKey || e.shiftKey || e.metaKey) {
          if (this.selected.has(a.id)) this.selected.delete(a.id);
          else this.selected.add(a.id);
          this.panelKey = "";
          this.draw();
        } else this.focusActor(a);
      };
    }
    list.scrollTop = scroll;
    const target = list.querySelector(selected.length ? ".is-picked" : ".is-current");
    if (target && selected.length <= 1 && (target.offsetTop < scroll || target.offsetTop + target.offsetHeight > scroll + list.clientHeight))
      list.scrollTop = target.offsetTop;
    const controls = panel.createDiv({ cls: "ga-fight-controls" });
    const title = controls.createDiv({ cls: "ga-fight-heading" });
    title.createEl("strong", { text: focus.name });
    button(
      title,
      "\u041F\u0430\u0440\u0430\u043C\u0435\u0442\u0440\u044B \u044D\u043A\u0437\u0435\u043C\u043F\u043B\u044F\u0440\u0430",
      "sliders-horizontal",
      () => instanceDialog(this.plugin, focus),
      true
    );
    const state = focus.instance;
    if (state) {
      const quick = controls.createDiv({ cls: "ga-fight-pools" });
      for (const key2 of ["hp", "fp"]) {
        const type = key2.toUpperCase();
        const box = quick.createDiv({ cls: "ga-counter" });
        const change = (by) => {
          state[key2] = clamp(state[key2] + by, -1e6, state.stats[type]);
          this.plugin.refresh();
        };
        button(box, "\u0423\u043C\u0435\u043D\u044C\u0448\u0438\u0442\u044C " + type, "minus", () => change(-1), true);
        box.createSpan({ text: type + " " + state[key2] });
        button(box, "\u0412\u043E\u0441\u0441\u0442\u0430\u043D\u043E\u0432\u0438\u0442\u044C " + type, "plus", () => change(1), true).disabled = state[key2] >= state.stats[type];
      }
    }
    const actions = controls.createDiv({ cls: "ga-action-grid" });
    button(actions, "\u041C\u0430\u043D\u0451\u0432\u0440", "activity", () => stances(this.plugin, map, focus));
    button(actions, "\u041F\u043E\u043F\u0430\u0434\u0430\u043D\u0438\u0435", "crosshair", () => strikeDialog(this.plugin, map, selected[0]));
    button(actions, "\u041F\u0440\u043E\u0432\u0435\u0440\u043A\u0430 \xB7 " + group.length, "dices", () => groupDialog(this.plugin, map, group));
    button(actions, "\u041E\u0442\u043C\u0435\u043D\u0438\u0442\u044C \u0443\u0434\u0430\u0440", "undo-2", () => undo(this.plugin, map)).disabled = !map.battle?.last;
    const recent = map.battle?.log ?? [];
    if (recent.length) {
      const history = controls.createEl("details", { cls: "ga-fight-log" });
      history.createEl("summary", { text: recent[0] });
      recent.slice(1).forEach((v) => history.createDiv({ text: v }));
    }
  }
  focusActor(actor) {
    this.selected.clear();
    this.selected.add(actor.id);
    if (this.aspect) this.draw();
  }
  reset() {
    this.cameras.delete(this.map.id);
    this.layout();
  }
  layout() {
    if (!this.map || !this.aspect || !this.stage.clientWidth || !this.stage.clientHeight) return;
    const w = this.stage.clientWidth, h = this.stage.clientHeight;
    this.fit = Math.min(w, h * this.aspect);
    const camera = this.cameras.get(this.map.id) ?? { x: 0.5, y: 0.5, zoom: 1 };
    this.width = this.fit * camera.zoom;
    this.left = w / 2 - camera.x * this.width;
    this.top = h / 2 - camera.y * this.width / this.aspect;
    const size = tokenDiameter(this.width / (this.map.widthKm * 1e3));
    this.layer.style.setProperty("--piece", size + "px");
    this.layer.style.setProperty("--metre", this.width / (this.map.widthKm * 1e3) + "px");
    this.layer.toggleClass("ga-mini-tokens", size < 24);
    this.layer.style.width = this.width + "px";
    this.layer.style.height = this.width / this.aspect + "px";
    this.layer.style.left = this.left + "px";
    this.layer.style.top = this.top + "px";
    this.draw();
  }
  point(x, y) {
    return { x: (x - this.left) / this.width, y: (y - this.top) * this.aspect / this.width };
  }
  zoom(factor, x = this.stage.clientWidth / 2, y = this.stage.clientHeight / 2) {
    if (!this.aspect) return;
    const anchor = this.point(x, y);
    const zoom = clamp(
      this.width / this.fit * factor,
      0.3,
      Math.max(300, Math.min(25e3, 16e6 / this.fit))
    );
    const map = this.map;
    const owner = houseOf(this.data, map);
    if (factor < 1 && owner && zoom < 0.78 && this.tactics.tool === "hand" && !this.placing && !this.placingHouse) {
      this.leave(owner.parent, owner.house);
      return;
    }
    const width = this.fit * zoom;
    if (factor > 1 && this.tactics.tool === "hand" && !this.placing && !this.placingHouse) {
      const floor = approach(this.data, map, anchor, this.aspect, width, zoom);
      if (floor) {
        this.enter(floor);
        return;
      }
    }
    this.opening = "";
    this.cameras.set(this.map.id, {
      x: clamp(anchor.x + (this.stage.clientWidth / 2 - x) / width, 0, 1),
      y: clamp(anchor.y + (this.stage.clientHeight / 2 - y) * this.aspect / width, 0, 1),
      zoom
    });
    this.layout();
  }
  interactions(map) {
    const stage = this.stage;
    const coords = (e) => {
      const rect = stage.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    };
    const onControl = (e) => e.target.closest("button,.ga-tools,.ga-floors,.ga-guide,.ga-instruments");
    stage.onwheel = (e) => {
      e.preventDefault();
      if (performance.now() < this.zoomLock || e.target.closest(".ga-floors")) return;
      const p = coords(e);
      this.zoom(Math.exp(-clamp(e.deltaY, -240, 240) * 2e-3), p.x, p.y);
    };
    stage.onpointerdown = (e) => {
      if (e.button !== 0 || onControl(e)) return;
      stage.setPointerCapture(e.pointerId);
      const a = coords(e);
      const center = this.point(stage.clientWidth / 2, stage.clientHeight / 2);
      const box = e.shiftKey ? stage.createDiv({ cls: "ga-box" }) : null;
      let moved = false;
      stage.onpointermove = (move) => {
        const b = coords(move), dx = b.x - a.x, dy = b.y - a.y;
        if (Math.hypot(dx, dy) < 3 && !moved) return;
        moved = true;
        if (box) {
          Object.assign(box.style, {
            left: Math.min(a.x, b.x) + "px",
            top: Math.min(a.y, b.y) + "px",
            width: Math.abs(dx) + "px",
            height: Math.abs(dy) + "px"
          });
        } else {
          this.cameras.set(map.id, {
            x: clamp(center.x - dx / this.width, 0, 1),
            y: clamp(center.y - dy * this.aspect / this.width, 0, 1),
            zoom: this.width / this.fit
          });
          this.layout();
        }
      };
      stage.onlostpointercapture = () => {
        box?.remove();
        stage.onpointerup = stage.onpointermove = null;
      };
      stage.onpointerup = (up) => {
        if (!moved && !box) this.selected.clear();
        if (box) {
          const b = coords(up);
          const start = this.point(a.x, a.y), end = this.point(b.x, b.y);
          for (const actor of map.actors) {
            const p = position(actor, this.data.minute);
            if ((p.x - start.x) * (p.x - end.x) <= 0 && (p.y - start.y) * (p.y - end.y) <= 0)
              this.selected.add(actor.id);
          }
        }
        this.draw();
      };
    };
    stage.oncontextmenu = (e) => {
      e.preventDefault();
      if (onControl(e)) return;
      const p = coords(e), target = this.point(p.x, p.y);
      if (target.x < 0 || target.y < 0 || target.x > 1 || target.y > 1) return;
      const menu = new import_obsidian12.Menu();
      const group = map.actors.filter((a) => this.selected.has(a.id));
      menu.addItem(
        (i) => i.setTitle("\u0414\u043E\u0431\u0430\u0432\u0438\u0442\u044C \u0437\u0434\u0430\u043D\u0438\u0435").setIcon("house-plus").onClick(() => editHouse(this.plugin, map, target))
      );
      if (group.length) {
        menu.addItem(
          (i) => i.setTitle("\u0421\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C \u0441\u0442\u043E\u043B\u043A\u043D\u043E\u0432\u0435\u043D\u0438\u0435").setIcon("save").onClick(() => savePack(this.plugin, map, group, this.aspect))
        );
        menu.addItem(
          (i) => i.setTitle("\u041F\u0435\u0440\u0435\u043C\u0435\u0449\u0435\u043D\u0438\u0435 \xB7 " + group.length).setIcon("route").onClick(() => this.move(group, target))
        );
        menu.addItem(
          (i) => i.setTitle("\u041E\u0441\u0442\u0430\u043D\u043E\u0432\u0438\u0442\u044C \u0437\u0434\u0435\u0441\u044C \u0438 \u0441\u0435\u0439\u0447\u0430\u0441").setIcon("pause").onClick(() => {
            for (const actor of group) stopAt(actor, this.data.minute);
            this.changed();
          })
        );
        menu.addSeparator();
      }
      menu.addItem(
        (i) => i.setTitle("\u0414\u043E\u0431\u0430\u0432\u0438\u0442\u044C \u0436\u0435\u0442\u043E\u043D").setIcon("user-plus").onClick(() => this.actor(map, target))
      );
      menu.addItem(
        (i) => i.setTitle("\u041F\u0435\u0440\u0435\u0445\u043E\u0434 \u043D\u0430 \u043D\u043E\u0432\u0443\u044E \u043A\u0430\u0440\u0442\u0443").setIcon("map-plus").onClick(() => this.editMap(void 0, void 0, target))
      );
      menu.addItem(
        (i) => i.setTitle("\u0421\u0441\u044B\u043B\u043A\u0430 \u043D\u0430 \u043A\u0430\u0440\u0442\u0443 \u0438\u043B\u0438 \u0437\u0430\u043C\u0435\u0442\u043A\u0443").setIcon("map-pin").onClick(() => this.pin(map, target))
      );
      menu.addSeparator();
      menu.addItem(
        (i) => i.setTitle("\u0412\u0441\u0442\u0440\u0435\u0447\u0430 \u043D\u0430 3d6").setIcon("dices").onClick(() => this.openEncounters(map, target))
      );
      menu.addItem(
        (i) => i.setTitle("\u0420\u0430\u0437\u043C\u0435\u0441\u0442\u0438\u0442\u044C \u0441\u0442\u043E\u043B\u043A\u043D\u043E\u0432\u0435\u043D\u0438\u0435").setIcon("swords").onClick(() => this.openEncounters(map, target, "packs"))
      );
      menu.addItem(
        (i) => i.setTitle("\u0421\u0441\u044B\u043B\u043A\u0430 \u043D\u0430 \u044D\u0442\u043E \u043C\u0435\u0441\u0442\u043E").setIcon("link").onClick(
          () => placeDialog(
            this.plugin,
            { map: map.id, point: target, zoom: Math.max(3, this.width / this.fit) },
            map.name
          )
        )
      );
      menu.showAtMouseEvent(e);
    };
  }
  actor(map, origin, actor) {
    const dialog = new Dialog(this.app, actor ? "\u041D\u0430\u0441\u0442\u0440\u043E\u0438\u0442\u044C \u0436\u0435\u0442\u043E\u043D" : "\u041D\u043E\u0432\u044B\u0439 \u0436\u0435\u0442\u043E\u043D");
    const name = dialog.input("\u0418\u043C\u044F", actor?.name, "\u041C\u043E\u0436\u043D\u043E \u0432\u0437\u044F\u0442\u044C \u0438\u0437 \u0437\u0430\u043C\u0435\u0442\u043A\u0438");
    const kind = dialog.pick("\u0422\u0438\u043F", kinds2, actor?.kind ?? "player");
    const file = dialog.pick(
      "\u041B\u0438\u0441\u0442 \u0438\u043B\u0438 \u0437\u0430\u043C\u0435\u0442\u043A\u0430",
      [["", "\u0411\u0435\u0437 \u043F\u0440\u0438\u0432\u044F\u0437\u043A\u0438"], ...this.notes()],
      actor && this.plugin.resolve(actor)?.path
    );
    const portrait = dialog.pick(
      "\u041F\u043E\u0440\u0442\u0440\u0435\u0442",
      [["", "\u0418\u0437 \u043B\u0438\u0441\u0442\u0430 \u0438\u043B\u0438 \u0437\u043D\u0430\u0447\u043E\u043A \u0442\u0438\u043F\u0430"], ...imageChoices(this.app)],
      actor?.portrait
    );
    const size = dialog.pick(
      "\u0414\u0438\u0430\u043C\u0435\u0442\u0440 \u0436\u0435\u0442\u043E\u043D\u0430",
      [
        ["1", "1 \u0433\u0435\u043A\u0441 \xB7 1 \u043C"],
        ["1.25", "1,25 \u0433\u0435\u043A\u0441\u0430"],
        ["1.5", "1,5 \u0433\u0435\u043A\u0441\u0430"],
        ["2", "2 \u0433\u0435\u043A\u0441\u0430"]
      ],
      String(actor?.size ?? 1)
    );
    const hidden = dialog.pick(
      "\u0412 \u043E\u043A\u043D\u0435 \u0438\u0433\u0440\u043E\u043A\u043E\u0432",
      [
        ["no", "\u041F\u043E\u043A\u0430\u0437\u044B\u0432\u0430\u0442\u044C \u043D\u0430 \u043E\u0442\u043A\u0440\u044B\u0442\u043E\u0439 \u043C\u0435\u0441\u0442\u043D\u043E\u0441\u0442\u0438"],
        ["yes", "\u0421\u043A\u0440\u044B\u0442\u044C"]
      ],
      actor?.secret ? "yes" : "no"
    );
    const count = actor ? null : dialog.input("\u041A\u043E\u043B\u0438\u0447\u0435\u0441\u0442\u0432\u043E \u0436\u0435\u0442\u043E\u043D\u043E\u0432", "1");
    const previous = file.value;
    dialog.help(
      actor ? "\u041F\u0440\u0438 \u0441\u043C\u0435\u043D\u0435 \u043B\u0438\u0441\u0442\u0430 \u043F\u0430\u0440\u0430\u043C\u0435\u0442\u0440\u044B \u044D\u043A\u0437\u0435\u043C\u043F\u043B\u044F\u0440\u0430 \u0431\u0443\u0434\u0443\u0442 \u0441\u043E\u0437\u0434\u0430\u043D\u044B \u0437\u0430\u043D\u043E\u0432\u043E." : "\u0414\u0438\u0430\u043F\u0430\u0437\u043E\u043D\u044B \u0438\u0437 \u043B\u0438\u0441\u0442\u0430 \u0440\u0430\u0437\u044B\u0433\u0440\u044B\u0432\u0430\u044E\u0442\u0441\u044F \u043E\u0442\u0434\u0435\u043B\u044C\u043D\u043E \u0434\u043B\u044F \u043A\u0430\u0436\u0434\u043E\u0433\u043E \u0436\u0435\u0442\u043E\u043D\u0430."
    );
    dialog.submit("\u0421\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C", async () => {
      const note = this.app.vault.getFileByPath(file.value);
      const title = name.value.trim() || note?.basename;
      if (!title) throw Error("\u0423\u043A\u0430\u0436\u0438\u0442\u0435 \u0438\u043C\u044F \u0438\u043B\u0438 \u0432\u044B\u0431\u0435\u0440\u0438\u0442\u0435 \u0437\u0430\u043C\u0435\u0442\u043A\u0443");
      const fields = {
        name: title,
        kind: kind.value,
        file: file.value,
        portrait: portrait.value,
        size: Number(size.value),
        secret: hidden.value === "yes",
        sheetId: note ? this.plugin.sheetId(note) : ""
      };
      if (actor) {
        if (previous !== file.value || !actor.instance) {
          const sheet = await templateFor(this.plugin, fields.file);
          actor.instance = sheet ? instantiate(sheet) : void 0;
        }
        Object.assign(actor, fields);
      } else {
        const n = count ? asNumber(count, 1, 100) : 1;
        const columns = Math.ceil(Math.sqrt(n));
        const spacing = Math.max(24, tokenDiameter(this.width / (map.widthKm * 1e3)) * +size.value);
        const dx = Math.min(spacing / this.width, 0.85 / columns);
        const dy = Math.min(spacing * this.aspect / this.width, 0.85 / columns);
        const x = Math.min(origin.x, 1 - (columns - 1) * dx);
        const y = Math.min(origin.y, 1 - (Math.ceil(n / columns) - 1) * dy);
        const created = [];
        const sheet = await templateFor(this.plugin, fields.file);
        for (let i = 0; i < n; i++) {
          const point = { x: x + i % columns * dx, y: y + Math.floor(i / columns) * dy };
          const instance = sheet ? instantiate(sheet) : void 0;
          created.push({
            ...fields,
            name: n === 1 ? title : title + " " + (i + 1),
            origin: map.sight?.snap ? snap(point, map.widthKm, this.aspect) : point,
            id: uid(),
            legs: [],
            instance
          });
        }
        map.actors.push(...created);
        this.selected = new Set(created.map((a) => a.id));
      }
      this.changed();
    });
  }
  pin(map, point, pin) {
    const dialog = new Dialog(this.app, "\u041C\u0435\u0442\u043A\u0430 \u043D\u0430 \u043A\u0430\u0440\u0442\u0435");
    const name = dialog.input("\u041F\u043E\u0434\u043F\u0438\u0441\u044C", pin?.name);
    const scene = dialog.pick(
      "\u041A\u0430\u0440\u0442\u0430",
      [
        ["", "\u0412\u044B\u0431\u0435\u0440\u0438\u0442\u0435 \u043A\u0430\u0440\u0442\u0443"],
        ...this.data.maps.filter((m) => m !== map).map((m) => [m.id, m.name])
      ],
      pin?.map
    );
    const note = dialog.pick("\u0418\u043B\u0438 \u0437\u0430\u043C\u0435\u0442\u043A\u0430", [["", "\u0412\u044B\u0431\u0435\u0440\u0438\u0442\u0435 \u0437\u0430\u043C\u0435\u0442\u043A\u0443"], ...this.notes()], pin?.file);
    const share = dialog.pick(
      "\u0412 \u043E\u043A\u043D\u0435 \u0438\u0433\u0440\u043E\u043A\u043E\u0432",
      [
        ["no", "\u0421\u0435\u043A\u0440\u0435\u0442\u043D\u0430\u044F \u043C\u0435\u0442\u043A\u0430"],
        ["yes", "\u041F\u043E\u043A\u0430\u0437\u0430\u0442\u044C \u043F\u043E\u0434\u043F\u0438\u0441\u044C \u043D\u0430 \u043E\u0442\u043A\u0440\u044B\u0442\u043E\u0439 \u043C\u0435\u0441\u0442\u043D\u043E\u0441\u0442\u0438"]
      ],
      pin?.public ? "yes" : "no"
    );
    note.onchange = () => {
      if (note.value) scene.value = "";
    };
    scene.onchange = () => {
      if (scene.value) note.value = "";
    };
    dialog.submit("\u0421\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C", () => {
      const fallback = this.data.maps.find((m) => m.id === scene.value)?.name || this.app.vault.getFileByPath(note.value)?.basename;
      if (!fallback) throw Error("\u0412\u044B\u0431\u0435\u0440\u0438\u0442\u0435 \u043A\u0430\u0440\u0442\u0443 \u0438\u043B\u0438 \u0437\u0430\u043C\u0435\u0442\u043A\u0443");
      const fields = {
        name: name.value.trim() || fallback,
        map: scene.value,
        file: note.value,
        public: share.value === "yes"
      };
      if (pin) Object.assign(pin, fields);
      else map.pins.push({ ...fields, point, id: uid() });
      this.changed();
    });
  }
  move(group, destination) {
    const now = this.data.minute;
    const route = plan(group, destination, now, this.map.widthKm, this.aspect);
    if (!route.km) return void new import_obsidian12.Notice("\u0412\u044B\u0431\u0435\u0440\u0438\u0442\u0435 \u0434\u0440\u0443\u0433\u0443\u044E \u0442\u043E\u0447\u043A\u0443");
    const dialog = new Dialog(this.app, "\u041F\u0435\u0440\u0435\u043C\u0435\u0449\u0435\u043D\u0438\u0435 \xB7 " + distance(route.km));
    dialog.help(group.map((a) => a.name).join(", "));
    const speed = dialog.input("\u0421\u043A\u043E\u0440\u043E\u0441\u0442\u044C \u0432 \u043A\u043C/\u0447", "5");
    const info = dialog.help("");
    const update = () => {
      const duration = route.km * 60 / Number(speed.value.replace(",", "."));
      info.setText(
        duration > 0 && Number.isFinite(duration) ? "\u0412 \u043F\u0443\u0442\u0438 " + travelTime(duration) + " \xB7 \u043F\u0440\u0438\u0431\u044B\u0442\u0438\u0435 " + stamp(this.data, arrival(now + duration)) : "\u041F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u0441\u043A\u043E\u0440\u043E\u0441\u0442\u044C"
      );
    };
    speed.oninput = update;
    update();
    if (group.some((a) => (a.legs.at(-1)?.end ?? 0) > now))
      dialog.help("\u041D\u043E\u0432\u044B\u0439 \u043A\u0443\u0440\u0441 \u0437\u0430\u043C\u0435\u043D\u0438\u0442 \u0431\u0443\u0434\u0443\u0449\u0443\u044E \u0447\u0430\u0441\u0442\u044C \u043C\u0430\u0440\u0448\u0440\u0443\u0442\u0430 \u0432\u044B\u0434\u0435\u043B\u0435\u043D\u043D\u044B\u0445 \u0436\u0435\u0442\u043E\u043D\u043E\u0432.");
    if (group.length > 1)
      dialog.help(
        "\u0413\u0440\u0443\u043F\u043F\u0430 \u0441\u043E\u0445\u0440\u0430\u043D\u0438\u0442 \u0441\u0442\u0440\u043E\u0439. \u0423 \u043A\u0440\u0430\u044F \u043A\u0430\u0440\u0442\u044B \u043E\u043D\u0430 \u043E\u0441\u0442\u0430\u043D\u043E\u0432\u0438\u0442\u0441\u044F, \u043A\u043E\u0433\u0434\u0430 \u043F\u0435\u0440\u0432\u044B\u0439 \u0436\u0435\u0442\u043E\u043D \u0434\u043E\u0441\u0442\u0438\u0433\u043D\u0435\u0442 \u0433\u0440\u0430\u043D\u0438\u0446\u044B."
      );
    dialog.submit("\u0417\u0430\u0434\u0430\u0442\u044C \u043C\u0430\u0440\u0448\u0440\u0443\u0442", () => {
      const end = route.apply(asNumber(speed, 1e-4, 1e7, false));
      if (end - now < 1 && this.span > 1) {
        this.span = 1;
        this.start = now;
      } else if (end > this.start + this.span) {
        this.start = Math.floor(now);
        this.span = Math.max(60, Math.ceil(end - this.start));
      }
      this.changed();
    });
  }
  place(el, p) {
    el.style.left = p.x * 100 + "%";
    el.style.top = p.y * 100 + "%";
  }
  enter(floor) {
    if (this.opening === floor.id) return;
    this.opening = floor.id;
    const stage = this.stage;
    const img = stage.ownerDocument.createDocumentFragment().createEl("img");
    img.onload = () => {
      if (stage !== this.stage || this.opening !== floor.id || !stage.isConnected) return;
      this.zoomLock = performance.now() + 240;
      this.cameras.set(floor.id, { x: 0.5, y: 0.5, zoom: 1 });
      this.visit(floor.id);
    };
    img.onerror = () => {
      if (stage !== this.stage || this.opening !== floor.id) return;
      this.opening = "";
      new import_obsidian12.Notice("\u041F\u043B\u0430\u043D \u043D\u0435\u0434\u043E\u0441\u0442\u0443\u043F\u0435\u043D. \u041F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u0438\u0437\u043E\u0431\u0440\u0430\u0436\u0435\u043D\u0438\u0435 \u044D\u0442\u0430\u0436\u0430.");
    };
    img.src = this.url(floor.image);
  }
  leave(parent, house) {
    if (this.back.at(-1) === parent.id) this.back.pop();
    if (!this.cameras.has(parent.id)) this.cameras.set(parent.id, { ...house.point, zoom: 1 });
    this.zoomLock = performance.now() + 240;
    this.visit(parent.id, false);
  }
  changeFloor(map, parent, house) {
    const group = map.actors.filter((a) => this.selected.has(a.id));
    if (!group.length) return void new import_obsidian12.Notice("\u0421\u043D\u0430\u0447\u0430\u043B\u0430 \u0432\u044B\u0434\u0435\u043B\u0438\u0442\u0435 \u0436\u0435\u0442\u043E\u043D\u044B");
    const menu = new import_obsidian12.Menu();
    for (const to of [parent, ...floorList(this.data, house)])
      if (to !== map) {
        const outside = to === parent;
        menu.addItem(
          (i) => i.setTitle(outside ? "\u0412\u044B\u0439\u0442\u0438 \xB7 " + parent.name : to.name).onClick(() => {
            const at = outside ? house.point : { x: 0.5, y: 0.5 };
            transfer(this.plugin, map, to, group, at, () => {
              this.cameras.set(to.id, { ...at, zoom: 1 });
              if (outside) this.leave(parent, house);
              else this.visit(to.id, false);
            });
          })
        );
      }
    const rect = this.stage.getBoundingClientRect();
    menu.showAtPosition({ x: rect.left + 20, y: rect.top + 55 });
  }
  populate(map) {
    for (const house of map.houses ?? []) {
      const door = button(this.layer, house.name, "house", () => {
        const floor = entrance(this.data, house);
        if (floor) this.enter(floor);
        else this.editMap(void 0, house);
      });
      door.addClass("ga-house");
      this.place(door, house.point);
      const exterior = house.outside && this.url(house.outside);
      if (exterior) {
        const roof = door.createEl("img", { attr: { src: exterior, alt: "" } });
        roof.style.width = "calc(var(--metre) * " + house.widthM + ")";
        roof.draggable = false;
        door.addClass("ga-with-roof");
        roof.onerror = () => {
          door.removeClass("ga-with-roof");
          roof.remove();
        };
      }
      door.oncontextmenu = (e) => {
        e.preventDefault();
        e.stopPropagation();
        const menu = new import_obsidian12.Menu();
        menu.addItem(
          (i) => i.setTitle("\u041F\u0435\u0440\u0435\u043D\u0435\u0441\u0442\u0438 \u0437\u0434\u0430\u043D\u0438\u0435").setIcon("move").onClick(() => {
            this.stopPlacement();
            this.placingHouse = house;
            this.showHint(house.name);
          })
        );
        menu.addItem(
          (i) => i.setTitle("\u041D\u0430\u0441\u0442\u0440\u043E\u0438\u0442\u044C \u0437\u0434\u0430\u043D\u0438\u0435").setIcon("settings").onClick(() => editHouse(this.plugin, map, house.point, house))
        );
        menu.addItem(
          (i) => i.setTitle("\u0414\u043E\u0431\u0430\u0432\u0438\u0442\u044C \u044D\u0442\u0430\u0436").setIcon("layers").onClick(() => this.editMap(void 0, house))
        );
        const group = map.actors.filter((a) => this.selected.has(a.id));
        for (const floor of floorList(this.data, house)) {
          menu.addItem((i) => i.setTitle("\u0412\u043E\u0439\u0442\u0438 \xB7 " + floor.name).onClick(() => this.enter(floor)));
          if (group.length)
            menu.addItem(
              (i) => i.setTitle("\u041F\u0435\u0440\u0435\u0432\u0435\u0441\u0442\u0438 \u0432\u044B\u0434\u0435\u043B\u0435\u043D\u043D\u044B\u0445 \xB7 " + floor.name).onClick(
                () => transfer(this.plugin, map, floor, group, { x: 0.5, y: 0.5 }, () => {
                  this.cameras.delete(floor.id);
                  this.visit(floor.id);
                })
              )
            );
        }
        menu.addItem(
          (i) => i.setTitle("\u0421\u0441\u044B\u043B\u043A\u0430 \u043D\u0430 \u044D\u0442\u043E \u043C\u0435\u0441\u0442\u043E").setIcon("link").onClick(
            () => placeDialog(
              this.plugin,
              { map: map.id, point: house.point, zoom: Math.max(1, this.width / this.fit) },
              house.name
            )
          )
        );
        menu.showAtMouseEvent(e);
      };
    }
    for (const pin of map.pins) {
      const el = button(this.layer, pin.name, pin.map ? "door-open" : "file-text", () => {
        if (pin.map) this.visit(pin.map);
        else void this.plugin.openNote(pin.file);
      });
      el.addClass("ga-pin");
      el.title = pin.name + (pin.public ? " \xB7 \u0432\u0438\u0434\u043D\u0430 \u0438\u0433\u0440\u043E\u043A\u0430\u043C" : " \xB7 \u0442\u043E\u043B\u044C\u043A\u043E \u043C\u0430\u0441\u0442\u0435\u0440");
      this.place(el, pin.point);
      el.oncontextmenu = (e) => {
        e.preventDefault();
        const menu = new import_obsidian12.Menu();
        menu.addItem(
          (i) => i.setTitle("\u0421\u0441\u044B\u043B\u043A\u0430 \u043D\u0430 \u044D\u0442\u043E \u043C\u0435\u0441\u0442\u043E").setIcon("link").onClick(
            () => placeDialog(
              this.plugin,
              { map: map.id, pin: pin.id, point: pin.point, zoom: Math.max(3, this.width / this.fit) },
              pin.name
            )
          )
        );
        menu.addItem((i) => i.setTitle("\u0418\u0437\u043C\u0435\u043D\u0438\u0442\u044C \u043C\u0435\u0442\u043A\u0443").onClick(() => this.pin(map, pin.point, pin)));
        menu.addItem(
          (i) => i.setTitle("\u0423\u0434\u0430\u043B\u0438\u0442\u044C \u043C\u0435\u0442\u043A\u0443").onClick(() => {
            map.pins = map.pins.filter((p) => p !== pin);
            this.changed();
          })
        );
        menu.showAtMouseEvent(e);
      };
    }
    for (const actor of map.actors) {
      const marker = this.layer.createEl("button", {
        cls: "ga-token ga-" + actor.kind,
        attr: { "aria-label": actor.name }
      });
      const note = this.plugin.resolve(actor);
      const src = this.url(actor.portrait || (note ? this.plugin.portraitPath(note) : ""));
      if (src) marker.createEl("img", { attr: { src } });
      else (0, import_obsidian12.setIcon)(marker.createSpan({ cls: "ga-symbol" }), icons[actor.kind]);
      marker.style.setProperty("--piece-factor", String(actor.size ?? 1));
      marker.toggleClass("ga-concealed", !!actor.secret);
      if (this.battle) {
        const caption = labels2(actor);
        if (caption) marker.createSpan({ cls: "ga-condition", text: caption });
        marker.toggleClass("ga-current-token", turnOf(this.data, map).actor === actor.id);
      }
      this.tactics.draggable(marker, actor, this.selected);
      const state = actor.instance;
      const name = marker.createSpan({ cls: "ga-name", text: actor.name });
      if (state)
        name.createSpan({
          cls: state.hp <= state.stats.HP / 3 ? "ga-low" : "",
          text: " \xB7 " + state.hp + "/" + state.stats.HP + " HP"
        });
      marker.onclick = (e) => {
        const multi = e.ctrlKey || e.metaKey || e.shiftKey;
        if (!multi) this.selected.clear();
        if (multi && this.selected.has(actor.id)) this.selected.delete(actor.id);
        else this.selected.add(actor.id);
        this.draw();
      };
      const open = () => void this.plugin.openNote(this.plugin.resolve(actor)?.path ?? "");
      if (actor.instance && actor.kind !== "player")
        marker.ondblclick = () => instanceDialog(this.plugin, actor);
      else if (actor.file) marker.ondblclick = open;
      marker.oncontextmenu = (e) => {
        e.preventDefault();
        const menu = new import_obsidian12.Menu();
        menu.addItem(
          (i) => i.setTitle("\u041C\u0430\u043D\u0451\u0432\u0440 \u0438 \u0441\u043E\u0441\u0442\u043E\u044F\u043D\u0438\u044F").setIcon("activity").onClick(() => stances(this.plugin, map, actor))
        );
        if (actor.instance) {
          menu.addItem(
            (i) => i.setTitle("\u0420\u0430\u0441\u0441\u0447\u0438\u0442\u0430\u0442\u044C \u043F\u043E\u043F\u0430\u0434\u0430\u043D\u0438\u0435").setIcon("crosshair").onClick(() => strikeDialog(this.plugin, map, actor))
          );
          const group = this.selected.has(actor.id) ? map.actors.filter((a) => this.selected.has(a.id)) : [actor];
          menu.addItem(
            (i) => i.setTitle("\u041F\u0440\u043E\u0432\u0435\u0440\u043A\u0430 \xB7 " + group.length).setIcon("dices").onClick(() => groupDialog(this.plugin, map, group))
          );
        }
        menu.addItem(
          (i) => i.setTitle(actor.secret ? "\u041F\u043E\u043A\u0430\u0437\u0430\u0442\u044C \u0438\u0433\u0440\u043E\u043A\u0430\u043C" : "\u0421\u043A\u0440\u044B\u0442\u044C \u043E\u0442 \u0438\u0433\u0440\u043E\u043A\u043E\u0432").setIcon(actor.secret ? "eye" : "eye-off").onClick(() => {
            actor.secret = !actor.secret;
            this.changed();
          })
        );
        menu.addSeparator();
        menu.addItem(
          (i) => i.setTitle("\u041F\u0430\u0440\u0430\u043C\u0435\u0442\u0440\u044B \u044D\u043A\u0437\u0435\u043C\u043F\u043B\u044F\u0440\u0430").setIcon("heart").onClick(() => instanceDialog(this.plugin, actor))
        );
        if (note && this.plugin.sheetId(note))
          menu.addItem(
            (i) => i.setTitle("\u0420\u0435\u0434\u0430\u043A\u0442\u0438\u0440\u043E\u0432\u0430\u0442\u044C \u0438\u0441\u0445\u043E\u0434\u043D\u044B\u0439 \u043B\u0438\u0441\u0442").setIcon("pencil").onClick(() => void editSheet(this.plugin, note))
          );
        if (actor.file) menu.addItem((i) => i.setTitle("\u041E\u0442\u043A\u0440\u044B\u0442\u044C \u043B\u0438\u0441\u0442").setIcon("book-open").onClick(open));
        menu.addItem((i) => i.setTitle("\u041D\u0430\u0441\u0442\u0440\u043E\u0438\u0442\u044C \u0436\u0435\u0442\u043E\u043D").onClick(() => this.actor(map, actor.origin, actor)));
        if (actor.legs.length) {
          menu.addItem(
            (i) => i.setTitle("\u041A \u043F\u0440\u0438\u0431\u044B\u0442\u0438\u044E").onClick(() => this.jump(arrival(actor.legs.at(-1).end)))
          );
          menu.addItem(
            (i) => i.setTitle("\u041E\u0441\u0442\u0430\u043D\u043E\u0432\u0438\u0442\u044C").onClick(() => {
              stopAt(actor, this.data.minute);
              this.changed();
            })
          );
        }
        menu.addItem(
          (i) => i.setTitle("\u0423\u0434\u0430\u043B\u0438\u0442\u044C \u0436\u0435\u0442\u043E\u043D").onClick(() => {
            confirmAction(this.app, "\u0423\u0434\u0430\u043B\u0438\u0442\u044C \u0436\u0435\u0442\u043E\u043D \xAB" + actor.name + "\xBB \u0438 \u0435\u0433\u043E \u043C\u0430\u0440\u0448\u0440\u0443\u0442\u044B?", () => {
              this.selected.delete(actor.id);
              map.actors = map.actors.filter((a) => a !== actor);
              this.changed();
            });
          })
        );
        menu.showAtMouseEvent(e);
      };
      this.markers.set(actor, marker);
    }
    this.draw();
  }
  draw() {
    const scene = this.map;
    if (!this.aspect || !scene) return;
    this.shade.style.opacity = String(darkness(this.data.minute));
    if (!this.battle) this.time.setText(stamp(this.data));
    if (this.undoMove) this.undoMove.disabled = !this.tactics.canUndo;
    this.tactics.draw(
      { left: this.left, top: this.top, width: this.width, height: this.width / this.aspect },
      this.cameras.get(scene.id) ?? { x: 0.5, y: 0.5, zoom: 1 }
    );
    if (this.battle) this.battlePanel(scene);
    const info = [];
    this.layer.querySelectorAll(".ga-route").forEach((el) => el.remove());
    for (const [actor, marker] of this.markers) {
      const p = this.tactics.preview(actor) ?? position(actor, this.data.minute);
      this.place(marker, p);
      const selected = this.selected.has(actor.id);
      marker.toggleClass("is-chosen", selected);
      const end = actor.legs.at(-1)?.end;
      const summary = end && end > this.data.minute ? " \u2192 " + stamp(this.data, arrival(end)) : "";
      marker.title = actor.name + summary + (actor.secret ? " \xB7 \u0441\u043A\u0440\u044B\u0442 \u043E\u0442 \u0438\u0433\u0440\u043E\u043A\u043E\u0432" : "");
      if (selected) info.push(marker.title);
      if (this.battle) continue;
      for (const leg of actor.legs) {
        if (leg.end === leg.start) continue;
        if (leg.end <= this.data.minute && !selected) continue;
        const start = selected || leg.start >= this.data.minute ? leg.from : p;
        const dx = (leg.to.x - start.x) * this.width;
        const dy = (leg.to.y - start.y) * this.width / this.aspect;
        const line = this.layer.createDiv({ cls: "ga-route ga-" + actor.kind });
        this.place(line, start);
        line.style.width = Math.hypot(dx, dy) + "px";
        line.style.transform = "rotate(" + Math.atan2(dy, dx) + "rad)";
        line.toggleClass("ga-past", leg.end <= this.data.minute);
      }
    }
    this.status.setText(
      this.battle ? (info.length ? info.join(" \xB7 ") + "   |   " : "") + "\u0422\u044F\u043D\u0438\u0442\u0435 \u0436\u0435\u0442\u043E\u043D \u0434\u043B\u044F \u0434\u0432\u0438\u0436\u0435\u043D\u0438\u044F \xB7 Ctrl \u2014 \u0433\u0440\u0443\u043F\u043F\u0430 \xB7 Alt \u2014 \u0431\u0435\u0437 \u043F\u0440\u0438\u0432\u044F\u0437\u043A\u0438" : info.length ? info.join(" \xB7 ") + "   |   \u041F\u041A\u041C \u043F\u043E \u043A\u0430\u0440\u0442\u0435 \u2014 \u043F\u0435\u0440\u0435\u043C\u0435\u0449\u0435\u043D\u0438\u0435" : "\u041F\u041A\u041C \u2014 \u0436\u0435\u0442\u043E\u043D \u0438\u043B\u0438 \u043F\u0435\u0440\u0435\u0445\u043E\u0434   \xB7   Ctrl + \u043A\u043B\u0438\u043A / Shift + \u0440\u0430\u043C\u043A\u0430 \u2014 \u0433\u0440\u0443\u043F\u043F\u0430   \xB7   \u0414\u0432\u043E\u0439\u043D\u043E\u0439 \u043A\u043B\u0438\u043A \u2014 \u043F\u0430\u0440\u0430\u043C\u0435\u0442\u0440\u044B \u0438\u043B\u0438 \u043B\u0438\u0441\u0442"
    );
  }
  jump(minute, stops) {
    travelTo(this.plugin, Math.max(0, minute), (at) => this.setTime(at), stops);
  }
  setTime(minute) {
    this.data.minute = Math.max(0, minute);
    if (minute < this.start || minute > this.start + this.span)
      this.start = Math.max(0, Math.floor(this.data.minute / this.span) * this.span);
    if (!this.battle) this.range();
    this.draw();
    this.plugin.save();
  }
  range() {
    this.slider.min = String(Math.round(this.start * 60));
    this.slider.max = String(Math.round((this.start + this.span) * 60));
    this.slider.value = String(Math.round(this.data.minute * 60));
    this.startLabel.setText(stamp(this.data, this.start, this.span < 60));
    this.endLabel.setText(stamp(this.data, this.start + this.span, this.span < 60));
  }
  timeline(root) {
    if (this.data.minute < this.start || this.data.minute > this.start + this.span)
      this.start = Math.floor(this.data.minute / this.span) * this.span;
    const bar = root.createDiv({ cls: "ga-timeline" });
    this.time = bar.createEl("button", { cls: "ga-clock", text: stamp(this.data) });
    this.time.title = "\u0418\u0437\u043C\u0435\u043D\u0438\u0442\u044C \u0434\u0430\u0442\u0443 \u0438 \u0432\u0440\u0435\u043C\u044F \u043A\u0430\u043C\u043F\u0430\u043D\u0438\u0438";
    this.time.onclick = () => {
      const dialog = new Dialog(this.app, "\u0414\u0430\u0442\u0430 \u0438 \u0432\u0440\u0435\u043C\u044F \u043A\u0430\u043C\u043F\u0430\u043D\u0438\u0438");
      const minute = this.data.minute;
      const today = Math.floor(minute / 1440);
      const date = dialog.input("\u0418\u0433\u0440\u043E\u0432\u0430\u044F \u0434\u0430\u0442\u0430", calendarDate(this.data.epoch, today));
      date.type = "date";
      const mode = dialog.pick(
        "\u041A\u0430\u043B\u0435\u043D\u0434\u0430\u0440\u044C",
        [
          ["set", "\u041D\u0430\u0437\u043D\u0430\u0447\u0438\u0442\u044C \u0434\u0430\u0442\u0443 \u0442\u0435\u043A\u0443\u0449\u0435\u043C\u0443 \u0434\u043D\u044E"],
          ["jump", "\u041F\u0435\u0440\u0435\u043C\u043E\u0442\u0430\u0442\u044C \u043A \u0432\u044B\u0431\u0440\u0430\u043D\u043D\u043E\u0439 \u0434\u0430\u0442\u0435"]
        ],
        "set"
      );
      dialog.help(
        "\u0414\u0435\u043D\u044C 1 \u2014 " + stamp(this.data, 0, false).split(" \xB7 ")[0] + ". \u041D\u0430\u0437\u043D\u0430\u0447\u0435\u043D\u0438\u0435 \u0434\u0430\u0442\u044B \u0441\u0434\u0432\u0438\u0433\u0430\u0435\u0442 \u043A\u0430\u043B\u0435\u043D\u0434\u0430\u0440\u044C \u0432\u0441\u0435\u0439 \u043A\u0430\u043C\u043F\u0430\u043D\u0438\u0438. \u041F\u0435\u0440\u0435\u043C\u043E\u0442\u043A\u0430 \u0434\u0432\u0438\u0433\u0430\u0435\u0442 \u0436\u0435\u0442\u043E\u043D\u044B."
      );
      const hour = dialog.input("\u0427\u0430\u0441\u044B", String(Math.floor(minute / 60) % 24));
      const mins = dialog.input("\u041C\u0438\u043D\u0443\u0442\u044B", String(Math.floor(minute) % 60));
      const seconds = dialog.input("\u0421\u0435\u043A\u0443\u043D\u0434\u044B", String(Math.round(minute * 60) % 60));
      dialog.submit("\u041F\u0440\u0438\u043C\u0435\u043D\u0438\u0442\u044C", () => {
        const time = asNumber(hour, 0, 23) * 60 + asNumber(mins, 0, 59) + asNumber(seconds, 0, 59) / 60;
        if (!/^\d{4}-/.test(date.value)) throw Error("\u0412\u044B\u0431\u0435\u0440\u0438\u0442\u0435 \u0434\u0430\u0442\u0443 \u0441 \u0433\u043E\u0434\u043E\u043C \u043E\u0442 0001 \u0434\u043E 9999");
        const day = mode.value === "set" ? today : (Date.parse(date.value) - Date.parse(this.data.epoch)) / 864e5;
        if (day < 0) throw Error("\u0414\u0430\u0442\u0430 \u0440\u0430\u043D\u044C\u0448\u0435 \u043D\u0430\u0447\u0430\u043B\u0430 \u043A\u0430\u043C\u043F\u0430\u043D\u0438\u0438. \u041D\u0430\u0437\u043D\u0430\u0447\u044C\u0442\u0435 \u0435\u0451 \u0442\u0435\u043A\u0443\u0449\u0435\u043C\u0443 \u0434\u043D\u044E.");
        if (mode.value === "set") this.data.epoch = calendarDate(date.value, -today);
        this.jump(day * 1440 + time, mode.value === "set" ? [] : void 0);
      });
    };
    const pause = button(bar, "\u041E\u0441\u0442\u0430\u043D\u043E\u0432\u043A\u0438 \u0432\u0440\u0435\u043C\u0435\u043D\u0438", "circle-pause", () => timeOptions(this.plugin), true);
    pause.setAttribute("aria-pressed", String(this.data.pauseEvents !== false));
    const shift = (direction) => {
      const next = Math.max(0, this.start + direction * this.span);
      const minute = this.data.minute + next - this.start;
      this.start = next;
      this.jump(next === 0 && minute === this.data.minute && direction < 0 ? 0 : minute);
    };
    button(bar, "\u041F\u0440\u0435\u0434\u044B\u0434\u0443\u0449\u0438\u0439 \u0438\u043D\u0442\u0435\u0440\u0432\u0430\u043B", "chevron-left", () => shift(-1), true);
    const track = bar.createDiv({ cls: "ga-track" });
    this.slider = track.createEl("input", {
      type: "range",
      attr: { step: "1", "aria-label": "\u0412\u0440\u0435\u043C\u044F \u043A\u0430\u043C\u043F\u0430\u043D\u0438\u0438" }
    });
    this.startLabel = track.createSpan();
    this.endLabel = track.createSpan();
    let scrub;
    this.slider.oninput = () => {
      scrub ??= { origin: this.data.minute, stops: stopsFor(this.plugin) };
      const target = Number(this.slider.value) / 60;
      this.data.minute = nextStops(scrub.stops, scrub.origin, target)[0]?.at ?? target;
      this.draw();
    };
    this.slider.onchange = () => {
      const target = Number(this.slider.value) / 60;
      if (scrub) this.data.minute = scrub.origin;
      const events = scrub?.stops;
      scrub = void 0;
      this.jump(target, events);
    };
    this.range();
    button(bar, "\u0421\u043B\u0435\u0434\u0443\u044E\u0449\u0438\u0439 \u0438\u043D\u0442\u0435\u0440\u0432\u0430\u043B", "chevron-right", () => shift(1), true);
    const spans = [
      ["1", "\u041C\u0438\u043D\u0443\u0442\u0430"],
      ["10", "10 \u043C\u0438\u043D\u0443\u0442"],
      ["60", "\u0427\u0430\u0441"],
      ["1440", "\u0421\u0443\u0442\u043A\u0438"],
      ["10080", "\u041D\u0435\u0434\u0435\u043B\u044F"],
      ["43200", "30 \u0434\u043D\u0435\u0439"]
    ];
    if (!spans.some(([value]) => +value === this.span)) spans.push([String(this.span), "\u0414\u043E \u043F\u0440\u0438\u0431\u044B\u0442\u0438\u044F"]);
    const span = select(bar, spans, String(this.span));
    span.onchange = () => {
      this.span = Number(span.value);
      this.start = Math.floor(this.data.minute / this.span) * this.span;
      this.range();
    };
  }
};

// src/sidebar.ts
var import_obsidian13 = require("obsidian");
var SIDE = "gurps-navigation";
function emptySheet(name) {
  return sheetText(name, crypto.randomUUID(), newBody(blank(name)));
}
function newCharacter(plugin, folder) {
  const d = new Dialog(plugin.app, "\u041D\u043E\u0432\u044B\u0439 \u043B\u0438\u0441\u0442 \u043F\u0435\u0440\u0441\u043E\u043D\u0430\u0436\u0430");
  const input = d.input("\u0418\u043C\u044F \u043F\u0435\u0440\u0441\u043E\u043D\u0430\u0436\u0430", "", "\u041D\u043E\u0432\u044B\u0439 \u043F\u0435\u0440\u0441\u043E\u043D\u0430\u0436");
  d.help("\u041F\u0430\u043F\u043A\u0430 \xB7 " + (folder?.path ?? "\u041F\u0435\u0440\u0441\u043E\u043D\u0430\u0436\u0438"));
  d.submit("\u0421\u043E\u0437\u0434\u0430\u0442\u044C \u043B\u0438\u0441\u0442", async () => {
    const name = input.value.trim() || "\u041D\u043E\u0432\u044B\u0439 \u043F\u0435\u0440\u0441\u043E\u043D\u0430\u0436";
    const path2 = await plugin.sheetPath(name, folder?.path);
    const file = await plugin.app.vault.create(path2 + ".md", emptySheet(name));
    await plugin.openNote(file.path, "tab");
  });
}
async function convert(plugin, file) {
  try {
    await plugin.app.vault.process(file, (text) => {
      if (text.trim()) throw Error("\u0412 \u0437\u0430\u043C\u0435\u0442\u043A\u0435 \u0443\u0436\u0435 \u0435\u0441\u0442\u044C \u0442\u0435\u043A\u0441\u0442. \u0421\u043E\u0437\u0434\u0430\u0439\u0442\u0435 \u043E\u0442\u0434\u0435\u043B\u044C\u043D\u044B\u0439 \u043B\u0438\u0441\u0442.");
      return emptySheet(file.basename);
    });
    await plugin.openNote(file.path, "tab");
  } catch (e) {
    new import_obsidian13.Notice(e instanceof Error ? e.message : String(e));
  }
}
function registerNavigation(plugin) {
  const ws = plugin.app.workspace;
  plugin.registerView(SIDE, (leaf) => new Sidebar(leaf, plugin));
  async function show(reveal = true) {
    let leaf = ws.getLeavesOfType(SIDE)[0];
    if (!leaf) {
      const left = ws.getLeftLeaf(false);
      if (!left) return;
      leaf = left;
      await leaf.setViewState({ type: SIDE, active: reveal });
    }
    if (reveal) await ws.revealLeaf(leaf);
  }
  plugin.addRibbonIcon("panels-top-left", "GURPS \xB7 \u041F\u0430\u043D\u0435\u043B\u044C \u043C\u0430\u0441\u0442\u0435\u0440\u0430", () => void show());
  plugin.addCommand({ id: "panel", name: "\u041E\u0442\u043A\u0440\u044B\u0442\u044C \u043F\u0430\u043D\u0435\u043B\u044C \u043C\u0430\u0441\u0442\u0435\u0440\u0430", callback: () => void show() });
  plugin.addCommand({
    id: "blank",
    name: "\u0421\u043E\u0437\u0434\u0430\u0442\u044C \u043F\u0443\u0441\u0442\u043E\u0439 \u043B\u0438\u0441\u0442 \u043F\u0435\u0440\u0441\u043E\u043D\u0430\u0436\u0430",
    callback: () => newCharacter(plugin)
  });
  ws.onLayoutReady(() => void show(false));
  plugin.registerEvent(
    ws.on("file-menu", (menu, target) => {
      const folder = target instanceof import_obsidian13.TFolder ? target : target.parent;
      menu.addItem(
        (i) => i.setTitle("\u0421\u043E\u0437\u0434\u0430\u0442\u044C \u043F\u0443\u0441\u0442\u043E\u0439 \u043B\u0438\u0441\u0442 GURPS").setIcon("user-plus").setSection("action").onClick(() => newCharacter(plugin, folder ?? void 0))
      );
      if (!(target instanceof import_obsidian13.TFile) || target.extension !== "md") return;
      if (plugin.sheetId(target))
        menu.addItem(
          (i) => i.setTitle("\u0420\u0435\u0434\u0430\u043A\u0442\u0438\u0440\u043E\u0432\u0430\u0442\u044C \u043F\u0435\u0440\u0441\u043E\u043D\u0430\u0436\u0430").setIcon("user-pen").onClick(() => void editSheet(plugin, target))
        );
      else if (!target.stat.size)
        menu.addItem(
          (i) => i.setTitle("\u041F\u0440\u0435\u0432\u0440\u0430\u0442\u0438\u0442\u044C \u0432 \u043B\u0438\u0441\u0442 GURPS").setIcon("book-user").onClick(() => void convert(plugin, target))
        );
    })
  );
  plugin.registerEvent(
    ws.on("editor-menu", (menu, editor, view) => {
      const file = view.file;
      if (file && !editor.getValue().trim())
        menu.addItem(
          (i) => i.setTitle("\u041F\u0440\u0435\u0432\u0440\u0430\u0442\u0438\u0442\u044C \u0432 \u043B\u0438\u0441\u0442 GURPS").setIcon("book-user").onClick(() => void convert(plugin, file))
        );
    })
  );
}
var Sidebar = class extends import_obsidian13.ItemView {
  constructor(leaf, plugin) {
    super(leaf);
    this.plugin = plugin;
  }
  plugin;
  list;
  search;
  getViewType() {
    return SIDE;
  }
  getIcon() {
    return "panels-top-left";
  }
  getDisplayText() {
    return "GURPS \xB7 \u041F\u0430\u043D\u0435\u043B\u044C \u043C\u0430\u0441\u0442\u0435\u0440\u0430";
  }
  async onOpen() {
    const root = this.contentEl;
    root.empty();
    root.addClass("ga-side");
    const brand = root.createDiv({ cls: "ga-brand" });
    brand.createEl("strong", { text: "GURPS" });
    brand.createSpan({ text: "Atlas" });
    const nav = root.createDiv({ cls: "ga-nav" });
    button(nav, "\u041A\u0430\u0440\u0442\u0430 \u043C\u0438\u0440\u0430", "map", () => void this.plugin.show());
    button(nav, "\u0414\u043E\u0441\u043A\u0430 \u043C\u0430\u0441\u0442\u0435\u0440\u0430", "panels-top-left", () => void this.plugin.board());
    button(nav, "\u041F\u043B\u0430\u043D \u043A\u0430\u043C\u043F\u0430\u043D\u0438\u0438", "gantt-chart", () => void showPlan(this.plugin));
    button(nav, "\u0412\u0441\u0442\u0440\u0435\u0447\u0438", "swords", () => encounters(this.plugin));
    button(nav, "\u0420\u0435\u0434\u0430\u043A\u0442\u043E\u0440 \u043B\u0438\u0441\u0442\u043E\u0432", "book-user", () => sheetPicker(this.plugin));
    button(nav, "\u0411\u0438\u0431\u043B\u0438\u043E\u0442\u0435\u043A\u0430", "library", () => library(this.plugin));
    button(nav, "\u0411\u0440\u043E\u0441\u0438\u0442\u044C \u043A\u0443\u0431\u0438\u043A\u0438", "dices", () => this.plugin.dice());
    const actions = root.createDiv({ cls: "ga-side-actions" });
    button(actions, "\u0421\u043E\u0437\u0434\u0430\u0442\u044C \u043B\u0438\u0441\u0442", "user-plus", () => void editSheet(this.plugin)).addClass("mod-cta");
    button(actions, "\u0418\u043C\u043F\u043E\u0440\u0442 \u0438\u0437 GMentor", "download", () => this.plugin.character(true));
    const heading = root.createDiv({ cls: "ga-directory" });
    heading.createEl("strong", { text: "\u041F\u0435\u0440\u0441\u043E\u043D\u0430\u0436\u0438", cls: "ga-caption" });
    button(heading, "\u041D\u043E\u0432\u0430\u044F \u043F\u0430\u043F\u043A\u0430", "folder-plus", () => this.createDir(), true);
    this.dropTarget(heading, "\u041F\u0435\u0440\u0441\u043E\u043D\u0430\u0436\u0438");
    this.search = root.createEl("input", {
      type: "search",
      placeholder: "\u041D\u0430\u0439\u0442\u0438 \u043F\u0435\u0440\u0441\u043E\u043D\u0430\u0436\u0430",
      attr: { "aria-label": "\u041F\u043E\u0438\u0441\u043A \u043F\u0435\u0440\u0441\u043E\u043D\u0430\u0436\u0435\u0439" }
    });
    this.list = root.createDiv({ cls: "ga-side-list" });
    this.search.oninput = () => this.update();
    this.registerEvent(
      this.app.metadataCache.on("changed", (file) => {
        if (this.plugin.sheetId(file) || this.files.has(file)) this.update();
      })
    );
    this.registerEvent(
      this.app.vault.on("create", (f) => {
        if (f instanceof import_obsidian13.TFolder) this.update();
      })
    );
    this.registerEvent(this.app.vault.on("delete", () => this.update()));
    this.registerEvent(this.app.vault.on("rename", () => this.update()));
    this.registerEvent(this.app.workspace.on("file-open", () => this.update()));
    this.registerEvent(this.app.metadataCache.on("resolved", () => this.update()));
    this.update();
  }
  files = /* @__PURE__ */ new Set();
  closed = /* @__PURE__ */ new Set();
  createDir(parent = "\u041F\u0435\u0440\u0441\u043E\u043D\u0430\u0436\u0438") {
    const d = new Dialog(this.app, "\u041D\u043E\u0432\u0430\u044F \u043F\u0430\u043F\u043A\u0430 \u043F\u0435\u0440\u0441\u043E\u043D\u0430\u0436\u0435\u0439");
    const name = d.input("\u041D\u0430\u0437\u0432\u0430\u043D\u0438\u0435");
    const color = colorPicker(d);
    d.help("\u0412\u043D\u0443\u0442\u0440\u0438 \xB7 " + parent);
    d.submit("\u0421\u043E\u0437\u0434\u0430\u0442\u044C", async () => {
      const value = name.value.trim();
      if (!value || /[\\/:*?"<>|[\]#^\p{Cc}]/u.test(value) || value.startsWith(".") || value.endsWith("."))
        throw Error("\u041F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u043D\u0430\u0437\u0432\u0430\u043D\u0438\u0435 \u043F\u0430\u043F\u043A\u0438");
      const path2 = parent + "/" + value;
      if (this.app.vault.getAbstractFileByPath(path2)) throw Error("\u041F\u0430\u043F\u043A\u0430 \u0443\u0436\u0435 \u0441\u0443\u0449\u0435\u0441\u0442\u0432\u0443\u0435\u0442");
      if (!this.app.vault.getAbstractFileByPath(parent)) await this.app.vault.createFolder(parent);
      this.closed.delete(parent);
      await this.app.vault.createFolder(path2);
      if (color()) this.folderColor(path2, color());
      this.update();
    });
  }
  folderColor(dir, value) {
    const colors = this.plugin.data.folderColors ??= {};
    if (value) colors[dir] = value;
    else delete colors[dir];
    this.plugin.save();
    this.update();
  }
  async move(f, dir) {
    const path2 = dir + "/" + f.name;
    if (f.path === path2) return;
    if (this.app.vault.getAbstractFileByPath(path2)) throw Error("\u0412 \u044D\u0442\u043E\u0439 \u043F\u0430\u043F\u043A\u0435 \u0443\u0436\u0435 \u0435\u0441\u0442\u044C " + f.name);
    if (!this.app.vault.getAbstractFileByPath(dir)) await this.app.vault.createFolder(dir);
    this.closed.delete(dir);
    await this.app.fileManager.renameFile(f, path2);
    this.update();
  }
  dropTarget(el, dir) {
    el.ondragover = (e) => {
      if (e.dataTransfer?.types.includes("text/x-atlas-file")) {
        e.preventDefault();
        el.addClass("ga-over");
      }
    };
    el.ondragleave = () => el.removeClass("ga-over");
    el.ondrop = (e) => {
      el.removeClass("ga-over");
      const file = this.app.vault.getFileByPath(e.dataTransfer?.getData("text/x-atlas-file") || "");
      if (!file || !this.files.has(file)) return;
      e.preventDefault();
      void this.move(file, dir).catch((err) => new import_obsidian13.Notice(String(err)));
    };
  }
  menu(file, event) {
    event.preventDefault();
    const menu = new import_obsidian13.Menu();
    menu.addItem(
      (i) => i.setTitle("\u041F\u0435\u0440\u0435\u043C\u0435\u0441\u0442\u0438\u0442\u044C \u0432 \u043F\u0430\u043F\u043A\u0443").setIcon("folder-input").onClick(() => {
        const d = new Dialog(this.app, "\u041F\u0435\u0440\u0435\u043C\u0435\u0441\u0442\u0438\u0442\u044C \xB7 " + file.basename);
        const folders = /* @__PURE__ */ new Set([
          "\u041F\u0435\u0440\u0441\u043E\u043D\u0430\u0436\u0438",
          ...this.app.vault.getAllFolders().filter((f) => f.path.startsWith("\u041F\u0435\u0440\u0441\u043E\u043D\u0430\u0436\u0438/")).map((f) => f.path)
        ]);
        const dest = d.pick(
          "\u041F\u0430\u043F\u043A\u0430",
          [...folders].sort().map((v) => [v, v]),
          "\u041F\u0435\u0440\u0441\u043E\u043D\u0430\u0436\u0438"
        );
        d.submit("\u041F\u0435\u0440\u0435\u043C\u0435\u0441\u0442\u0438\u0442\u044C", () => this.move(file, dest.value));
      })
    );
    menu.addItem(
      (i) => i.setTitle("\u0423\u0434\u0430\u043B\u0438\u0442\u044C \u043F\u0435\u0440\u0441\u043E\u043D\u0430\u0436\u0430").setIcon("trash-2").onClick(() => {
        const d = new Dialog(this.app, "\u0423\u0434\u0430\u043B\u0438\u0442\u044C \u043F\u0435\u0440\u0441\u043E\u043D\u0430\u0436\u0430?");
        const original = file.path;
        const count = this.plugin.data.maps.flatMap((m) => m.actors).filter((a) => a.file === file.path || a.sheetId === this.plugin.sheetId(file)).length;
        d.help(
          "\u0424\u0430\u0439\u043B \xAB" + original + "\xBB \u0431\u0443\u0434\u0435\u0442 \u0443\u0434\u0430\u043B\u0451\u043D \u0441\u043E\u0433\u043B\u0430\u0441\u043D\u043E \u043D\u0430\u0441\u0442\u0440\u043E\u0439\u043A\u0430\u043C Obsidian. \u041F\u043E\u0440\u0442\u0440\u0435\u0442 \u043E\u0441\u0442\u0430\u043D\u0435\u0442\u0441\u044F." + (count ? " \u0422\u043E\u043A\u0435\u043D\u044B \u043D\u0430 \u043A\u0430\u0440\u0442\u0430\u0445 (" + count + ") \u0441\u043E\u0445\u0440\u0430\u043D\u044F\u0442 \u043F\u0430\u0440\u0430\u043C\u0435\u0442\u0440\u044B, \u043D\u043E \u043F\u043E\u0442\u0435\u0440\u044F\u044E\u0442 \u0441\u0432\u044F\u0437\u044C \u0441 \u043B\u0438\u0441\u0442\u043E\u043C." : "")
        );
        d.submit(
          "\u0423\u0434\u0430\u043B\u0438\u0442\u044C \u043B\u0438\u0441\u0442",
          async () => {
            if (this.app.vault.getFileByPath(original) !== file || !this.plugin.sheetId(file))
              throw Error("\u041B\u0438\u0441\u0442 \u0431\u044B\u043B \u0438\u0437\u043C\u0435\u043D\u0451\u043D \u0438\u043B\u0438 \u043F\u0435\u0440\u0435\u043C\u0435\u0449\u0451\u043D");
            if (!await this.app.fileManager.trashFile(file)) throw Error("\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0443\u0434\u0430\u043B\u0438\u0442\u044C \u043B\u0438\u0441\u0442");
            this.update();
            this.plugin.refresh();
          },
          true
        );
      })
    );
    menu.showAtMouseEvent(event);
  }
  update() {
    const query = this.search.value.toLowerCase().trim();
    const files = this.app.vault.getMarkdownFiles().filter((f) => this.plugin.sheetId(f));
    this.files = new Set(files);
    this.list.empty();
    const folders = this.app.vault.getAllFolders().filter((f) => f.path.startsWith("\u041F\u0435\u0440\u0441\u043E\u043D\u0430\u0436\u0438/"));
    const paths = /* @__PURE__ */ new Map([
      ["\u041F\u0435\u0440\u0441\u043E\u043D\u0430\u0436\u0438", this.list],
      ["/", this.list]
    ]);
    const branch = (dir) => {
      const existing = paths.get(dir);
      if (existing) return existing;
      const slash = dir.lastIndexOf("/");
      const parent = slash < 0 ? this.list : branch(dir.slice(0, slash));
      const wrap = parent.createDiv({ cls: "ga-directory-wrap" });
      const head = wrap.createDiv({ cls: "ga-directory" });
      const collapsed = this.closed.has(dir) && !query;
      const label2 = button(head, dir.slice(slash + 1), collapsed ? "folder" : "folder-open", () => {
        if (collapsed) this.closed.delete(dir);
        else this.closed.add(dir);
        this.update();
      });
      label2.title = dir;
      label2.setAttribute("aria-expanded", String(!collapsed));
      const color = this.plugin.data.folderColors?.[dir];
      tint(head, color);
      button(
        head,
        "\u0426\u0432\u0435\u0442 \u043F\u0430\u043F\u043A\u0438",
        "palette",
        () => {
          const d = new Dialog(this.app, "\u0426\u0432\u0435\u0442 \xB7 " + dir.slice(slash + 1));
          const pick = colorPicker(d, color);
          d.submit("\u0421\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C", () => this.folderColor(dir, pick()));
        },
        true
      );
      this.dropTarget(head, dir);
      if (dir.startsWith("\u041F\u0435\u0440\u0441\u043E\u043D\u0430\u0436\u0438/")) {
        button(
          head,
          "\u041F\u0443\u0441\u0442\u043E\u0439 \u043B\u0438\u0441\u0442 \u0432 \u043F\u0430\u043F\u043A\u0435",
          "user-plus",
          () => newCharacter(this.plugin, this.app.vault.getFolderByPath(dir) ?? void 0),
          true
        );
        button(head, "\u0412\u043B\u043E\u0436\u0435\u043D\u043D\u0430\u044F \u043F\u0430\u043F\u043A\u0430", "folder-plus", () => this.createDir(dir), true);
      }
      const inner = wrap.createDiv({ cls: "ga-people" });
      inner.hidden = !!collapsed;
      paths.set(dir, inner);
      return inner;
    };
    if (!query)
      for (const folder of folders.sort((a, b) => a.path.localeCompare(b.path, "ru"))) branch(folder.path);
    for (const f of files.sort((a, b) => a.path.localeCompare(b.path, "ru"))) {
      if (!f.path.slice(0, -3).toLowerCase().includes(query)) continue;
      const row = branch(f.parent?.path ?? "/").createDiv({ cls: "ga-person" });
      row.draggable = true;
      row.ondragstart = (e) => e.dataTransfer?.setData("text/x-atlas-file", f.path);
      row.oncontextmenu = (e) => this.menu(f, e);
      row.toggleClass("is-active", this.app.workspace.getActiveFile() === f);
      const open = button(row, f.basename, "", () => void this.plugin.openNote(f.path, "tab"));
      open.title = f.path;
      const path2 = this.plugin.portraitPath(f);
      const portrait = path2 && this.app.vault.getFileByPath(path2);
      const avatar = open.createSpan({ cls: "ga-mini" });
      if (portrait) avatar.createEl("img", { attr: { src: this.app.vault.getResourcePath(portrait) } });
      else avatar.setText(f.basename.slice(0, 1).toUpperCase());
      open.prepend(avatar);
      button(row, "\u0420\u0435\u0434\u0430\u043A\u0442\u0438\u0440\u043E\u0432\u0430\u0442\u044C \xB7 " + f.basename, "pencil", () => void editSheet(this.plugin, f), true);
      const more = button(row, "\u0414\u0435\u0439\u0441\u0442\u0432\u0438\u044F \xB7 " + f.basename, "ellipsis", () => {
      }, true);
      more.onclick = (e) => this.menu(f, e);
    }
    if (!this.list.children.length)
      this.list.createDiv({
        cls: "ga-hint",
        text: query ? "\u0421\u043E\u0432\u043F\u0430\u0434\u0435\u043D\u0438\u0439 \u043D\u0435\u0442" : "\u0421\u043E\u0437\u0434\u0430\u0439\u0442\u0435 \u043F\u0435\u0440\u0432\u044B\u0439 \u043B\u0438\u0441\u0442 \u0438\u043B\u0438 \u0438\u043C\u043F\u043E\u0440\u0442\u0438\u0440\u0443\u0439\u0442\u0435 \u043F\u0435\u0440\u0441\u043E\u043D\u0430\u0436\u0430."
      });
  }
};

// src/character-view.ts
var import_obsidian14 = require("obsidian");

// src/dependencies.ts
var range = (min, max) => min === max ? String(min) : min + "\u2013" + max;
var signed = (n) => n > 0 ? "+" + n : String(n);
function readable(entry) {
  const skill = training(entry.value);
  if (skill) return skill.attribute + " / " + skill.difficulty + " \xB7 " + skill.points + " \u043E\u0447\u043A.";
  return entry.value.replace(/^@/, "");
}
function requirementSources(req) {
  return req.children?.flatMap(requirementSources) ?? req.names ?? [];
}
function formulaSources(formula2) {
  return formula2.match(/\b(ST|DX|IQ|HT|WILL|PER|HP|FP)\b|Скорость/g) ?? [];
}
function connections(sheet, low, high, focus) {
  const links = [];
  function add(from, to, detail, disabled = false, sources = [from]) {
    links.push({ from, to, detail, disabled, sources });
  }
  const items = [...sheet.traits, ...sheet.gear];
  for (const e of sheet.effects) {
    const item = items.find((t) => traitName(t) === e.source);
    const active = item && !item.startsWith(inactive);
    const level = traitLevel(item ?? "");
    const amount = e.perLevel ? signed(e.amount) + " \xD7 " + level + " = " + signed(e.amount * level) : signed(e.amount);
    add(e.source, activeName(e.target), active ? amount : "\u041E\u0442\u043A\u043B\u044E\u0447\u0435\u043D\u043E \xB7 " + amount, !active);
  }
  const defaults = {
    ST: "10",
    DX: "10",
    IQ: "10",
    HT: "10",
    HP: "ST",
    FP: "HT",
    WILL: "IQ",
    PER: "IQ",
    \u0421\u043A\u043E\u0440\u043E\u0441\u0442\u044C: "(DX + HT) / 4",
    \u0425\u043E\u0434: "\u0421\u043A\u043E\u0440\u043E\u0441\u0442\u044C",
    \u0423\u043A\u043B\u043E\u043D\u0435\u043D\u0438\u0435: "\u0421\u043A\u043E\u0440\u043E\u0441\u0442\u044C + 3",
    DR: "0"
  };
  for (const [key, formula2] of Object.entries(defaults)) {
    const raw = sheet.stats[key] || "";
    const from = raw.match(/^[+-]/) ? formula2 + " " + raw : raw || formula2;
    const sources = formulaSources(from);
    const display = sources.length ? from : "\u0411\u0430\u0437\u0430 " + from;
    add(display, key, range(low.stats[key], high.stats[key]), false, sources);
  }
  const rows = groups.flatMap((g) => sheet.lists[g]);
  for (const [i, entry] of rows.entries()) {
    const name = activeName(entry.name), disabled = entry.name.startsWith(inactive);
    const ref = entry.value.match(/^@(.+?)([+-]\d+)?$/);
    add(
      readable(entry),
      name,
      range(+low.rolls[i].value, +high.rolls[i].value),
      disabled,
      ref ? [ref[1]] : formulaSources(entry.value)
    );
    if (entry.requires) {
      const unmet = low.warnings.some((w) => w.startsWith(entry.name + " \u2014 \u0442\u0440\u0435\u0431\u0443\u0435\u0442\u0441\u044F"));
      add(
        requirementLabel(entry.requires),
        name,
        unmet ? "\u0422\u0440\u0435\u0431\u043E\u0432\u0430\u043D\u0438\u0435 \u043D\u0435 \u0432\u044B\u043F\u043E\u043B\u043D\u0435\u043D\u043E" : "\u0422\u0440\u0435\u0431\u043E\u0432\u0430\u043D\u0438\u0435 \u0432\u044B\u043F\u043E\u043B\u043D\u0435\u043D\u043E",
        unmet,
        requirementSources(entry.requires)
      );
    }
    for (const d of entry.defaults ?? []) add(d.name, name, "\u041F\u043E \u0443\u043C\u043E\u043B\u0447\u0430\u043D\u0438\u044E " + signed(d.modifier), disabled);
  }
  if (!focus) return links;
  const upstream = /* @__PURE__ */ new Set([focus]), downstream = /* @__PURE__ */ new Set([focus]);
  for (const target of upstream) {
    for (const edge of links) if (edge.to === target) for (const key of edge.sources) upstream.add(key);
  }
  for (const source of downstream) {
    for (const edge of links) if (edge.sources.includes(source)) downstream.add(edge.to);
  }
  return links.filter((edge) => upstream.has(edge.to) || edge.sources.some((key) => downstream.has(key)));
}

// src/character-view.ts
var pages = ["\u041B\u0438\u0441\u0442", "\u0421\u043D\u0430\u0440\u044F\u0436\u0435\u043D\u0438\u0435", "\u0421\u0432\u044F\u0437\u0438", "\u041F\u0440\u043E\u0444\u0438\u043B\u044C"];
var statTitles = {
  ST: "\u0421\u0438\u043B\u0430",
  DX: "\u041B\u043E\u0432\u043A\u043E\u0441\u0442\u044C",
  IQ: "\u0418\u043D\u0442\u0435\u043B\u043B\u0435\u043A\u0442",
  HT: "\u0417\u0434\u043E\u0440\u043E\u0432\u044C\u0435",
  WILL: "\u0412\u043E\u043B\u044F",
  PER: "\u0412\u043E\u0441\u043F\u0440\u0438\u044F\u0442\u0438\u0435",
  DR: "\u0417\u0430\u0449\u0438\u0442\u0430"
};
function icon(parent, name) {
  (0, import_obsidian14.setIcon)(parent.createSpan({ cls: "ga-symbol" }), name);
}
function toggle(parent, label2, on, change) {
  const box = parent.createEl("input", {
    type: "checkbox",
    cls: "ga-switch",
    attr: { "aria-label": label2, title: "\u0423\u0447\u0438\u0442\u044B\u0432\u0430\u0442\u044C \xB7 " + label2 }
  });
  box.checked = on;
  box.onchange = () => change(box.checked);
}
function groupTitle(parent, title, symbol, edit) {
  const bar = parent.createDiv({ cls: "ga-section-head" });
  icon(bar, symbol);
  bar.createEl("strong", { text: title });
  button(bar, "\u0420\u0435\u0434\u0430\u043A\u0442\u0438\u0440\u043E\u0432\u0430\u0442\u044C \xB7 " + title, "pencil", edit, true);
}
function registerCharacterSheets(plugin) {
  const states2 = /* @__PURE__ */ new WeakMap();
  plugin.registerMarkdownCodeBlockProcessor("gurps-sheet", (source, el, ctx) => {
    const file = plugin.app.vault.getFileByPath(ctx.sourcePath);
    if (!file) return;
    const prefs = states2.get(file) ?? { page: "\u041B\u0438\u0441\u0442", search: "", scroll: {}, focus: "" };
    states2.set(file, prefs);
    const view = new CharacterView(plugin, file, el, prefs);
    view.render(source);
  });
}
var CharacterView = class {
  constructor(plugin, file, root, prefs) {
    this.plugin = plugin;
    this.file = file;
    this.root = root;
    this.prefs = prefs;
    root.addClass("ga-sheet");
    root.addEventListener("mousedown", (e) => e.stopPropagation());
    root.addEventListener("click", (e) => e.stopPropagation());
  }
  plugin;
  file;
  root;
  prefs;
  sheet;
  low;
  high;
  all = [];
  area;
  source = "";
  busy = false;
  edit(page = "\u041F\u0435\u0440\u0441\u043E\u043D\u0430\u0436") {
    void editSheet(this.plugin, this.file, page);
  }
  async change(apply) {
    if (this.busy) return;
    this.busy = true;
    this.root.setAttribute("aria-busy", "true");
    try {
      const updated = await this.plugin.app.vault.process(this.file, (text) => {
        const region2 = sheetRegion(text);
        if (!region2 || region2.body.trim().replace(/\r/g, "") !== this.source.trim().replace(/\r/g, ""))
          throw Error("\u041B\u0438\u0441\u0442 \u043E\u0431\u043D\u043E\u0432\u043B\u0451\u043D \u0432 \u0434\u0440\u0443\u0433\u043E\u043C \u043E\u043A\u043D\u0435. \u041F\u043E\u0432\u0442\u043E\u0440\u0438\u0442\u0435 \u0438\u0437\u043C\u0435\u043D\u0435\u043D\u0438\u0435.");
        const doc = readSheet(text, this.file.basename);
        apply(doc.sheet);
        return doc.write(doc.sheet);
      });
      const region = sheetRegion(updated);
      if (region && this.root.isConnected) this.render(region.body);
    } catch (e) {
      new import_obsidian14.Notice(e instanceof Error ? e.message : String(e));
      if (this.root.isConnected) this.render(this.source);
    } finally {
      this.busy = false;
      this.root.removeAttribute("aria-busy");
    }
  }
  render(source) {
    this.source = source;
    this.root.empty();
    try {
      this.sheet = readSheet(source, this.file.basename).sheet;
      this.low = instantiate(this.sheet, () => 0);
      this.high = instantiate(this.sheet, () => 1 - Number.EPSILON);
      this.all = groups.flatMap((g) => this.sheet.lists[g]);
      this.header();
      this.attributes();
      const nav = this.root.createDiv({ cls: "ga-sheet-nav" });
      for (const page of pages) {
        const tab = button(nav, page, "", () => {
          this.prefs.page = page;
          this.prefs.search = "";
          this.prefs.focus = "";
          this.render(this.source);
        });
        tab.setAttribute("aria-pressed", String(page === this.prefs.page));
      }
      if (this.prefs.page !== "\u041F\u0440\u043E\u0444\u0438\u043B\u044C") {
        const search = nav.createEl("input", {
          type: "search",
          value: this.prefs.search,
          placeholder: "\u041F\u043E\u0438\u0441\u043A",
          attr: { "aria-label": "\u041F\u043E\u0438\u0441\u043A \u043F\u043E \u043B\u0438\u0441\u0442\u0443" }
        });
        search.oninput = () => {
          this.prefs.search = search.value;
          this.prefs.focus = "";
          this.prefs.scroll = {};
          this.body();
        };
      }
      this.area = this.root.createDiv({ cls: "ga-sheet-body" });
      this.body();
    } catch (e) {
      this.root.createDiv({ cls: "ga-warnings", text: String(e) });
      button(this.root, "\u041E\u0442\u043A\u0440\u044B\u0442\u044C \u0440\u0435\u0434\u0430\u043A\u0442\u043E\u0440", "pencil", () => this.edit());
    }
  }
  header() {
    const s = this.sheet;
    const head = this.root.createDiv({ cls: "ga-identity" });
    const avatar = head.createDiv({ cls: "ga-avatar" });
    const vault = this.plugin.app.vault;
    const path2 = this.plugin.portraitPath(this.file) || this.source.match(/!\[\[([^|\]]+)/)?.[1];
    const img = typeof path2 === "string" && vault.getFileByPath(path2);
    if (img) avatar.createEl("img", { attr: { src: vault.getResourcePath(img), alt: s.name } });
    else icon(avatar, "user-round");
    const details = head.createDiv({ cls: "ga-bio" });
    const title = details.createDiv({ cls: "ga-title" });
    title.createEl("strong", { text: s.name });
    if (s.profile.\u041E\u0447\u043A\u0438) title.createSpan({ text: s.profile.\u041E\u0447\u043A\u0438 + " \u043E\u0447\u043A." });
    const meta = [s.profile.\u0418\u0433\u0440\u043E\u043A, s.profile.\u0420\u0430\u0441\u0430, s.profile.\u0422\u0423 ? "\u0422\u0423 " + s.profile.\u0422\u0423 : ""].filter(Boolean);
    if (meta.length) details.createDiv({ cls: "ga-subtle", text: meta.join(" \xB7 ") });
    const health2 = details.createDiv({ cls: "ga-pools" });
    for (const key of ["hp", "fp"]) {
      const pool = health2.createDiv({ cls: "ga-pool ga-" + key });
      const stat = key.toUpperCase();
      const max = this.low.stats[stat];
      const varying = max !== this.high.stats[stat];
      const text = varying ? range(max, this.high.stats[stat]) : this.low[key] + " / " + max;
      const adjust = (by) => void this.change((sheet) => {
        const value = Math.min(max, this.low[key] + by);
        sheet[key] = value === max ? "" : String(value);
      });
      pool.createEl("strong", { text: stat });
      if (!varying) button(pool, "\u0423\u043C\u0435\u043D\u044C\u0448\u0438\u0442\u044C " + stat, "minus", () => adjust(-1), true);
      pool.createSpan({ text });
      if (!varying)
        button(pool, "\u0412\u043E\u0441\u0441\u0442\u0430\u043D\u043E\u0432\u0438\u0442\u044C " + stat, "plus", () => adjust(1), true).disabled = this.low[key] >= max;
      const meter = pool.createDiv({ cls: "ga-meter" });
      meter.createDiv().style.width = (max ? Math.max(0, Math.min(1, this.low[key] / max)) * 100 : 0) + "%";
    }
    const actions = head.createDiv({ cls: "ga-sheet-actions" });
    button(actions, "\u0418\u0437\u043C\u0435\u043D\u0438\u0442\u044C", "pencil", () => this.edit()).addClass("mod-cta");
    button(actions, "\u041A\u0443\u0431\u0438\u043A\u0438", "dices", () => this.plugin.dice());
  }
  attributes() {
    const base = this.root.createDiv({ cls: "ga-stats" });
    const derived = this.root.createDiv({ cls: "ga-derived" });
    for (const key of ["ST", "DX", "IQ", "HT", "WILL", "PER", "\u0421\u043A\u043E\u0440\u043E\u0441\u0442\u044C", "\u0425\u043E\u0434", "\u0423\u043A\u043B\u043E\u043D\u0435\u043D\u0438\u0435", "DR"]) {
      const primary = ["ST", "DX", "IQ", "HT"].includes(key);
      const group = primary ? base : derived;
      const canRoll = !["\u0421\u043A\u043E\u0440\u043E\u0441\u0442\u044C", "\u0425\u043E\u0434", "DR"].includes(key);
      const block = group.createEl("button", { type: "button", cls: "ga-stat" });
      const label2 = statTitles[key] ?? key;
      block.title = canRoll ? "\u041F\u0440\u043E\u0432\u0435\u0440\u043A\u0430 \xB7 " + label2 : "\u041F\u043E\u043A\u0430\u0437\u0430\u0442\u044C \u0437\u0430\u0432\u0438\u0441\u0438\u043C\u043E\u0441\u0442\u0438 \xB7 " + label2;
      const caption = block.createSpan();
      if (primary) caption.createEl("b", { text: key });
      caption.createSpan({ text: label2 });
      block.createEl("strong", { text: range(this.low.stats[key], this.high.stats[key]) });
      if (primary) icon(block, "dices");
      block.onclick = () => canRoll ? this.plugin.dice(key, instantiate(this.sheet).stats[key]) : this.connections(key);
    }
    if (this.low.warnings.length) {
      const alerts = this.root.createEl("details", { cls: "ga-issues" });
      alerts.createEl("summary", { text: "\u041D\u0435\u0432\u044B\u043F\u043E\u043B\u043D\u0435\u043D\u043D\u044B\u0435 \u0442\u0440\u0435\u0431\u043E\u0432\u0430\u043D\u0438\u044F \xB7 " + this.low.warnings.length });
      for (const warning of this.low.warnings) alerts.createDiv({ text: warning });
    }
  }
  includes(...values) {
    return values.join(" ").toLowerCase().includes(this.prefs.search.trim().toLowerCase());
  }
  panel(caption, iconName, page) {
    const section = this.area.createDiv({ cls: "ga-section" });
    groupTitle(section, caption, iconName, () => this.edit(page));
    const list = section.createDiv({ cls: "ga-rows" });
    list.onscroll = () => {
      this.prefs.scroll[page] = list.scrollTop;
    };
    return list;
  }
  restore(list, key) {
    if (!list.children.length) {
      if (this.prefs.search) list.createDiv({ cls: "ga-empty", text: "\u0421\u043E\u0432\u043F\u0430\u0434\u0435\u043D\u0438\u0439 \u043D\u0435\u0442" });
      else button(list, "\u0414\u043E\u0431\u0430\u0432\u0438\u0442\u044C", "plus", () => this.edit(key)).addClass("ga-add");
    }
    list.scrollTop = this.prefs.scroll[key] ?? 0;
  }
  connections(target) {
    this.prefs.page = "\u0421\u0432\u044F\u0437\u0438";
    this.prefs.focus = target;
    this.prefs.search = "";
    this.render(this.source);
  }
  body() {
    this.area.empty();
    if (this.prefs.page === "\u041F\u0440\u043E\u0444\u0438\u043B\u044C") return this.profile();
    if (this.prefs.page === "\u0421\u0432\u044F\u0437\u0438") return this.dependencies();
    if (this.prefs.page === "\u0421\u043D\u0430\u0440\u044F\u0436\u0435\u043D\u0438\u0435") return this.items("gear");
    this.area.addClass("ga-columns");
    const col = this.area.createDiv({ cls: "ga-stack" });
    for (const group of groups) {
      if (!this.sheet.lists[group].length && group !== "\u041D\u0430\u0432\u044B\u043A\u0438" && !this.sheet.organization?.[group]?.folders.length)
        continue;
      this.skills(group);
      col.append(this.area.lastElementChild);
    }
    this.items("traits");
  }
  tree(list, key) {
    return folderControls(
      this.plugin.app,
      this.sheet,
      key,
      list.previousElementSibling,
      (apply) => void this.change((s) => apply(layout(s, key))),
      this.prefs.search.trim().toLowerCase()
    );
  }
  skills(group) {
    const list = this.panel(group, group === "\u0410\u0442\u0430\u043A\u0438" ? "swords" : "graduation-cap", group);
    this.tree(list, group)(list, this.sheet.lists[group].length, (box, i, showAll) => {
      const entry = this.sheet.lists[group][i];
      const name = activeName(entry.name);
      const description = readable(entry);
      if (!showAll && !this.includes(name, description)) return;
      const index = this.all.indexOf(entry);
      const active = !entry.name.startsWith(inactive);
      const row = box.createDiv({ cls: "ga-sheet-row" });
      row.toggleClass("is-off", !active);
      toggle(
        row,
        name,
        active,
        (on) => void this.change((s) => {
          s.lists[group][i].name = enabledName(entry.name, on);
        })
      );
      const info = row.createEl("button", {
        type: "button",
        cls: "ga-row-title",
        attr: { title: "\u0421\u0432\u044F\u0437\u0438 \xB7 " + name }
      });
      info.createSpan({ text: name });
      const bonuses = this.effectText(name);
      const issue = this.low.warnings.find((w) => w.startsWith(entry.name + " \u2014 "));
      info.createEl("small", { text: [description, ...bonuses].join(" \xB7 ") });
      if (issue) info.createEl("small", { cls: "ga-problem", text: issue.slice(entry.name.length + 3) });
      info.onclick = () => this.connections(name);
      const lo = +this.low.rolls[index].value, hi = +this.high.rolls[index].value;
      const roll2 = button(
        row,
        range(lo, hi),
        "dices",
        () => this.plugin.dice(name, +instantiate(this.sheet).rolls[index].value)
      );
      roll2.title = "\u0411\u0440\u043E\u0441\u0438\u0442\u044C 3d6 \xB7 " + name;
      roll2.setAttribute("aria-label", roll2.title);
      roll2.addClass("ga-throw");
      roll2.disabled = !active;
      if (entry.damage)
        button(row, entry.damage, "", () => this.plugin.damage(entry.damage)).disabled = !active;
    });
    this.restore(list, group);
  }
  items(key) {
    const traits = key === "traits", title = traits ? "\u0427\u0435\u0440\u0442\u044B" : "\u0421\u043D\u0430\u0440\u044F\u0436\u0435\u043D\u0438\u0435";
    const list = this.panel(title, traits ? "sparkles" : "backpack", title);
    this.tree(list, title)(list, this.sheet[key].length, (box, i, showAll) => {
      const item = this.sheet[key][i];
      const name = traitName(item);
      const notes = this.sheet.effects.filter((e) => e.source === name).map((e) => e.target + " " + signed(e.amount * (e.perLevel ? traitLevel(item) : 1)));
      if (!showAll && !this.includes(item, ...notes)) return;
      const active = !item.startsWith(inactive);
      const row = box.createDiv({ cls: "ga-sheet-row" });
      row.toggleClass("is-off", !active);
      toggle(
        row,
        name,
        active,
        (on) => void this.change((s) => {
          s[key][i] = enabledName(item, on);
          const lower = instantiate({ ...s, hp: "", fp: "" }, () => 0);
          for (const pool of ["hp", "fp"]) {
            if (!s[pool]) continue;
            const damage = this.low.stats[pool.toUpperCase()] - this.low[pool];
            s[pool] = damage ? String(lower[pool] - damage) : "";
          }
        })
      );
      const info = row.createEl("button", { type: "button", cls: "ga-row-title" });
      info.createSpan({ text: activeName(item) });
      if (notes.length) info.createEl("small", { text: notes.join(" \xB7 ") });
      info.onclick = () => this.connections(name);
      info.title = "\u041F\u043E\u043A\u0430\u0437\u0430\u0442\u044C \u0441\u0432\u044F\u0437\u0438 \xB7 " + name;
      if (notes.length) button(row, "\u0421\u0432\u044F\u0437\u0438 \xB7 " + name, "git-branch", () => this.connections(name), true);
    });
    this.restore(list, title);
  }
  effectText(name) {
    const items = [...this.sheet.traits, ...this.sheet.gear];
    const result = [];
    for (const effect2 of this.sheet.effects) {
      if (activeName(effect2.target) !== name) continue;
      const source = items.find((t) => traitName(t) === effect2.source && !t.startsWith(inactive));
      if (source)
        result.push(effect2.source + " " + signed(effect2.amount * (effect2.perLevel ? traitLevel(source) : 1)));
    }
    return result;
  }
  dependencies() {
    const list = this.panel("\u0417\u0430\u0432\u0438\u0441\u0438\u043C\u043E\u0441\u0442\u0438", "git-branch", "\u041C\u043E\u0434\u0438\u0444\u0438\u043A\u0430\u0442\u043E\u0440\u044B");
    const focus = this.prefs.focus;
    if (focus) button(list, focus, "x", () => this.connections("")).addClass("ga-reset");
    const rows = connections(this.sheet, this.low, this.high, focus).filter(
      (r) => this.includes(r.from, r.to, r.detail)
    );
    for (const { from, to, detail, disabled } of rows) {
      const row = list.createDiv({ cls: "ga-relation" });
      row.toggleClass("is-off", disabled);
      row.createSpan({ text: from });
      icon(row, "arrow-right");
      const target = button(row, to, "", () => this.connections(to));
      target.title = "\u0412\u0441\u0435 \u0441\u0432\u044F\u0437\u0438 \xB7 " + to;
      row.createEl("small", { text: detail });
    }
    if (!rows.length)
      list.createDiv({ cls: "ga-empty", text: focus ? "\u0414\u043B\u044F \u044D\u0442\u043E\u0439 \u0437\u0430\u043F\u0438\u0441\u0438 \u0441\u0432\u044F\u0437\u0438 \u043D\u0435 \u0437\u0430\u0434\u0430\u043D\u044B" : "\u0421\u043E\u0432\u043F\u0430\u0434\u0435\u043D\u0438\u0439 \u043D\u0435\u0442" });
  }
  profile() {
    const list = this.panel("\u041F\u0435\u0440\u0441\u043E\u043D\u0430\u0436", "user-round", "\u041F\u0435\u0440\u0441\u043E\u043D\u0430\u0436");
    for (const [key, value] of Object.entries(this.sheet.profile)) {
      if (!value) continue;
      const row = list.createDiv({ cls: "ga-profile-field" });
      row.createSpan({ text: key });
      row.createEl("strong", { text: value });
    }
    const link = this.source.match(/\[Открыть в GMentor\]\((https:\/\/[^)\s]+)\)/);
    if (link)
      list.createEl("a", {
        text: "\u041E\u0442\u043A\u0440\u044B\u0442\u044C \u0432 GMentor",
        cls: "external-link",
        href: link[1],
        attr: { target: "_blank", rel: "noopener" }
      });
    this.restore(list, "\u041F\u0435\u0440\u0441\u043E\u043D\u0430\u0436");
    const journal2 = this.panel("\u0414\u043D\u0435\u0432\u043D\u0438\u043A", "notebook-pen", "\u0414\u043D\u0435\u0432\u043D\u0438\u043A");
    if (this.sheet.notes) journal2.createDiv({ cls: "ga-journal", text: this.sheet.notes });
    this.restore(journal2, "\u0414\u043D\u0435\u0432\u043D\u0438\u043A");
  }
};

// src/main.ts
var GurpsAtlas = class extends import_obsidian15.Plugin {
  data = { version: 1, maps: [], current: "", minute: 480 };
  writes = Promise.resolve();
  log = [];
  async onload() {
    const data = await this.loadData();
    if (data != null) {
      if (!isCampaign(data)) throw Error("\u041D\u0435\u043F\u043E\u0434\u0434\u0435\u0440\u0436\u0438\u0432\u0430\u0435\u043C\u044B\u0439 \u0444\u043E\u0440\u043C\u0430\u0442 GURPS Atlas");
      this.data = data;
    }
    if (!this.data.epoch) {
      this.data.epoch = localDate();
      this.save();
    }
    this.registerView(VIEW, (leaf) => new Atlas(leaf, this));
    this.registerView(BOARD, (leaf) => new Board(leaf, this));
    this.registerView(PLAN, (leaf) => new Planner(leaf, this));
    this.addCommand({ id: "plan", name: "\u041F\u043B\u0430\u043D \u043A\u0430\u043C\u043F\u0430\u043D\u0438\u0438", callback: () => void showPlan(this) });
    this.addCommand({ id: "quest", name: "\u041D\u043E\u0432\u043E\u0435 \u0437\u0430\u0434\u0430\u043D\u0438\u0435", callback: () => planDialog(this, "\u0417\u0430\u0434\u0430\u043D\u0438\u0435") });
    this.addCommand({ id: "event", name: "\u041D\u043E\u0432\u043E\u0435 \u0441\u043E\u0431\u044B\u0442\u0438\u0435", callback: () => planDialog(this, "\u0421\u043E\u0431\u044B\u0442\u0438\u0435") });
    registerPlaces(this);
    this.addCommand({
      id: "encounters",
      name: "\u0422\u0430\u0431\u043B\u0438\u0446\u044B \u0432\u0441\u0442\u0440\u0435\u0447 \u0438 \u0441\u0442\u043E\u043B\u043A\u043D\u043E\u0432\u0435\u043D\u0438\u044F",
      callback: () => encounters(this)
    });
    this.addCommand({ id: "session-report", name: "\u0418\u0442\u043E\u0433\u0438 \u0441\u0435\u0441\u0441\u0438\u0438", callback: () => sessionDialog(this) });
    registerAudience(this);
    registerNavigation(this);
    registerCharacterSheets(this);
    registerLibrary(this);
    this.addCommand({ id: "board", name: "\u0414\u043E\u0441\u043A\u0430 \u043C\u0430\u0441\u0442\u0435\u0440\u0430", callback: () => void this.board() });
    this.addCommand({
      id: "editor",
      name: "\u0420\u0435\u0434\u0430\u043A\u0442\u043E\u0440 \u043F\u0435\u0440\u0441\u043E\u043D\u0430\u0436\u0435\u0439",
      callback: () => {
        const file = this.app.workspace.getActiveFile();
        if (file && this.sheetId(file)) void editSheet(this, file);
        else sheetPicker(this);
      }
    });
    this.addRibbonIcon("map", "GURPS Atlas", () => void this.show());
    this.addCommand({ id: "atlas", name: "\u041E\u0442\u043A\u0440\u044B\u0442\u044C \u0430\u0442\u043B\u0430\u0441", callback: () => void this.show() });
    this.addCommand({ id: "dice", name: "\u0411\u0440\u043E\u0441\u0438\u0442\u044C \u043A\u0443\u0431\u0438\u043A\u0438", callback: () => this.dice() });
    this.addCommand({
      id: "import",
      name: "\u0418\u043C\u043F\u043E\u0440\u0442\u0438\u0440\u043E\u0432\u0430\u0442\u044C \u043B\u0438\u0441\u0442 GMentor",
      callback: () => this.character(true)
    });
    this.addCommand({ id: "sheet", name: "\u0421\u043E\u0437\u0434\u0430\u0442\u044C \u043B\u0438\u0441\u0442 \u043F\u0435\u0440\u0441\u043E\u043D\u0430\u0436\u0430", callback: () => this.character(false) });
    this.registerMarkdownCodeBlockProcessor("gurps", (source, el, ctx) => {
      const file = this.app.vault.getFileByPath(ctx.sourcePath);
      if (file && this.sheetId(file) && /^ST\s*=/m.test(source))
        button(el, "\u0420\u0435\u0434\u0430\u043A\u0442\u0438\u0440\u043E\u0432\u0430\u0442\u044C \u043B\u0438\u0441\u0442", "pencil", () => void editSheet(this, file));
      const grid2 = el.createDiv({ cls: "ga-checks" });
      for (const line of source.trim().split("\n")) {
        if (!line.trim()) continue;
        const row = parseEntry(line);
        if (!row) {
          grid2.createDiv({ text: "\u0424\u043E\u0440\u043C\u0430\u0442 \u043F\u0440\u043E\u0432\u0435\u0440\u043A\u0438 \u2014 \u041D\u0430\u0437\u0432\u0430\u043D\u0438\u0435 = 12" });
          continue;
        }
        const b = button(
          grid2,
          row.name,
          "dices",
          asyncAction(async () => {
            if (/^-?\d+$/.test(row.value)) return this.dice(row.name, +row.value);
            if (!file) return void new import_obsidian15.Notice("\u041E\u0442\u043A\u0440\u043E\u0439\u0442\u0435 \u0437\u0430\u043C\u0435\u0442\u043A\u0443 \u0441 \u043B\u0438\u0441\u0442\u043E\u043C");
            const sheet = readSheet(await this.app.vault.read(file), file.basename).sheet;
            sheet.lists.\u041D\u0430\u0432\u044B\u043A\u0438.unshift(row);
            const sample2 = instantiate(sheet);
            this.dice(row.name + " (\u043F\u0440\u0438\u043C\u0435\u0440)", +sample2.rolls[0].value);
          })
        );
        b.createEl("strong", { text: row.value });
        if (row.damage) button(grid2, "\u0423\u0440\u043E\u043D " + row.damage, "swords", () => this.damage(row.damage));
      }
    });
    this.registerEvent(
      this.app.vault.on("delete", (file) => {
        if (!this.data.folderColors) return;
        let changed = false;
        for (const path2 of Object.keys(this.data.folderColors))
          if (path2 === file.path || path2.startsWith(file.path + "/")) {
            delete this.data.folderColors[path2];
            changed = true;
          }
        if (changed) this.save();
      })
    );
    this.registerEvent(
      this.app.vault.on("rename", (file, old) => {
        let changed = false;
        function update(path2) {
          if (path2 !== old && !path2.startsWith(old + "/")) return path2;
          changed = true;
          return file.path + path2.slice(old.length);
        }
        if (this.data.folderColors)
          this.data.folderColors = Object.fromEntries(
            Object.entries(this.data.folderColors).map(([k, v]) => [update(k), v])
          );
        for (const card of this.data.cards ?? []) card.file = update(card.file);
        for (const table of this.data.tables ?? []) for (const row of table.rows) row.file = update(row.file);
        for (const pack of this.data.packs ?? [])
          for (const m of pack.members) {
            m.file = update(m.file);
            m.portrait = update(m.portrait);
          }
        for (const map of this.data.maps) {
          map.image = update(map.image);
          for (const house of map.houses ?? []) house.outside = update(house.outside);
          for (const pin of map.pins) pin.file = update(pin.file);
          for (const actor of [...map.actors, ...(map.waves ?? []).flatMap((w) => w.actors)]) {
            actor.file = update(actor.file);
            actor.portrait = update(actor.portrait);
          }
        }
        if (changed) {
          this.save();
          for (const leaf of this.app.workspace.getLeavesOfType(VIEW))
            if (leaf.view instanceof Atlas) leaf.view.render();
        }
      })
    );
  }
  save() {
    syncAudience(this);
    for (const leaf of this.app.workspace.getLeavesOfType(PLAN))
      if (leaf.view instanceof Planner) leaf.view.render();
    for (const leaf of this.app.workspace.getLeavesOfType(BOARD))
      if (leaf.view instanceof Board) leaf.view.render();
    const snapshot2 = structuredClone(this.data);
    this.writes = this.writes.then(() => this.saveData(snapshot2)).catch((e) => {
      new import_obsidian15.Notice("\u041E\u0448\u0438\u0431\u043A\u0430 \u0441\u043E\u0445\u0440\u0430\u043D\u0435\u043D\u0438\u044F \u0430\u0442\u043B\u0430\u0441\u0430 \u2014 " + e);
    });
  }
  seek(to) {
    travelTo(this, to, (minute) => {
      this.data.minute = minute;
      this.refresh();
    });
  }
  async board() {
    const ws = this.app.workspace;
    let leaf = ws.getLeavesOfType(BOARD)[0];
    if (!leaf) {
      leaf = ws.getLeaf("split", "vertical");
      await leaf.setViewState({ type: BOARD, active: true });
    }
    await ws.revealLeaf(leaf);
  }
  refresh() {
    this.save();
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW))
      if (leaf.view instanceof Atlas) leaf.view.render();
  }
  damage(expression) {
    try {
      const { count, modifier } = damageDice(expression);
      const result = roll(count, modifier);
      this.log.unshift(result);
      this.log.length = Math.min(20, this.log.length);
      new import_obsidian15.Notice("\u0423\u0440\u043E\u043D \xB7 " + result);
    } catch (e) {
      new import_obsidian15.Notice(String(e));
    }
  }
  async show() {
    const workspace = this.app.workspace;
    let leaf = workspace.getLeavesOfType(VIEW)[0];
    if (!leaf) {
      leaf = workspace.getLeaf("tab");
      await leaf.setViewState({ type: VIEW, active: true });
    }
    await workspace.revealLeaf(leaf);
    return leaf.view instanceof Atlas ? leaf.view : void 0;
  }
  dice(label2 = "", target) {
    const dialog = new Dialog(this.app, label2 ? label2 + " \xB7 " + target : "\u0411\u0440\u043E\u0441\u043E\u043A \u043A\u0443\u0431\u0438\u043A\u043E\u0432");
    let count;
    if (target === void 0) {
      const row = dialog.form.createDiv({ cls: "ga-actions" });
      for (const n of [1, 2, 3, 4, 5, 6])
        button(row, n + "d6", "", () => {
          count.value = String(n);
        });
      count = dialog.input("\u041A\u043E\u043B\u0438\u0447\u0435\u0441\u0442\u0432\u043E d6", "3");
    }
    const modifier = dialog.input(target === void 0 ? "\u041F\u043E\u043F\u0440\u0430\u0432\u043A\u0430 \u043A \u0441\u0443\u043C\u043C\u0435" : "\u041F\u043E\u043F\u0440\u0430\u0432\u043A\u0430 \u043A \u0443\u0440\u043E\u0432\u043D\u044E \xB7 3d6", "0");
    const scene = this.data.maps.find((m) => m.id === this.data.current);
    const mods = scene && target !== void 0 ? adjustments(scene).filter((x) => x.on) : [];
    const bonus = sum(mods);
    if (mods.length) {
      const preview = dialog.help("");
      const update = () => preview.setText(
        breakdown(mods) + " \xB7 \u0420\u0430\u0437\u043E\u0432\u0430\u044F " + modifier.value + " \u2192 \u0443\u0440\u043E\u0432\u0435\u043D\u044C " + (target + bonus + Number(modifier.value))
      );
      modifier.oninput = update;
      update();
    }
    const result = dialog.form.createDiv({ cls: "ga-result" });
    const history = dialog.form.createDiv({ cls: "ga-history" });
    const refresh = () => {
      result.setText(this.log[0] ?? "");
      history.empty();
      for (const text of this.log.slice(1)) history.createDiv({ text });
    };
    const run = () => {
      try {
        const value = roll(count ? asNumber(count, 1, 100) : 3, asNumber(modifier) + bonus, target);
        this.log.unshift(label2 ? label2 + " \xB7 " + value : value);
        this.log.length = Math.min(20, this.log.length);
        refresh();
      } catch (e) {
        new import_obsidian15.Notice(String(e));
      }
    };
    const b = dialog.form.createEl("button", { type: "submit", cls: "mod-cta", text: "\u0411\u0440\u043E\u0441\u0438\u0442\u044C" });
    dialog.form.onsubmit = (e) => {
      e.preventDefault();
      run();
    };
    if (target !== void 0 && !mods.length) {
      run();
      b.setText("\u0411\u0440\u043E\u0441\u0438\u0442\u044C \u0435\u0449\u0451 \u0440\u0430\u0437");
    } else refresh();
    dialog.open();
  }
  sheetId(file) {
    return String(this.app.metadataCache.getFileCache(file)?.frontmatter?.["gurps-id"] ?? "");
  }
  portraitPath(file) {
    const path2 = this.app.metadataCache.getFileCache(file)?.frontmatter?.["gurps-portrait"];
    return typeof path2 === "string" ? path2 : "";
  }
  resolve(actor) {
    const file = this.app.vault.getFileByPath(actor.file);
    if (!actor.sheetId || file && this.sheetId(file) === actor.sheetId) return file;
    return this.app.vault.getMarkdownFiles().find((f) => this.sheetId(f) === actor.sheetId);
  }
  async openNote(path2, pane = "split") {
    const file = this.app.vault.getFileByPath(path2);
    if (!file) return void new import_obsidian15.Notice("\u0417\u0430\u043C\u0435\u0442\u043A\u0430 \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D\u0430. \u041F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u043F\u0440\u0438\u0432\u044F\u0437\u043A\u0443.");
    const ws = this.app.workspace;
    let leaf = ws.getLeavesOfType("markdown").find((l) => l.getViewState().state?.file === path2);
    if (!leaf) {
      leaf = pane === "tab" ? ws.getLeaf("tab") : ws.getLeaf("split", "vertical");
      await leaf.openFile(file, { state: { mode: "preview" } });
    } else if (pane === "tab") {
      const state = leaf.getViewState();
      if (state.state?.mode !== "preview")
        await leaf.setViewState({ ...state, state: { ...state.state, mode: "preview" } });
    }
    await ws.revealLeaf(leaf);
  }
  async sheetPath(name, folder = "\u041F\u0435\u0440\u0441\u043E\u043D\u0430\u0436\u0438") {
    const base = name.replace(/[\\/:*?"<>|#^[\]\p{Cc}]/gu, " ").trim().replace(/[. ]+$/, "").slice(0, 100);
    if (!base) throw Error("\u0412\u0432\u0435\u0434\u0438\u0442\u0435 \u0438\u043C\u044F \u043F\u0435\u0440\u0441\u043E\u043D\u0430\u0436\u0430");
    const vault = this.app.vault;
    const prefix = folder && folder !== "/" ? folder + "/" : "";
    if (prefix && !vault.getAbstractFileByPath(folder)) await vault.createFolder(folder);
    let path2 = prefix + base;
    for (let n = 2; vault.getAbstractFileByPath(path2 + ".md"); n++) path2 = prefix + base + " " + n;
    return path2;
  }
  character(imported) {
    if (!imported) return void editSheet(this);
    const dialog = new Dialog(this.app, "\u0418\u043C\u043F\u043E\u0440\u0442 \u0438\u0437 GMentor");
    const input = dialog.input("\u0421\u0441\u044B\u043B\u043A\u0430 \u043D\u0430 \u043B\u0438\u0441\u0442", "", "https://mentor.gurps.ru/v\u2026");
    dialog.help("\u0421\u043E\u0437\u0434\u0430\u0441\u0442 \u043E\u0442\u0434\u0435\u043B\u044C\u043D\u0443\u044E \u0437\u0430\u043C\u0435\u0442\u043A\u0443 \u0432 \u043F\u0430\u043F\u043A\u0435 \xAB\u041F\u0435\u0440\u0441\u043E\u043D\u0430\u0436\u0438\xBB.");
    dialog.submit("\u0418\u043C\u043F\u043E\u0440\u0442\u0438\u0440\u043E\u0432\u0430\u0442\u044C", async () => {
      const link = mentorUrl(input.value.trim());
      const response = await (0, import_obsidian15.requestUrl)({ url: link.data, throw: false });
      if (response.status !== 200) throw Error("GMentor \u0432\u0435\u0440\u043D\u0443\u043B \u043A\u043E\u0434 " + response.status);
      const { name, body, portrait } = parseMentor(response.text);
      const source = link.view;
      const path2 = await this.sheetPath(name);
      const vault = this.app.vault;
      const id = crypto.randomUUID();
      let image;
      const extension = portrait.startsWith("iVBOR") ? ".png" : portrait.startsWith("/9j/") ? ".jpg" : "";
      if (extension) {
        try {
          const bytes = Uint8Array.from(atob(portrait), (c) => c.charCodeAt(0));
          image = await vault.createBinary(path2 + "-" + id.slice(0, 8) + extension, bytes.buffer);
        } catch {
          new import_obsidian15.Notice("\u041F\u043E\u0440\u0442\u0440\u0435\u0442 \u043D\u0435 \u0437\u0430\u0433\u0440\u0443\u0437\u0438\u043B\u0441\u044F");
        }
      }
      let file;
      try {
        file = await vault.create(path2 + ".md", sheetText(name, id, body, source, image?.path));
      } catch (e) {
        if (image) await this.app.fileManager.trashFile(image);
        throw e;
      }
      dialog.close();
      await this.openNote(file.path, "tab");
    });
  }
};
