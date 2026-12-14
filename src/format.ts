import type { AnswersResponse, Brand, BrandsResponse, Count, Period, PromptsDocument, ResultsDocument, ResultsMarkets, SourcesResponse, Verdict } from "./types.js";

/** "155 of 500 answers": a count is always printed with its base. */
export function ofBase(c: Count | undefined | null, unit = "answers"): string {
  if (!c) return "not known";
  return `${c.k} of ${c.n} ${unit}`;
}

export function table(headers: string[], rows: string[][], indent = ""): string[] {
  const all = [headers, ...rows];
  const widths = headers.map((_, i) => Math.max(...all.map((r) => (r[i] ?? "").length)));
  return all.map((r) => indent + r.map((cell, i) => (i === r.length - 1 ? cell : cell.padEnd(widths[i]!))).join("  ").trimEnd());
}

const ENGINE_LABELS: Record<string, string> = {
  chatgpt: "ChatGPT",
  perplexity: "Perplexity",
  ai_overviews: "AI Overviews",
  ai_mode: "AI Mode",
  gemini: "Gemini",
  claude: "Claude",
};

const ENGINE_SHORT: Record<string, string> = {
  chatgpt: "GPT",
  perplexity: "PPLX",
  ai_overviews: "AIO",
  ai_mode: "AIM",
  gemini: "GEM",
  claude: "CLD",
};

export function engineLabel(key: string): string {
  return ENGINE_LABELS[key] ?? key;
}

function runRef(number: number | null | undefined, date: string): string {
  return number ? `run ${number} · ${date}` : `run of ${date}`;
}

function periodLines(p: Period | undefined): string[] {
  if (!p) return [];
  return p.line ? ["", p.line] : [];
}

export function formatBrands(r: BrandsResponse): string[] {
  if (r.brands.length === 0) return ["No brands in this workspace yet."];
  const rows = r.brands.map((b: Brand) => [
    b.name,
    b.id,
    b.website,
    b.cadence,
    b.state,
    String(b.groups.length),
    b.latest_publication ? runRef(b.latest_publication.run_number, b.latest_publication.run_date) : "nothing published yet",
  ]);
  return table(["NAME", "ID", "WEBSITE", "CADENCE", "STATE", "GROUPS", "LATEST RUN"], rows);
}

/** The market lines of a run asked in several markets; none for a run of one market. */
export function marketLines(m: ResultsMarkets | undefined): string[] {
  if (!m) return [];
  const label = (id: string) => (id === "all" ? "All markets" : id) + (id === m.primary ? " (primary)" : "");
  const list = m.list.map((x) => label(x.id) + (x.state === "missing" ? " (missing)" : ""));
  return [`Market: ${label(m.market)}`, `Markets in this run: ${list.join(", ")}`];
}

export function formatResults(doc: ResultsDocument, groupName?: string): string[] {
  const c = doc.context;
  const out: string[] = [];
  out.push(`${doc.brand.name} · ${runRef(c.run.number, c.run.date)} · publication v${c.publication.version}`);
  out.push(...marketLines(doc.markets));
  if (groupName) out.push(`Prompt group: ${groupName}`);
  out.push(`${c.prompts} prompts · ${c.engines.length} engines · run ${c.run.state}`);
  out.push("");
  out.push(`Named in ${ofBase(doc.counts.overall)}`);
  out.push(`Linked in ${ofBase(doc.counts.linked)}`);

  if (c.engines.length) {
    out.push("", "By engine");
    out.push(
      ...table(
        ["ENGINE", "NAMED IN"],
        c.engines.map((e) => [e.label + (e.short ? " (short)" : ""), ofBase(doc.counts.by_engine[e.key])]),
        "  ",
      ),
    );
  }

  const stages = ["tofu", "mofu", "bofu"].filter((s) => doc.counts.by_stage?.[s]);
  if (stages.length) {
    out.push("", "By stage");
    out.push(...table(["STAGE", "NAMED IN"], stages.map((s) => [s.toUpperCase(), ofBase(doc.counts.by_stage[s])]), "  "));
  }

  if (doc.competitors.length) {
    out.push("", "Competitors");
    out.push(
      ...table(
        ["RANK", "NAME", "NAMED IN"],
        doc.competitors.map((x) => [x.rank === null ? "-" : String(x.rank), x.name, ofBase(x.k === undefined ? null : { k: x.k, n: x.n })]),
        "  ",
      ),
    );
  }

  if (c.breaks.length) {
    out.push("", "Breaks in the series");
    for (const b of c.breaks) out.push(`  ${b.date}  ${b.engine ? engineLabel(b.engine) : "All engines"}  ${b.note}`);
  }

  out.push(...periodLines(doc.period));
  return out;
}

