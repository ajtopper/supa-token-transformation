import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..", "..");

export class MockForcedDeletion {}

let idCounter = 1;
function nextId(prefix = "id") {
  return `${prefix}-${idCounter++}`;
}

function deepClone(obj) {
  return obj === undefined ? undefined : structuredClone(obj);
}

function getProperty(object, key) {
  if (!key || !object) return undefined;
  return key.split(".").reduce((acc, part) => (acc == null ? undefined : acc[part]), object);
}

function setProperty(object, key, value) {
  const parts = key.split(".");
  let cursor = object;
  for (let i = 0; i < parts.length - 1; i++) {
    const part = parts[i];
    if (!cursor[part] || typeof cursor[part] !== "object") cursor[part] = {};
    cursor = cursor[part];
  }
  const last = parts[parts.length - 1];
  if (value instanceof MockForcedDeletion) {
    delete cursor[last];
  } else if (last.startsWith("-=")) {
    delete cursor[last.slice(2)];
  } else {
    cursor[last] = value;
  }
}

function mergeObject(original, other = {}, { inplace = true } = {}) {
  const target = inplace ? original : deepClone(original);
  for (const [k, v] of Object.entries(other)) {
    if (v instanceof MockForcedDeletion) {
      delete target[k];
    } else if (k.startsWith("-=")) {
      delete target[k.slice(2)];
    } else if (v && typeof v === "object" && !Array.isArray(v) && target[k] && typeof target[k] === "object" && !Array.isArray(target[k])) {
      mergeObject(target[k], v, { inplace: true });
    } else {
      target[k] = deepClone(v);
    }
  }
  return target;
}

function flattenObject(obj, _d = 0) {
  const flat = {};
  if (!obj || typeof obj !== "object") return flat;
  for (const [k, v] of Object.entries(obj)) {
    if (v && typeof v === "object" && !Array.isArray(v)) {
      const nested = flattenObject(v, _d + 1);
      for (const [nk, nv] of Object.entries(nested)) {
        flat[`${k}.${nk}`] = nv;
      }
    } else {
      flat[k] = v;
    }
  }
  return flat;
}

function expandObject(obj) {
  const out = {};
  for (const [k, v] of Object.entries(obj || {})) {
    setProperty(out, k, v);
  }
  return out;
}

export class MockDocument {
  constructor(data = {}) {
    this.id = data._id ?? data.id ?? nextId("doc");
    this.flags = deepClone(data.flags ?? {});
  }

  getFlag(scope, key) {
    return deepClone(this.flags?.[scope]?.[key]);
  }

  async setFlag(scope, key, value) {
    this.flags[scope] ??= {};
    if (value && typeof value === "object" && !Array.isArray(value) && this.flags[scope][key] && typeof this.flags[scope][key] === "object") {
      mergeObject(this.flags[scope][key], value, { inplace: true });
    } else {
      this.flags[scope][key] = deepClone(value);
    }
    return this;
  }

  async unsetFlag(scope, key) {
    if (this.flags?.[scope]) delete this.flags[scope][key];
    return this;
  }

  async update(changes = {}) {
    for (const [k, v] of Object.entries(changes)) {
      if (v instanceof MockForcedDeletion) {
        const parts = k.split(".");
        const leaf = parts.pop();
        const parent = parts.length ? getProperty(this, parts.join(".")) : this;
        if (parent) delete parent[leaf];
      } else if (v && typeof v === "object" && !Array.isArray(v) && k.startsWith("flags.")) {
        const current = getProperty(this, k) ?? {};
        const next = { ...current };
        for (const [ck, cv] of Object.entries(v)) {
          if (cv instanceof MockForcedDeletion) delete next[ck];
          else if (ck.startsWith("-=")) delete next[ck.slice(2)];
          else next[ck] = deepClone(cv);
        }
        setProperty(this, k, next);
      } else {
        setProperty(this, k, deepClone(v));
      }
    }
    return this;
  }
}

