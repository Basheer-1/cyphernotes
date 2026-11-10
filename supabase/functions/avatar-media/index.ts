import { createClient } from "@supabase/supabase-js";
import { createAvatarHandler } from "./handler.ts";
const url = Deno.env.get("SUPABASE_URL")!;
const options = { auth: { persistSession: false, autoRefreshToken: false } };
Deno.serve(
  createAvatarHandler({
    brokerKey: Deno.env.get("STUDENT_BROKER_KEY") ?? "",
    service: createClient(
      url,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      options,
    ),
    scoped: (token) =>
      createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
        ...options,
        global: { headers: { Authorization: `Bearer ${token}` } },
      }),
  }),
);
