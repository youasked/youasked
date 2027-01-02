import assert from "node:assert/strict";
import test from "node:test";
import { appCantAsk, atLeast } from "../src/can-ask";

const from = (client: object | undefined) => ({ context: client ? { client } : null }) as never;

test("the web asks, and so does React Native from 0.4.5", () => {
  assert.equal(appCantAsk(from(undefined)), false);
  assert.equal(appCantAsk(from({ platform: "web" })), false);
  assert.equal(appCantAsk(from({ platform: "react-native", sdk: "react-native/0.4.5" })), false);
  assert.equal(appCantAsk(from({ platform: "ios", sdk: "react-native/0.5.0" })), false);
  assert.equal(appCantAsk(from({ platform: "react-native", sdk: "react-native/0.4.4" })), true);
});

test("iOS and Android can't ask yet, whatever their version", () => {
  assert.equal(appCantAsk(from({ platform: "ios", sdk: "swift/0.4.9" })), true);
  assert.equal(appCantAsk(from({ platform: "android", sdk: "android/1.0.0" })), true);
  assert.equal(appCantAsk(from({ platform: "android" })), true);
});

test("versions are compared as numbers", () => {
  assert.equal(atLeast("react-native/0.4.10", [0, 4, 5]), true);
  assert.equal(atLeast("react-native/0.10.0", [0, 4, 5]), true);
  assert.equal(atLeast("react-native/0.4.5-beta.1", [0, 4, 5]), true);
  assert.equal(atLeast("react-native/0.3.9", [0, 4, 5]), false);
  assert.equal(atLeast("react-native/", [0, 4, 5]), false);
  assert.equal(atLeast(undefined, [0, 4, 5]), false);
});
