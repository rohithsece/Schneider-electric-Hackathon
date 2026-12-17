import { sql } from "drizzle-orm";
import { integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

/** Historical adapter snapshots — append-only style rows. */
export const demandSourceSnapshots = sqliteTable("demand_source_snapshots", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  sourceId: text("source_id").notNull(),
  fetchedAt: text("fetched_at").notNull(),
  status: text("status").notNull(),
  sourceUrl: text("source_url"),
  error: text("error"),
  payloadJson: text("payload_json"),
  rawCachePath: text("raw_cache_path"),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
});

export const demandSourceStatus = sqliteTable("demand_source_status", {
  sourceId: text("source_id").primaryKey(),
  name: text("name").notNull(),
  sourceUrl: text("source_url").notNull(),
  lastSuccessAt: text("last_success_at"),
  lastAttemptAt: text("last_attempt_at"),
  status: text("status").notNull(),
  error: text("error"),
  schedule: text("schedule").notNull(),
});

export const demandRecords = sqliteTable("demand_records", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  scope: text("scope").notNull(),
  scopeKey: text("scope_key").notNull(),
  date: text("date").notNull(),
  demandMetMw: real("demand_met_mw"),
  peakDemandMw: real("peak_demand_mw"),
  frequencyHz: real("frequency_hz"),
  provenance: text("provenance").notNull(),
  sourceName: text("source_name").notNull(),
  fetchedAt: text("fetched_at"),
});

export const generationMixRecords = sqliteTable("generation_mix_records", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  scope: text("scope").notNull(),
  scopeKey: text("scope_key").notNull(),
  asOf: text("as_of").notNull(),
  solarMw: real("solar_mw"),
  windMw: real("wind_mw"),
  hydroMw: real("hydro_mw"),
  biomassMw: real("biomass_mw"),
  otherMw: real("other_mw"),
  provenance: text("provenance").notNull(),
  sourceName: text("source_name").notNull(),
  fetchedAt: text("fetched_at"),
});
