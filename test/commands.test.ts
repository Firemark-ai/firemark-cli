import { strict as assert } from "node:assert";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { BASE, BRAND_ID, BRANDS, cli, fixtureText, KEY } from "./helpers.js";
import { validateAs } from "./schema.js";

const SNAP = fileURLToPath(new URL("../../test/snapshots/", import.meta.url));

/** Compares with test/snapshots/<name>.txt; UPDATE_SNAPSHOTS=1 rewrites it. */
function snapshot(name: string, actual: string): void {
  const file = join(SNAP, `${name}.txt`);
  if (process.env.UPDATE_SNAPSHOTS || !existsSync(file)) {
    mkdirSync(SNAP, { recursive: true });
    writeFileSync(file, actual);
    if (!process.env.UPDATE_SNAPSHOTS) assert.fail(`Wrote new snapshot ${name}; check it and run again.`);
    return;
  }
  assert.equal(actual, readFileSync(file, "utf8"));
}

const RESULTS = { ...BRANDS, [`/brands/${BRAND_ID}/results`]: { file: "results.json" } };
const PROMPTS = { ...BRANDS, [`/brands/${BRAND_ID}/prompts`]: { file: "prompts.json" } };
const ANSWERS = { ...BRANDS, [`/brands/${BRAND_ID}/prompts/P003/answers`]: { file: "answers-P003.json" } };

describe("brands", () => {
  it("prints a table", async () => {
    const r = await cli(["brands"], { routes: BRANDS });
    assert.equal(r.code, 0, r.stderr);
    snapshot("brands", r.stdout);
    assert.match(r.stdout, /Larkspur Studio .* nothing published yet/);
  });
  it("--json prints the body as it comes", async () => {
    const r = await cli(["brands", "--json"], { routes: BRANDS });
    assert.equal(r.code, 0);
    assert.equal(r.stdout, fixtureText("brands.json"));
  });
  it("sends the key as a bearer token, with a user agent", async () => {
    const r = await cli(["brands"], { routes: BRANDS });
    assert.equal(r.calls.length, 1);
    assert.equal(r.calls[0]!.url, `${BASE}/brands`);
    assert.equal(r.calls[0]!.headers.authorization, `Bearer ${KEY}`);
    assert.match(r.calls[0]!.headers["user-agent"]!, /^firemark-cli\/\d+\.\d+\.\d+$/);
  });
});

describe("results", () => {
  it("prints every figure with its base", async () => {
    const r = await cli(["results", "Larkspur"], { routes: RESULTS });
    assert.equal(r.code, 0, r.stderr);
    snapshot("results", r.stdout);
    assert.match(r.stdout, /Named in 16 of 29 answers/);
    assert.match(r.stdout, /Linked in 8 of 29 answers/);
    assert.doesNotMatch(r.stdout, /%/);
  });
  it("passes the API's sentences on as they are", async () => {
    const r = await cli(["results", "Larkspur"], { routes: RESULTS });
    assert.ok(r.stdout.includes("AI Mode answers are read a new way from this run."));
  });
  it("prints the period caption when there is one", async () => {
    const doc = JSON.parse(fixtureText("results.json"));
    doc.period = { range: "4r", label: "Last 4 runs", is_default: false, cadence: "weekly", from: null, to: null, runs: 4, first_run: null, selected_run: null, latest_run: null, at_latest: true, empty: false, line: "Last 4 runs: 26 Oct to 16 Nov 2026", breaks: [] };
    const r = await cli(["results", "larkspur", "--range", "4r"], { routes: { ...BRANDS, [`/brands/${BRAND_ID}/results?range=4r`]: { body: doc } } });
    assert.equal(r.code, 0, r.stderr);
    assert.ok(r.stdout.trimEnd().endsWith("Last 4 runs: 26 Oct to 16 Nov 2026"));
  });
  it("--json prints the document as it comes", async () => {
    const r = await cli(["results", "Larkspur", "--json"], { routes: RESULTS });
    assert.equal(r.stdout, fixtureText("results.json"));
  });
  it("--group sends the group's id and names it", async () => {
    const r = await cli(["results", "Larkspur", "--group", "clienteling"], {
      routes: { ...BRANDS, [`/brands/${BRAND_ID}/results?group=grp_clienteling`]: { file: "results.json" } },
    });
    assert.equal(r.code, 0, r.stderr);
    assert.match(r.stdout, /^Prompt group: Clienteling$/m);
  });
  it("an unknown group is a clear error", async () => {
    const r = await cli(["results", "Larkspur", "--group", "Loyalty"], { routes: RESULTS });
    assert.equal(r.code, 4);
    assert.match(r.stderr, /No prompt group of Larkspur matches "Loyalty"/);
  });
});

