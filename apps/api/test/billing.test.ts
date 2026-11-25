// Run with npx tsx --test apps/api/test/billing.test.ts on Node 22.13+.
import assert from "node:assert/strict";
import { test } from "node:test";
import { createHmac, timingSafeEqual } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { stripeHook } from "../src/billing";

// Workers exposes timingSafeEqual on SubtleCrypto.
Object.assign(crypto.subtle, { timingSafeEqual });
const workspace = "test-workspace";
function fixture() {
  const db = new DatabaseSync(":memory:");
  db.exec(`CREATE TABLE workspaces (id TEXT PRIMARY KEY, name TEXT, plan TEXT, billing_interval TEXT,
    subscription_status TEXT, stripe_customer_id TEXT, stripe_subscription_id TEXT, founding INTEGER,
    current_period_end INTEGER);
    INSERT INTO workspaces VALUES ('test-workspace','Demo','pro','month','active','cus_fixture','sub_current',0,0);`);
  const env = {
    STRIPE_WEBHOOK_SECRET: "fixture-signature", STRIPE_SECRET_KEY: "fixture-key",
    DB: { prepare(sql: string) { return { bind(...values: any[]) {
      const statement = db.prepare(sql);
      return { first: () => statement.get(...values), run: () => {
        const { changes } = statement.run(...values);
        return { meta: { changes } };
      } };
    } }; } },
  };
  return {
    status: () => db.prepare("SELECT stripe_subscription_id, subscription_status FROM workspaces").get(),
    async send(type: string, object: object) {
      const body = JSON.stringify({ type, data: { object } });
      const t = Math.floor(Date.now() / 1000);
      const sig = createHmac("sha256", env.STRIPE_WEBHOOK_SECRET).update(t + "." + body).digest("hex");
      return stripeHook.request("/stripe", { method: "POST", headers: { "stripe-signature": `t=${t},v1=${sig}` }, body }, env);
    },
  };
}
const sub = (id: string, status: string) => ({
  id, status, customer: "cus_fixture", metadata: { workspace_id: workspace },
  items: { data: [{ price: { lookup_key: "youasked_pro_month" } }] },
});

test("late Checkout completion for an old canceled subscription preserves the replacement", async (t) => {
  const f = fixture();
  t.mock.method(globalThis, "fetch", async () => Response.json(sub("sub_old", "canceled")));
  const res = await f.send("checkout.session.completed", { subscription: "sub_old", client_reference_id: workspace, customer: "cus_fixture" });
  assert.equal(res.status, 200);
  assert.equal(f.status()?.stripe_subscription_id, "sub_current");
  assert.equal(f.status()?.subscription_status, "active");
});

test("a failed Stripe refresh retries without applying a stale event snapshot", async (t) => {
  const f = fixture();
  t.mock.method(globalThis, "fetch", async () => Response.json({}, { status: 503 }));
  const res = await f.send("customer.subscription.updated", sub("sub_current", "unpaid"));
  assert.ok(res.status >= 500);
  assert.equal(f.status()?.subscription_status, "active");
});

test("the active subscription can still be canceled", async (t) => {
  const f = fixture();
  const ended = sub("sub_current", "canceled");
  t.mock.method(globalThis, "fetch", async () => Response.json(ended));
  assert.equal((await f.send("customer.subscription.deleted", ended)).status, 200);
  assert.equal(f.status()?.subscription_status, "canceled");
});
