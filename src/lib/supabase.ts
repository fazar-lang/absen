import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

function createMockSupabaseClient(): SupabaseClient {
  const missingError = {
    message:
      "Supabase belum dikonfigurasi. Tambahkan NEXT_PUBLIC_SUPABASE_URL dan NEXT_PUBLIC_SUPABASE_ANON_KEY.",
    code: "SUPABASE_NOT_CONFIGURED",
    details: "",
    hint: "",
  };

  const makeQueryBuilder = () => {
    const result = { data: null, error: missingError, count: 0 };
    const builder: Record<string, unknown> = {
      then: (
        onfulfilled?: (value: typeof result) => unknown,
        onrejected?: (reason: unknown) => unknown
      ) => Promise.resolve(result).then(onfulfilled, onrejected),
      catch: (onrejected?: (reason: unknown) => unknown) =>
        Promise.resolve(result).catch(onrejected),
      finally: (onfinally?: () => void) =>
        Promise.resolve(result).finally(onfinally),
    };

    const proxy = new Proxy(builder, {
      get(target, prop) {
        if (prop in target) return target[prop as string];
        if (prop === "maybeSingle" || prop === "single") {
          return async () => ({ data: null, error: missingError });
        }
        return () => proxy;
      },
    });
    return proxy;
  };

  const makeChannel = () => {
    const channel: Record<string, unknown> = {
      on: () => channel,
      subscribe: (cb?: (status: string) => void) => {
        if (typeof cb === "function") cb("CLOSED");
        return channel;
      },
      unsubscribe: async () => "ok",
    };
    return channel;
  };

  return {
    from: () => makeQueryBuilder(),
    channel: () => makeChannel(),
    removeChannel: async () => "ok",
    storage: {
      from: () => ({
        upload: async () => ({ data: null, error: missingError }),
        getPublicUrl: (path: string) => ({ data: { publicUrl: path } }),
        remove: async () => ({ data: null, error: missingError }),
      }),
    },
  } as unknown as SupabaseClient;
}

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

if (!isSupabaseConfigured) {
  console.warn(
    "[AI Studio] Supabase env vars missing — using non-crashing fallback client until NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY are set."
  );
}

export const supabase: SupabaseClient = isSupabaseConfigured
  ? createClient(supabaseUrl!, supabaseAnonKey!)
  : createMockSupabaseClient();
