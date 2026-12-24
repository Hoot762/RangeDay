// After Cloudflare Workers and Access are configured, set cloudSyncEnabled to
// true and apiBasePath to "/api". GitHub Pages and file:// always stay local-only.
window.rangeDayConfig = {
  cloudSyncEnabled: false,
  apiBasePath: "./api",
}
