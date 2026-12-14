import { provider, seedServer } from "./FirstRunSeed";
import { replaceServerSettings } from "./pages/settings/settingsState";

seedServer({
  fresh: true,
  providers: [
    provider("codex", "codex", "Codex", { installed: false, status: "error", auth: { status: "unknown" } }),
  ],
});
replaceServerSettings({ providerInstances: { codex: { driver: "codex", enabled: true, config: { setupMode: "managed" } } } });
