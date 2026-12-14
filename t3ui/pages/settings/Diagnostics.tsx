import { effect, signal, Storage, Text, untracked, View } from "nsh";
import { codeTextStyle } from "../../typography";
import { openInEditor } from "../../components/header/gitRuntime";
import { effectiveEditor, readAvailableEditors } from "../../components/header/openInLogic";
import { serverObservability } from "./settingsState";
import { buildIdentity } from "../../buildIdentity";
import { GPUI_BACKEND_LABEL, WEBVIEW_ENGINE_LABEL, sampleHostIdentity, type HostIdentity } from "../../desktop/hostInfo";
import { desktop } from "../../desktop/runtime";
import { SettingsSection } from "../../components/SettingsLayout";
import { backendError, backendStatus, backendUrl, openSettings, requestBackend, settingsOpen, settingsSection, type BackendStatus } from "../../store";

type LoadState<T> = { kind: "idle" | "loading" } | { kind: "loaded"; data: T } | { kind: "error"; message: string };
type Request = (method: string, payload: unknown) => Promise<unknown>;
function value<T>(state: LoadState<T>): T | null { return state.kind === "loaded" ? state.data : null; }
function loadError<T>(state: LoadState<T>): string | null { return state.kind === "error" ? state.message : null; }
/** formatEnvironmentQueryError: the error's message, or the generic line when it has none. */
function errorText(cause: unknown): string { return cause instanceof Error && cause.message.trim().length > 0 ? cause.message : "The environment request failed."; }
function HostRow(props: { label: string; value: string; first?: boolean }) {
  return (
    <View class={`flex-row items-center justify-between px-4 py-2.5 ${props.first ? "" : "border-t border-border"}`}>
      <Text class="text-xs text-muted-foreground">{props.label}</Text>
      <Text class="text-xs text-foreground" style={codeTextStyle()}>{props.value}</Text>
    </View>
  );
}

/** App and native-host identity: app version/build (buildIdentity.ts), the NSH/GPUI backend and the in-app
 * preview WebView (constants; this app has no Electron/Chromium/V8 triad to port), the macOS version/build
 * (sampled once through `sw_vers`, when the desktop app supplies `sampleHostIdentity`), and the data directory.
 */
function HostPanel(props: { identity: LoadState<HostIdentity>; hasSampler: boolean; dataDir: string | null | undefined }) {
  const identity = value(props.identity);
  const osLine = () => {
    if (identity) return `macOS ${identity.macosVersion ?? "unknown"}${identity.macosBuild ? ` (${identity.macosBuild})` : ""} · ${identity.arch}`;
    if (!props.hasSampler) return "Available in the desktop app";
    if (props.identity.kind === "error") return loadError(props.identity) ?? "Unavailable";
    return "Loading...";
  };
  return (
    <SettingsSection title="Host">
      <HostRow first label="App version" value={`${buildIdentity.r3Version} · ${buildIdentity.r3Sha === "unknown" ? "unknown" : buildIdentity.r3Sha.slice(0, 7)}${buildIdentity.r3Dirty ? " (dirty)" : ""}`} />
      <HostRow label="NSH host" value={GPUI_BACKEND_LABEL} />
      <HostRow label="WebView engine" value={WEBVIEW_ENGINE_LABEL} />
      <HostRow label="Operating system" value={osLine()} />
      <HostRow label="Data directory" value={props.dataDir ?? "Unavailable"} />
    </SettingsSection>
  );
}

export function DiagnosticsView(props: {
  status: BackendStatus;
  connectionError: string | null;
  environmentKey: string;
  active: boolean;
  request: Request;
  onConnect: () => void;
  /** `observability.logsDirectoryPath` of the connected server, and the action that opens it in the editor. */
  logsDirectoryPath?: string | null;
  openLogsFolder?: (path: string) => Promise<void>;
  /** The macOS version/build (sampled through `sw_vers`, desktop/hostInfo.ts); absent in fixtures/tests and in
   * the browser build, where the Host panel shows its always-available fields only. */
  sampleHostIdentity?: () => Promise<HostIdentity>;
  /** The app's writable data directory (desktop/runtime.ts `dataDir()`); `null` off desktop (the browser build). */
  dataDir?: string | null;
}) {
  const openingLogs = signal(false);
  const logsError = signal<string | null>(null);
  async function openLogs() {
    const path = props.logsDirectoryPath;
    if (!path || !props.openLogsFolder || openingLogs()) return;
    openingLogs.set(true);
    logsError.set(null);
    try { await props.openLogsFolder(path); } catch (cause) { logsError.set(cause instanceof Error && cause.message ? cause.message : "Unable to open logs folder."); }
    openingLogs.set(false);
  }
  const hostIdentity = signal<LoadState<HostIdentity>>({ kind: "idle" });
  effect(() => {
    const active = props.active;
    if (!active || !props.sampleHostIdentity) return undefined;
    if (hostIdentity().kind !== "idle") return undefined;
    const sample = props.sampleHostIdentity;
    hostIdentity.set({ kind: "loading" });
    untracked(() => {
      sample().then(
        (data) => hostIdentity.set({ kind: "loaded", data }),
        (cause) => hostIdentity.set({ kind: "error", message: errorText(cause) }),
      );
    });
    return undefined;
  });

  return <View class="gap-6">
    <HostPanel identity={hostIdentity()} hasSampler={!!props.sampleHostIdentity} dataDir={props.dataDir} />
    {props.status !== "connected" ? <View class="items-start gap-3 px-4">
      <Text class="text-sm text-muted-foreground">{props.status === "connecting" ? "Connecting to environment..." : "Connect an environment to see diagnostics."}</Text>
      {props.connectionError ? <Text class="text-xs text-destructive">{props.connectionError}</Text> : null}
      {props.status !== "connecting" ? <View accessibilityLabel="Connect diagnostics environment" onPress={props.onConnect} class="rounded-md border border-border px-3 py-1.5 hover:bg-accent"><Text class="text-xs text-foreground">Connect environment</Text></View> : null}
    </View> : null}
    {props.status === "connected" ? <>
      <SettingsSection title="Logs">
        {props.logsDirectoryPath ? <Text class="px-4 py-3 text-sm text-foreground" onPress={() => void openLogs()}>{openingLogs() ? "Opening..." : "Open logs folder"}</Text> : null}
        {logsError() ? <Text class="px-4 text-xs text-destructive">{logsError()}</Text> : null}
      </SettingsSection>
    </> : null}
  </View>;
}

async function openLogsInEditor(path: string) {
  const config = await requestBackend("server.getConfig", {});
  const last = await Storage.getItem("lastEditor").catch(() => null);
  const editor = effectiveEditor(last, readAvailableEditors(config));
  if (!editor) throw new Error("No editor is available to open the folder.");
  await openInEditor(path, editor, requestBackend);
}

export function DiagnosticsSettings() {
  const logs = serverObservability()?.logsDirectoryPath;
  return <DiagnosticsView
    logsDirectoryPath={typeof logs === "string" ? logs : null} openLogsFolder={openLogsInEditor}
    status={backendStatus()} connectionError={backendError()} environmentKey={backendUrl()} active={settingsOpen() && settingsSection() === "/settings/diagnostics"}
    request={requestBackend} onConnect={() => openSettings("/settings/connections")}
    sampleHostIdentity={sampleHostIdentity} dataDir={desktop().dataDir()}
  />;
}