function mark(v: Verdict | null | undefined): string {
  if (!v) return "";
  if (v.state === "named_linked") return "NL";
  if (v.state === "named") return "N";
  if (v.state === "linked") return "L";
  return "-";
}

export function formatPrompts(doc: PromptsDocument, brandName: string, groupName?: string): string[] {
  const out: string[] = [];
  // A MARKET column only when the rows are of more than one market (All markets of a run asked in several).
  const markets = new Set(doc.prompts.map((p) => p.market).filter(Boolean)).size;
  const byMarket = markets > 1;
  const count = byMarket ? `${new Set(doc.prompts.map((p) => p.id)).size} prompts · ${markets} markets` : `${doc.prompts.length} prompts`;
  out.push(`${brandName} · ${runRef(doc.run.number, doc.run.date)} · ${count}`);
  if (groupName) out.push(`Prompt group: ${groupName}`);
  out.push("");
  if (doc.prompts.length === 0) return [...out, "No prompts in this run."];
  const keys = doc.engines.map((e) => e.key);
  const headers = ["ID", ...(byMarket ? ["MARKET"] : []), "STAGE", "NAMED ON", ...doc.engines.map((e) => ENGINE_SHORT[e.key] ?? e.label)];
  const rows = doc.prompts.map((p) => {
    const asked = keys.filter((k) => p.verdicts[k]).length;
    return [p.id, ...(byMarket ? [p.market ?? ""] : []), p.stage, `${p.named_engines} of ${asked} engines`, ...keys.map((k) => mark(p.verdicts[k]))];
  });
  const lines = table(headers, rows);
  out.push(lines[0]!);
  doc.prompts.forEach((p, i) => {
    out.push(lines[i + 1]!);
    out.push(`      ${p.text}`);
  });
  out.push("");
  out.push("NL named and linked · N named · L linked, not named · - neither · blank: not asked");
  out.push(`Engines: ${doc.engines.map((e) => `${ENGINE_SHORT[e.key] ?? e.label} ${e.label}`).join(", ")}`);
  out.push(...periodLines(doc.period));
  return out;
}

function indentText(text: string, pad = "  "): string[] {
  return text.split(/\r?\n/).map((l) => (l ? pad + l : ""));
}

export function formatAnswers(r: AnswersResponse, brandName: string, engineFilter?: string): string[] {
  const out: string[] = [];
  out.push(`${brandName} · ${r.prompt_id} · run ${r.run_id}`);
  out.push(`Prompt: ${r.prompt}`);
  const keys = Object.keys(r.engines).filter((k) => !engineFilter || k === engineFilter);
  if (keys.length === 0) {
    out.push("", engineFilter ? `No answer from ${engineLabel(engineFilter)} for this prompt in this run.` : "No engine answered this prompt in this run.");
    return out;
  }
  for (const k of keys) {
    const a = r.engines[k]!;
    out.push("");
    out.push(`== ${engineLabel(k)}${a.model ? ` (${a.model})` : ""} ==`);
    if (a.status !== "ok") {
      out.push(`Status: ${a.status === "no_answer" ? "no answer" : "error"}`);
      continue;
    }
    out.push(`Tracked names found: ${a.matches.length ? a.matches.map((m) => m.name + (m.linked ? " (linked)" : "")).join(", ") : "none"}`);
    if (a.sources.length) {
      out.push(`Sources (${a.sources.length}):`);
      a.sources.forEach((s, i) => out.push(`  ${i + 1}. ${s.title ? `${s.title} · ` : ""}${s.url}`));
    } else {
      out.push("Sources: none");
    }
    out.push("Answer:");
    out.push(...indentText(a.text));
  }
  return out;
}