describe("brand matching", () => {
  for (const input of [BRAND_ID, "Larkspur", "LARKSPUR", "larkspur.example", "https://www.larkspur.example/"]) {
    it(`finds Larkspur from "${input}"`, async () => {
      const r = await cli(["results", input, "--json"], { routes: RESULTS });
      assert.equal(r.code, 0, r.stderr);
      assert.equal(r.calls[1]!.url, `${BASE}/brands/${BRAND_ID}/results`);
    });
  }
  it("finds the second brand by slug", async () => {
    const r = await cli(["prompts", "larkspur-studio", "--json"], {
      routes: { ...BRANDS, "/brands/1b7e9c3a-2d4f-4a8b-8c6d-0e3f5a7b9c11/prompts": { file: "prompts.json" } },
    });
    assert.equal(r.code, 0, r.stderr);
  });
  it("a part of a name that fits two brands lists both", async () => {
    const r = await cli(["results", "lark"], { routes: RESULTS });
    assert.equal(r.code, 4);
    assert.match(r.stderr, /matches more than one brand/);
    assert.match(r.stderr, /Larkspur Studio/);
  });
  it("no match says how to list brands", async () => {
    const r = await cli(["results", "Fernwood"], { routes: RESULTS });
    assert.equal(r.code, 4);
    assert.match(r.stderr, /No brand matches "Fernwood"\.\nRun `firemark brands`/);
  });
});

describe("prompts", () => {
  it("prints each prompt's verdicts with the engines as base", async () => {
    const r = await cli(["prompts", "Larkspur"], { routes: PROMPTS });
    assert.equal(r.code, 0, r.stderr);
    snapshot("prompts", r.stdout);
    assert.match(r.stdout, /P004 +mofu +1 of 4 engines/);
    assert.match(r.stdout, /P005 +bofu +5 of 5 engines/);
  });
  it("--json prints the document as it comes", async () => {
    const r = await cli(["prompts", "Larkspur", "--json"], { routes: PROMPTS });
    assert.equal(r.stdout, fixtureText("prompts.json"));
  });
});

describe("answers", () => {
  it("prints each engine's answer word for word", async () => {
    const r = await cli(["answers", "Larkspur", "p003"], { routes: ANSWERS });
    assert.equal(r.code, 0, r.stderr);
    snapshot("answers", r.stdout);
    assert.ok(r.stdout.includes("  2. Fernwood suits larger chains that want deep loyalty tooling."));
    assert.match(r.stdout, /== Gemini ==\nStatus: no answer/);
  });
  it("--engine shows one engine", async () => {
    const r = await cli(["answers", "Larkspur", "P003", "--engine", "perplexity"], { routes: ANSWERS });
    assert.equal(r.code, 0, r.stderr);
    assert.match(r.stdout, /== Perplexity ==/);
    assert.doesNotMatch(r.stdout, /ChatGPT/);
  });
  it("--run is sent as ?run=", async () => {
    const run = "a9e7c5b3-1d2f-4a6c-8e0b-2f4d6a8c0e19";
    const r = await cli(["answers", "Larkspur", "P003", "--run", run, "--json"], {
      routes: { ...BRANDS, [`/brands/${BRAND_ID}/prompts/P003/answers?run=${run}`]: { file: "answers-P003.json" } },
    });
    assert.equal(r.code, 0, r.stderr);
    assert.equal(r.stdout, fixtureText("answers-P003.json"));
  });
});

