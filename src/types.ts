// The parts of the Firemark API's responses the human output reads. The full shapes are in the API's
// OpenAPI document (GET /api/v1/openapi.json); --json prints the bodies as they come.

export interface Count {
  k: number;
  n: number;
  share?: number;
}

export interface Publication {
  version: number;
  reason: string;
  published_at: string;
  run_id: string;
  run_number: number | null;
  run_date: string;
}

export interface PromptGroup {
  id: string;
  name: string;
  revision: number;
  prompts: number;
  updated_at: string;
}

/** How often a brand runs. `every_3_days` is in the API's values; a plan may not offer it yet. */
export type Cadence = "monthly" | "weekly" | "every_3_days" | "daily";

export interface Brand {
  id: string;
  name: string;
  website: string;
  /** One of `Cadence`; any other string is printed as it comes. */
  cadence: Cadence | (string & {});
  state: string;
  created_at: string;
  latest_publication: Publication | null;
  groups: PromptGroup[];
}

export interface BrandsResponse {
  account_id: string;
  brands: Brand[];
}

export interface PeriodRun {
  run_id: string;
  number: number | null;
  date: string;
}

export interface Period {
  range: string;
  label: string;
  runs: number;
  selected_run: PeriodRun | null;
  line: string | null;
}

export interface ResultsEngineInfo {
  key: string;
  label: string;
  asked: number;
  base: number;
  short: boolean;
}

export interface ResultsDocument {
  schema: "results";
  brand: { id: string; name: string; domains: string[] };
  context: {
    run: { id: string; number: number; date: string; state: string; runs_to_date: number };
    publication: { version: number; reason: string };
    prompts: number;
    engines: ResultsEngineInfo[];
    breaks: { engine: string | null; kind: string; run_id: string; date: string; note: string }[];
  };
  counts: {
    overall: Count;
    linked: Count;
    by_engine: Record<string, Count>;
    by_stage: Record<string, Count>;
  };
  competitors: { id: string; name: string; k?: number; n: number; floored: boolean; rank: number | null }[];
  period?: Period;
  /** Only in the documents of a run asked in several markets. */
  markets?: ResultsMarkets;
}

export interface ResultsMarkets {
  /** The market these documents are for: a market id, or "all" for All markets. */
  market: string;
  /** The primary market when published. */
  primary: string;
  list: { id: string; state: "counted" | "missing" }[];
}

export interface Verdict {
  state: "named_linked" | "named" | "linked" | "absent";
  named: boolean;
  linked: boolean;
}

export interface PromptsDocument {
  schema: "prompts";
  run: { id: string; number: number; date: string };
  publication_version: number;
  engines: { key: string; label: string }[];
  prompts: {
    id: string;
    text: string;
    stage: string;
    verdicts: Record<string, Verdict | null>;
    named_engines: number;
    branded?: boolean;
    /** The row's market; with All markets, each prompt has a row per market. */
    market?: string;
  }[];
  period?: Period;
}

export interface EngineAnswer {
  status: "ok" | "no_answer" | "error";
  text: string;
  snippet: string | null;
  sources: { url: string; title: string | null; domain: string }[];
  model: string | null;
  matches: { id: string; name: string; linked: boolean }[];
}

export interface AnswersResponse {
  schema: "answer";
  brand_id: string;
  run_id: string;
  prompt_id: string;
  prompt: string;
  engines: Record<string, EngineAnswer>;
}

export interface SourceSite {
  domain: string;
  cites: number;
  cites_won: number;
  cites_lost: number;
  own: boolean;
  tracked: string | null;
  rank: number;
  type: string;
  type_label: string;
}

export interface ChannelsBlock {
  available: boolean;
  state: "ready" | "not_known" | "recounting" | "empty" | "no_run";
  base: { answers: number; by_engine: Record<string, number> } | null;
  answers: (Count & { share: number | null }) | null;
  linked_split: { website_only: number; channels_only: number; both: number } | null;
  outcomes: { named: number; competitor: number; nobody: number } | null;
  /** Firemark's wording; printed as it comes. */
  statement: string[];
  lines: Record<string, string | null>;
  by_channel: { kind: string; key: string; url: string; label: string | null; category: string; answers: number | null; line: string }[];
  channels_total: number;
  by_category: { category: string; name: string; channels: number; answers: number | null }[];
  items: { page: string; pages: number; category: string; answers: number }[];
  items_total: number;
}

export interface SourcesResponse {
  brand: { id: string; name: string };
  run: { id: string; number: number | null; date: string; is_latest: boolean };
  base: number;
  total_sites: number;
  listed: number;
  sites: SourceSite[];
  claims: { sentence: string }[];
  period?: Period;
  /** Only with `channels=true`, and only for a brand whose channels are counted. */
  channels?: ChannelsBlock;
}
