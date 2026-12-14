import { expect, test } from "nsh/test";
import { appendClientSocketParams } from "./backend/auth";

test("the socket handshake only advertises protocol capabilities", () => {
  const url = new URL("wss://example.org");
  appendClientSocketParams(url);
  expect([...url.searchParams.keys()].sort()).toEqual(["clientCapabilities", "frameParts", "orchestrationProtocol"]);
});
