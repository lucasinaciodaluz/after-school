import { pgTable, text, timestamp, uuid, date, jsonb } from "drizzle-orm/pg-core";

export const children = pgTable("children", {
  id: uuid("id").primaryKey().defaultRandom(),
  parentId: uuid("parent_id").notNull(),
  name: text("name").notNull(),
  birthDate: date("birth_date", { mode: "string" }).notNull(),
  aptitudes: jsonb("aptitudes").$type<string[]>().default([]).notNull(),
  routineNotes: text("routine_notes"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export type Child = typeof children.$inferSelect;
export type NewChild = typeof children.$inferInsert;

export const activitySuggestions = pgTable("activity_suggestions", {
  id: uuid("id").primaryKey().defaultRandom(),
  childId: uuid("child_id")
    .notNull()
    .references(() => children.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  description: text("description").notNull(),
  durationMinutes: text("duration_minutes"),
  materials: jsonb("materials").$type<string[]>().default([]).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export type ActivitySuggestion = typeof activitySuggestions.$inferSelect;
