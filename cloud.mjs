// Public client configuration only. Never add OAuth secrets or privileged keys.
export const projectURL = "";
export const publishableKey = "";
export const configured = Boolean(projectURL && publishableKey);
export async function connect() {
  const { createClient } = await import("./supabase.mjs");
  return createClient(projectURL, publishableKey, {
    auth: {
      flowType: "pkce",
      storageKey: "kai-vision-auth",
      storage: sessionStorage,
    },
  });
}