describe("--market", () => {
  it("results sends it as ?market= and prints the market lines", async () => {
    const r = await cli(["results", "Larkspur", "--market", "GB-en"], {
      routes: { ...BRANDS, [`/brands/${BRAND_ID}/results?market=GB-en`]: { file: "results-markets.json" } },
    });
    assert.equal(r.code, 0, r.stderr);
    assert.equal(r.calls[1]!.url, `${BASE}/brands/${BRAND_ID}/results?market=GB-en`);
    const lines = r.stdout.split("\n");
    assert.equal(lines[0], "Larkspur · run 12 · 2026-11-16 · publication v14");
    assert.equal(lines[1], "Market: GB-en");
    assert.equal(lines[2], "Markets in this run: US-en (primary), GB-en, DE-de (missing)");
  });
  it("all reads All markets, and the primary market is marked", async () => {
    const doc = JSON.parse(fixtureText("results-markets.json"));
    doc.markets.market = "all";
    const r = await cli(["results", "Larkspur", "--market", "all"], {
      routes: { ...BRANDS, [`/brands/${BRAND_ID}/results?market=all`]: { body: doc } },
    });
    assert.equal(r.code, 0, r.stderr);
    assert.match(r.stdout, /^Market: All markets$/m);
    doc.markets.market = "US-en";
    const p = await cli(["results", "Larkspur"], { routes: { ...BRANDS, [`/brands/${BRAND_ID}/results`]: { body: doc } } });
    assert.match(p.stdout, /^Market: US-en \(primary\)$/m);
  });
  it("a document without markets prints no market lines", async () => {
    const r = await cli(["results", "Larkspur", "--market", "GB-en"], {
      routes: { ...BRANDS, [`/brands/${BRAND_ID}/results?market=GB-en`]: { file: "results.json" } },
    });
    assert.equal(r.code, 0, r.stderr);
    assert.doesNotMatch(r.stdout, /Market/);
  });
  it("--json prints the document as it comes", async () => {
    const r = await cli(["results", "Larkspur", "--market", "GB-en", "--json"], {
      routes: { ...BRANDS, [`/brands/${BRAND_ID}/results?market=GB-en`]: { file: "results-markets.json" } },
    });
    assert.equal(r.stdout, fixtureText("results-markets.json"));
  });
  it("is sent with the other options", async () => {
    const r = await cli(["results", "Larkspur", "--group", "clienteling", "--range", "4r", "--market", "GB-en", "--json"], {
      routes: { ...BRANDS, [`/brands/${BRAND_ID}/results?group=grp_clienteling&range=4r&market=GB-en`]: { file: "results.json" } },
    });
    assert.equal(r.code, 0, r.stderr);
  });
  it("prompts adds a MARKET column when the rows are of more than one market", async () => {
    const doc = JSON.parse(fixtureText("prompts.json"));
    const us = doc.prompts.map((p: any) => ({ ...p, market: "US-en" }));
    const gb = doc.prompts.map((p: any) => ({ ...p, market: "GB-en" }));
    doc.prompts = us.flatMap((p: any, i: number) => [p, gb[i]]);
    const r = await cli(["prompts", "Larkspur", "--market", "all"], { routes: { ...BRANDS, [`/brands/${BRAND_ID}/prompts?market=all`]: { body: doc } } });
    assert.equal(r.code, 0, r.stderr);
    assert.match(r.stdout, /^ID +MARKET +STAGE +NAMED ON/m);
    assert.match(r.stdout, /^P001 +US-en +tofu +2 of 5 engines/m);
    assert.match(r.stdout, /^P001 +GB-en +tofu +2 of 5 engines/m);
    assert.match(r.stdout, /^Larkspur · run 12 · 2026-11-16 · 6 prompts · 2 markets$/m);
    assert.deepEqual(validateAs(doc, "PromptsDocument"), []);
  });
  it("prompts has no MARKET column when every row is of one market", async () => {
    const doc = JSON.parse(fixtureText("prompts.json"));
    doc.prompts = doc.prompts.map((p: any) => ({ ...p, market: "GB-en" }));
    const r = await cli(["prompts", "Larkspur", "--market", "GB-en"], { routes: { ...BRANDS, [`/brands/${BRAND_ID}/prompts?market=GB-en`]: { body: doc } } });
    assert.equal(r.code, 0, r.stderr);
    const plain = await cli(["prompts", "Larkspur"], { routes: PROMPTS });
    assert.equal(r.stdout, plain.stdout);
  });
  it("prompts sends it as ?market=", async () => {
    const r = await cli(["prompts", "Larkspur", "--market", "all", "--json"], {
      routes: { ...BRANDS, [`/brands/${BRAND_ID}/prompts?market=all`]: { file: "prompts.json" } },
    });
    assert.equal(r.code, 0, r.stderr);
    assert.equal(r.calls[1]!.url, `${BASE}/brands/${BRAND_ID}/prompts?market=all`);
  });
  it("answers sends it as ?market=", async () => {
    const r = await cli(["answers", "Larkspur", "P003", "--market", "GB-en"], {
      routes: { ...BRANDS, [`/brands/${BRAND_ID}/prompts/P003/answers?market=GB-en`]: { file: "answers-P003.json" } },
    });
    assert.equal(r.code, 0, r.stderr);
    assert.equal(r.calls[1]!.url, `${BASE}/brands/${BRAND_ID}/prompts/P003/answers?market=GB-en`);
  });
  for (const bad of ["gb-en", "GB-EN", "GB", "GBR-en", "ALL", "", "GB_en"]) {
    it(`"${bad}" is refused before any request`, async () => {
      const r = await cli(["results", "Larkspur", "--market", bad], { routes: RESULTS });
      assert.equal(r.code, 2);
      assert.equal(r.calls.length, 0);
      assert.match(r.stderr, /--market is a market id like GB-en/);
    });
  }
  it("suggests the id when only the case is wrong", async () => {
    const r = await cli(["results", "Larkspur", "--market", "gb-EN"], { routes: RESULTS });
    assert.match(r.stderr, /Did you mean GB-en\?/);
  });
  it("does not apply to brands", async () => {
    const r = await cli(["brands", "--market", "GB-en"], { routes: BRANDS });
    assert.equal(r.code, 2);
    assert.match(r.stderr, /--market does not apply to `firemark brands`/);
  });
  it("the API's market errors are passed on", async () => {
    const r = await cli(["results", "Larkspur", "--market", "FR-fr"], {
      routes: {
        ...BRANDS,
        [`/brands/${BRAND_ID}/results?market=FR-fr`]: { status: 404, body: { error: "The run was not asked in that market.", code: "no_market" } },
      },
    });
    assert.equal(r.code, 4);
    assert.match(r.stderr, /The run was not asked in that market\. \(404 no_market\)/);
  });
  it("is in the help", async () => {
    const r = await cli(["--help"]);
    assert.match(r.stdout, /--market <market> +results, prompts, sources, answers/);
  });
});

