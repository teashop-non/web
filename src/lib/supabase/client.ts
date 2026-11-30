"use client";
import { createBrowserClient } from "@supabase/ssr";
import type { Database } from "@/lib/database.types";
import { supabaseKey, supabaseUrl } from "@/lib/env";

/** Client Component 用 (例如直接上傳圖片到 Storage) */
export function createClient() {
  return createBrowserClient<Database>(
    supabaseUrl(),
    supabaseKey(),
  );
}
