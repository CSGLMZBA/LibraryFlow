import assert from "node:assert/strict";
import { getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { FirestoreAuthStateStore } from "../../../apps/backend/src/repositories/auth-state-store.ts";
import { accountSessionPolicy, tokenProof } from "../../../apps/backend/src/services/account-session-policy.ts";

// Replace provider I/O only; routes, token error mapping and account policy stay real.
export async function accountFixture(t) {
  if (!getApps().length) initializeApp({ projectId: "libraryflow-authorization-test" });
  const data = new Map();
  let unavailable = false;
  t.mock.method(FirestoreAuthStateStore.prototype, "transaction", async (operation) => {
    if (unavailable) throw new Error("Injected account storage outage");
    const staged = structuredClone(data);
    const result = await operation({
      async get(path) { return structuredClone(staged.get(path) ?? null); },
      async query(collection, field, value) {
        return [...staged].filter(([path, item]) => path.startsWith(`${collection}/`) && item[field] === value)
          .map(([, item]) => structuredClone(item));
      },
      set(path, value) { staged.set(path, structuredClone(value)); },
      create(path, value) { assert.equal(staged.has(path), false); staged.set(path, structuredClone(value)); },
    });
    data.clear();
    for (const [key, value] of staged) data.set(key, value);
    return result;
  });
  const auth = getAuth();
  const now = Math.floor(Date.now() / 1000);
  const identities = {
    alice: { uid: "alice", role: "reader" },
    bob: { uid: "bob", role: "reader" },
    publisher: { uid: "publisher", role: "publisher" },
    moderator: { uid: "moderator", role: "moderator" },
    banned: { uid: "banned", role: "reader" },
    deleting: { uid: "deleting", role: "reader" },
    disabled: { uid: "disabled", role: "reader" },
  };
  const providerErrors = {
    invalid: "auth/invalid-id-token", revoked: "auth/id-token-revoked", expired: "auth/id-token-expired",
  };
  t.mock.method(auth, "verifyIdToken", async (token, checkRevoked) => {
    assert.equal(checkRevoked, true);
    if (token === "provider-outage") throw new Error("Injected provider outage");
    if (providerErrors[token] || !identities[token]) throw Object.assign(new Error("Invalid token"), { code: providerErrors[token] ?? "auth/invalid-id-token" });
    return { uid: identities[token].uid, auth_time: now, iat: now };
  });
  t.mock.method(auth, "getUser", async (uid) => ({
    uid, disabled: uid === "disabled", customClaims: { role: identities[uid].role },
    displayName: `Verified ${uid}`, email: `${uid}@example.test`,
  }));
  // Bootstrap through the same policy used by login; protected routes may not bootstrap.
  for (const [token, identity] of Object.entries(identities)) {
    await accountSessionPolicy.authorize(tokenProof(identity.uid, now, now, token), { bootstrap: true });
  }
  const restrict = (uid, kind) => {
    const key = `accounts/${uid}`;
    data.set(key, {
      ...data.get(key), uid, revision: 2,
      ...(kind === "deletion" ? { deletionRequestedAt: new Date().toISOString() } : {
        ban: { startsAt: new Date(Date.now() - 1000).toISOString(), permanent: true, reason: "Test ban" },
      }),
    });
  };
  restrict("banned", "ban");
  restrict("deleting", "deletion");
  return { data, restrict, failStorage() { unavailable = true; } };
}