describe("usage", () => {
  it("--help and no command print help", async () => {
    const a = await cli(["--help"]);
    assert.equal(a.code, 0);
    assert.match(a.stdout, /firemark answers <brand> <prompt>/);
    const b = await cli([]);
    assert.equal(b.code, 2);
  });
  it("--version", async () => {
    const pkg = JSON.parse(readFileSync(fileURLToPath(new URL("../../package.json", import.meta.url)), "utf8"));
    const r = await cli(["--version"]);
    assert.equal(r.stdout.trim(), pkg.version);
  });
  it("rejects an unknown command, a missing argument and an option that does not apply", async () => {
    assert.equal((await cli(["start"])).code, 2);
    const missing = await cli(["answers", "Larkspur"]);
    assert.equal(missing.code, 2);
    assert.match(missing.stderr, /Usage: firemark answers <brand> <prompt>/);
    const wrong = await cli(["brands", "--run", "x"]);
    assert.equal(wrong.code, 2);
    assert.match(wrong.stderr, /--run does not apply to `firemark brands`/);
    assert.equal((await cli(["answers", "Larkspur", "P001", "--engine", "bing"])).code, 2);
    assert.equal((await cli(["brands", "--bogus"])).code, 2);
  });
  it("--base-url overrides the address", async () => {
    const r = await cli(["brands", "--json", "--base-url", "http://127.0.0.1:9/api/v1/"], { routes: BRANDS });
    assert.equal(r.calls[0]!.url, "http://127.0.0.1:9/api/v1/brands");
  });
});

