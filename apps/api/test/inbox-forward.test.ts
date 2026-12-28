// Mail for any other address on the domain: it goes on to the team, and nobody's address is written in the code.
import assert from "node:assert/strict";
import { test } from "node:test";
import { handleEmail } from "../src/inbox";

const arrive = async (env: Record<string, string>, to = "someone@youasked.dev") => {
  const seen = { forwarded: [] as string[], rejected: [] as string[] };
  const message = { to, from: "writer@example.com", forward: async (a: string) => void seen.forwarded.push(a), setReject: (why: string) => void seen.rejected.push(why) };
  await handleEmail(message as any, env as any, (async () => new Response()) as any);
  return seen;
};

test("mail for another address goes to the one in the settings", async () => {
  assert.deepEqual(await arrive({ CATCHALL_FORWARD: "team@example.com" }), { forwarded: ["team@example.com"], rejected: [] });
  assert.deepEqual((await arrive({ CATCHALL_FORWARD: "team@example.com" }, "Hello@YouAsked.dev")).forwarded, ["team@example.com"]);
});

test("without that setting it goes back to the sender, and to nobody else", async () => {
  const seen = await arrive({});
  assert.deepEqual(seen.forwarded, []);
  assert.equal(seen.rejected.length, 1);
});
