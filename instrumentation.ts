export async function register() {
  console.log("Server startup");

  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { ensureDataDirs } = await import("@/lib/dataLayout.mjs");
    try {
      ensureDataDirs();
    } catch (error) {
      // report only: an installation that starts today must keep starting
      console.warn("Could not create the data folders:", error);
    }
  }
}
