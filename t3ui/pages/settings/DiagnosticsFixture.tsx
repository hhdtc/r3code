import { mount, signal, Text, View } from "nsh";
import { DiagnosticsView } from "./Diagnostics";
import type { BackendStatus } from "../../store";

const status = signal<BackendStatus>("disconnected");
const active = signal(true);
const calls = signal<string[]>([]);
async function request(method: string) { calls.set([...calls(), method]); return null; }
mount(() => <View class="flex-1">
  <Text>{`Requests: ${calls().length}`}</Text>
  <Each of={calls()} key={(call) => call}>{(call) => <Text>{call()}</Text>}</Each>
  <DiagnosticsView status={status()} connectionError={null} environmentKey="fixture" active={active()} request={request} onConnect={() => status.set("connected")} />
</View>);