export class MockActiveEffect extends MockDocument {
  constructor(data = {}) {
    super(data);
    this.name = data.name ?? "Effect";
    this.img = data.img ?? "";
    this.disabled = Boolean(data.disabled ?? false);
    this.transfer = Boolean(data.transfer ?? false);
    this.origin = data.origin ?? "";
    this.system = deepClone(data.system ?? { changes: [] });
  }
}

export class MockActor extends MockDocument {
  constructor(data = {}) {
    super(data);
    this.name = data.name ?? "Boss Actor";
    this.type = data.type ?? "npc";
    this.img = data.img ?? "icons/svg/mystery-man.svg";
    this.folder = data.folder ?? null;
    this.uuid = data.uuid ?? `Actor.${this.id}`;
    this.system = deepClone(data.system ?? {
      attributes: {
        hp: { value: 100, max: 100 },
        ac: { bonus: 0, value: 15 }
      }
    });
    this.effects = (data.effects ?? []).map((e) => (e instanceof MockActiveEffect ? e : new MockActiveEffect(e)));
    this.prototypeToken = deepClone(data.prototypeToken ?? { actorLink: false });
  }

  async createEmbeddedDocuments(type, docs) {
    if (type !== "ActiveEffect") return [];
    const created = docs.map((d) => new MockActiveEffect(d));
    this.effects.push(...created);
    return created;
  }

  async updateEmbeddedDocuments(type, updates) {
    if (type !== "ActiveEffect") return [];
    const updated = [];
    for (const u of updates) {
      const target = this.effects.find((e) => e.id === u._id);
      if (target) {
        await target.update(u);
        updated.push(target);
      }
    }
    return updated;
  }

  async deleteEmbeddedDocuments(type, ids) {
    if (type !== "ActiveEffect") return [];
    const idSet = new Set(ids);
    const removed = this.effects.filter((e) => idSet.has(e.id));
    this.effects = this.effects.filter((e) => !idSet.has(e.id));
    return removed;
  }
}

export class MockTokenDocument extends MockDocument {
  constructor(data = {}, worldActor = null) {
    super(data);
    this.name = data.name ?? worldActor?.name ?? "Token";
    this.actorId = data.actorId ?? worldActor?.id ?? null;
    this.actorLink = Boolean(data.actorLink ?? false);
    this.width = data.width ?? 1;
    this.height = data.height ?? 1;
    this.x = data.x ?? 500;
    this.y = data.y ?? 500;
    this.texture = deepClone(data.texture ?? { src: "tokens/base.webp", scaleX: 1, scaleY: 1 });
    this.ring = deepClone(data.ring ?? {
      enabled: false,
      colors: { ring: null, background: null },
      effects: 0,
      subject: { texture: null, scale: 1 }
    });
    this.delta = data.delta ?? null;
    this.baseActor = worldActor;
    this._syntheticActor = this.actorLink
      ? null
      : new MockActor({
          id: `${worldActor?.id ?? "syn"}-${this.id}`,
          name: worldActor?.name ?? this.name,
          img: worldActor?.img ?? "icons/svg/mystery-man.svg",
          system: worldActor?.system ?? {},
          effects: worldActor?.effects ?? []
        });
    this.object = {
      id: this.id,
      document: this,
      center: { x: this.x + 50, y: this.y + 50 },
      w: this.width * 100,
      h: this.height * 100
    };
    this.uuid = data.uuid ?? `Scene.scene-1.Token.${this.id}`;
  }

  get actor() {
    return this.actorLink ? this.baseActor : this._syntheticActor;
  }
}

