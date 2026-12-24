import { neon } from "@neondatabase/serverless";

export type Row = Record<string, unknown>;
export type Query = (text: string, params?: unknown[]) => Promise<Row[]>;

export const query: Query = (text, params = []) => {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  return neon(url).query(text, params) as Promise<Row[]>;
};