const SITES_SHOWN = 20;

/** The sites the answers cite, and with --channels the answers citing the brand's own channels. */
export function formatSources(doc: SourcesResponse, groupName?: string, withChannels = false): string[] {
  const out: string[] = [];
  out.push(`${doc.brand.name} · ${runRef(doc.run.number, doc.run.date)} · cited sites`);
  if (groupName) out.push(`Prompt group: ${groupName}`);
  out.push("");
  if (doc.sites.length === 0) {
    out.push(`No site is cited in ${doc.base} answers.`);
  } else {
    const shown = doc.sites.slice(0, SITES_SHOWN);
    out.push(shown.length < doc.total_sites ? `Sites cited in ${doc.base} answers (${shown.length} of ${doc.total_sites} sites; --json lists ${doc.listed})` : `Sites cited in ${doc.base} answers (${doc.total_sites} ${doc.total_sites === 1 ? "site" : "sites"})`);
    out.push(
      ...table(
        ["SITE", "TYPE", "CITED IN", "NAMING YOU", "NAMING A COMPETITOR"],
        shown.map((x) => [x.domain + (x.own ? " (yours)" : ""), x.type_label, `${x.cites} of ${doc.base}`, String(x.cites_won), String(x.cites_lost)]),
        "  ",
      ),
    );
  }
  for (const c of doc.claims) if (c.sentence) out.push("", c.sentence);
  if (withChannels) out.push("", ...channelLines(doc.channels));
  out.push(...periodLines(doc.period));
  return out;
}

const CHANNEL_STATE: Record<string, string> = {
  not_known: "Channels are listed, but this run's answers have not been counted with them yet.",
  recounting: "Your channels are being counted again. Try again shortly.",
  empty: "No channels or profiles are listed for this brand.",
  no_run: "There is no published run to count channels in yet.",
};

function channelLines(ch: SourcesResponse["channels"]): string[] {
  if (!ch) return ["Your channels: not counted for this brand."];
  const out = ["Your channels"];
  if (ch.state !== "ready") {
    out.push(CHANNEL_STATE[ch.state] ?? `State: ${ch.state}.`);
    return out;
  }
  if (ch.answers) out.push(`Answers citing a channel: ${ofBase(ch.answers)}`);
  else if (ch.base) out.push(`Answers in the run: ${ch.base.answers}`);
  if (ch.linked_split) {
    const l = ch.linked_split;
    out.push(`Of the answers citing your own pages: ${l.website_only} website only, ${l.channels_only} channels only, ${l.both} both`);
  }
  if (ch.outcomes) {
    const o = ch.outcomes;
    out.push(`Answers citing only channels: ${o.named} name you, ${o.competitor} name a competitor, ${o.nobody} name nobody`);
  }
  for (const s of ch.statement) out.push("", s);
  if (ch.by_channel.length) {
    out.push("", ch.channels_total > ch.by_channel.length ? `By channel (${ch.by_channel.length} of ${ch.channels_total}; --json has every one)` : "By channel");
    out.push(...table(["CHANNEL", "CATEGORY", "ANSWERS"], ch.by_channel.map((c) => [c.label ?? c.url, c.category, c.answers === null ? "not known" : String(c.answers)]), "  "));
  }
  if (ch.items.length) {
    out.push("", ch.items_total > ch.items.length ? `Cited pages (${ch.items.length} of ${ch.items_total}; --json has every one)` : "Cited pages");
    out.push(...table(["PAGE", "ANSWERS"], ch.items.map((i) => [i.page, String(i.answers)]), "  "));
  }
  const lines = Object.values(ch.lines).filter((l): l is string => !!l);
  if (lines.length) out.push("", ...lines);
  return out;
}