export function setupFoundryMock({ isGM = true, systemId = "dnd5e" } = {}) {
  const enJson = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, "lang", "en.json"), "utf8"));
  const ptJson = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, "lang", "pt-BR.json"), "utf8"));
  const flatEn = flattenObject(enJson);

  const hooks = new Map();
  const settings = new Map();
  const registeredSettings = new Map();
  const actors = [];
  const macros = [];
  const folders = [];
  const notifications = { info: [], warn: [], error: [] };
  const sequencerCalls = [];
  const endedEffects = [];
  const endedSounds = [];
  const socketCalls = [];
  const panCalls = [];

  const mockScene = {
    id: "scene-1",
    tokens: [],
    _viewPosition: { x: 1000, y: 1000, scale: 1 },
    async updateEmbeddedDocuments(type, updates, options) {
      if (type !== "Token") return [];
      const res = [];
      for (const u of updates) {
        const tok = this.tokens.find((t) => t.id === u._id);
        if (tok) {
          await tok.update(u);
          res.push(tok);
        }
      }
      return res;
    }
  };

  class MockApplicationV2 {
    static DEFAULT_OPTIONS = {};
    constructor() {
      this.rendered = false;
      this.element = null;
    }
    async render() {
      this.rendered = true;
      return this;
    }
    async close() {
      this.rendered = false;
      return this;
    }
  }

  class MockSequence {
    constructor() {
      this._sections = [];
      this._current = null;
    }
    effect() {
      this._current = { kind: "effect", persist: false, layer: "above", scale: 1, delay: 0 };
      this._sections.push(this._current);
      return this;
    }
    sound() {
      this._current = { kind: "sound", persist: false, volume: 1, delay: 0 };
      this._sections.push(this._current);
      return this;
    }
    file(f) { this._current.file = f; return this; }
    attachTo(t) { this._current.tokenId = t?.id; return this; }
    atLocation(t) { this._current.tokenId = t?.id; return this; }
    scaleToObject(s, opts) { this._current.scale = s; this._current.scaleOpts = opts; return this; }
    belowTokens(b = true) { this._current.layer = b ? "below" : "above"; return this; }
    aboveLighting(b = true) { this._current.aboveLighting = b; return this; }
    persist(b = true) { this._current.persist = b; return this; }
    name(n) { this._current.name = n; return this; }
    tieToDocuments(docs) { this._current.tied = docs.map((d) => d.id); return this; }
    volume(v) { this._current.volume = v; return this; }
    delay(ms) { this._current.delay = ms; return this; }
    duration(ms) { this._current.duration = ms; return this; }
    timeRange(startMs, endMs) { this._current.timeRange = [startMs, endMs]; return this; }
    fadeOutAudio(ms, opts) { this._current.fadeOut = { duration: ms, ...(opts ?? {}) }; return this; }
    locally(b = true) { this._current.locally = b; return this; }
    async play() {
      sequencerCalls.push(deepClone(this._sections));
      return true;
    }
  }

  const socketHandlers = new Map();
  const mockSocket = {
    register(name, fn) { socketHandlers.set(name, fn); },
    async executeForEveryone(name, ...args) {
      socketCalls.push({ method: "executeForEveryone", name, args });
      return socketHandlers.get(name)?.(...args);
    },
    async executeForUsers(name, userIds, ...args) {
      socketCalls.push({ method: "executeForUsers", name, userIds, args });
      if (userIds.includes(globalThis.game.user.id)) {
        return socketHandlers.get(name)?.(...args);
      }
    }
  };

  globalThis.foundry = {
    utils: {
      deepClone,
      mergeObject,
      flattenObject,
      expandObject,
      getProperty,
      setProperty,
      randomID: () => nextId("rnd")
    },
    data: {
      operators: { ForcedDeletion: MockForcedDeletion }
    },
    applications: {
      instances: new Map(),
      api: {
        ApplicationV2: MockApplicationV2,
        HandlebarsApplicationMixin: (Base) => class extends Base {},
        DialogV2: {
          confirm: async () => true,
          wait: async () => "single"
        }
      },
      ux: {
        FormDataExtended: class {
          constructor(form) { this.object = form?.__mockData ?? {}; }
        }
      },
      handlebars: {
        loadTemplates: async () => []
      }
    },
    audio: {
      AudioHelper: {
        play: async () => true
      }
    }
  };

  globalThis.Hooks = {
    on(event, fn) {
      if (!hooks.has(event)) hooks.set(event, []);
      hooks.get(event).push(fn);
    },
    once(event, fn) {
      const wrapper = (...args) => fn(...args);
      this.on(event, wrapper);
    },
    callAll(event, ...args) {
      for (const fn of hooks.get(event) ?? []) fn(...args);
    }
  };

  globalThis.CONST = {
    ACTIVE_EFFECT_CHANGE_TYPES: {
      custom: 0,
      multiply: 10,
      add: 20,
      subtract: 20,
      downgrade: 30,
      upgrade: 40,
      override: 50
    }
  };

  globalThis.ui = {
    notifications: {
      info: (m) => notifications.info.push(m),
      warn: (m) => notifications.warn.push(m),
      error: (m) => notifications.error.push(m)
    },
    controls: { control: { name: "tokens" }, tool: { name: "select" } }
  };

  globalThis.canvas = {
    scene: mockScene,
    tokens: { controlled: [] },
    stage: { pivot: { x: 1000, y: 1000 }, scale: { x: 1 } },
    async animatePan(opts) {
      panCalls.push(opts);
      return true;
    }
  };

  globalThis.Sequence = MockSequence;
  globalThis.Sequencer = {
    EffectManager: {
      endEffects: async (query) => {
        endedEffects.push(query);
        return true;
      }
    },
    SoundManager: {
      endSounds: async (query) => {
        endedSounds.push(query);
        return true;
      }
    }
  };

  globalThis.socketlib = {
    registerModule: () => mockSocket
  };

  const moduleRecord = {
    id: "supa-token-transformation",
    active: true,
    api: null
  };

  globalThis.game = {
    release: { generation: 14 },
    system: { id: systemId },
    user: { id: "user-gm", isGM, active: true },
    users: [
      { id: "user-gm", isGM: true, active: true },
      { id: "user-p1", isGM: false, active: true }
    ],
    actors: {
      contents: actors,
      get: (id) => actors.find((a) => a.id === id),
      filter: (fn) => actors.filter(fn)
    },
    folders: {
      contents: folders,
      find: (fn) => folders.find(fn)
    },
    scenes: {
      contents: [mockScene],
      [Symbol.iterator]: function* () { yield* this.contents; }
    },
    macros: {
      contents: macros,
      filter: (fn) => macros.filter(fn)
    },
    packs: new Map(),
    modules: new Map([
      ["supa-token-transformation", moduleRecord],
      ["sequencer", { id: "sequencer", active: true }],
      ["socketlib", { id: "socketlib", active: true }]
    ]),
    settings: {
      settings: registeredSettings,
      register(mod, key, def) {
        registeredSettings.set(`${mod}.${key}`, def);
        if (!settings.has(`${mod}.${key}`)) settings.set(`${mod}.${key}`, def.default);
      },
      get(mod, key) {
        return settings.get(`${mod}.${key}`);
      },
      async set(mod, key, val) {
        settings.set(`${mod}.${key}`, val);
        registeredSettings.get(`${mod}.${key}`)?.onChange?.(val);
      }
    },
    i18n: {
      lang: "en",
      translations: enJson,
      ptTranslations: ptJson,
      has: (k) => Object.hasOwn(flatEn, k),
      localize: (k) => flatEn[k] ?? k,
      format: (k, data = {}) => {
        let str = flatEn[k] ?? k;
        for (const [dk, dv] of Object.entries(data)) {
          str = str.replaceAll(`{${dk}}`, String(dv));
        }
        return str;
      }
    }
  };

  globalThis.Folder = {
    async create(data) {
      const f = { id: nextId("folder"), ...data };
      folders.push(f);
      return f;
    }
  };

  globalThis.Macro = {
    async create(data) {
      const m = new MockDocument(data);
      Object.assign(m, data);
      m.uuid = `Macro.${m.id}`;
      m.execute = async () => true;
      m.delete = async () => {
        const idx = macros.indexOf(m);
        if (idx >= 0) macros.splice(idx, 1);
      };
      macros.push(m);
      return m;
    }
  };

  return {
    hooks,
    settings,
    actors,
    macros,
    folders,
    notifications,
    sequencerCalls,
    endedEffects,
    endedSounds,
    socketCalls,
    panCalls,
    mockScene,
    moduleRecord
  };
}