describe("README", () => {
  it("shows the current output of each command", () => {
    const readme = readFileSync(fileURLToPath(new URL("../../README.md", import.meta.url)), "utf8");
    for (const name of ["brands", "results", "prompts", "answers"]) {
      assert.ok(readme.includes(readFileSync(join(SNAP, `${name}.txt`), "utf8").trimEnd()), `README shows ${name}`);
    }
  });
});

describe("sources", () => {
  const SOURCES = { ...BRANDS, [`/brands/${BRAND_ID}/sources`]: { file: "sources.json" } };
  const CHANNELS = { ...BRANDS, [`/brands/${BRAND_ID}/sources?channels=true`]: { file: "sources-channels.json" } };
  it("prints the cited sites with their base", async () => {
    const r = await cli(["sources", "Larkspur"], { routes: SOURCES });
    assert.equal(r.code, 0, r.stderr);
    snapshot("sources", r.stdout);
    assert.match(r.stdout, /g2\.com .* 41 of 240/);
    assert.doesNotMatch(r.stdout, /Your channels/);
  });
  it("--json prints the body as it comes", async () => {
    const r = await cli(["sources", "Larkspur", "--json"], { routes: SOURCES });
    assert.equal(r.stdout, fixtureText("sources.json"));
  });
  it("--channels sends channels=true and prints the channels", async () => {
    const r = await cli(["sources", "Larkspur", "--channels"], { routes: CHANNELS });
    assert.equal(r.code, 0, r.stderr);
    assert.equal(r.calls[1]!.url, `${BASE}/brands/${BRAND_ID}/sources?channels=true`);
    snapshot("sources-channels", r.stdout);
    assert.match(r.stdout, /Answers citing a channel: 31 of 240 answers/);
  });
  it("--channels on a brand without channels says so, and the rest is as before", async () => {
    const r = await cli(["sources", "Larkspur", "--channels"], { routes: { ...BRANDS, [`/brands/${BRAND_ID}/sources?channels=true`]: { file: "sources.json" } } });
    assert.equal(r.code, 0, r.stderr);
    assert.match(r.stdout, /Your channels: not counted for this brand\./);
  });
  it("--channels while the channels are being counted again says so and prints no figures", async () => {
    const doc = JSON.parse(fixtureText("sources-channels.json"));
    doc.channels = { ...doc.channels, state: "recounting", answers: null, linked_split: null, outcomes: null };
    const r = await cli(["sources", "Larkspur", "--channels"], { routes: { ...BRANDS, [`/brands/${BRAND_ID}/sources?channels=true`]: { body: doc } } });
    assert.match(r.stdout, /being counted again/);
    assert.doesNotMatch(r.stdout, /31 of 240/);
  });
  it("--channels --json prints the body untouched", async () => {
    const r = await cli(["sources", "Larkspur", "--channels", "--json"], { routes: CHANNELS });
    assert.equal(r.stdout, fixtureText("sources-channels.json"));
  });
  it("--channels does not apply to the other commands", async () => {
    const r = await cli(["results", "Larkspur", "--channels"], { routes: RESULTS });
    assert.equal(r.code, 2);
    assert.match(r.stderr, /--channels does not apply to `firemark results`/);
  });
});

describe("cadence", () => {
  it("prints every 3 days as the API gives it", async () => {
    const doc = JSON.parse(fixtureText("brands.json"));
    doc.brands[0].cadence = "every_3_days";
    const r = await cli(["brands"], { routes: { "/brands": { body: doc } } });
    assert.equal(r.code, 0, r.stderr);
    assert.match(r.stdout, /Larkspur .* every_3_days/);
  });
});
