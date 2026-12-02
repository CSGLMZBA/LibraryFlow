import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { act, create } from "react-test-renderer";
import { AuthProvider } from "../../apps/frontend/src/contexts/AuthContext.tsx";
import { AuthPage } from "../../apps/frontend/src/pages/AuthPage.tsx";
import { authService } from "../../apps/frontend/src/services/auth-service.ts";

test("registration explains reader accounts and submits only the reader role", async (t) => {
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", { configurable: true, value: new EventTarget() });
  let renderer;
  t.after(async () => {
    if (renderer) await act(async () => renderer.unmount());
    if (originalWindow) Object.defineProperty(globalThis, "window", originalWindow);
    else delete globalThis.window;
  });
  t.mock.method(authService, "getCurrentSession", async () => null);
  const register = t.mock.method(authService, "register", async () => ({
    success: true,
    data: { id: "reader", email: "reader@example.test", displayName: "Reader", role: "reader", createdAt: "2026-12-02T00:00:00Z" },
  }));
  await act(async () => { renderer = create(createElement(AuthProvider, null, createElement(AuthPage))); });
  const root = renderer.root;
  await act(async () => root.findByProps({ role: "tab", children: "Register" }).props.onClick());
  assert.equal(root.findAllByType("select").length, 0);
  assert.match(JSON.stringify(renderer.toJSON()), /apply to become a publisher after signing in/);
  await act(async () => {
    root.findByProps({ id: "auth-email" }).props.onChange({ target: { value: "reader@example.test" } });
    root.findByProps({ id: "auth-password" }).props.onChange({ target: { value: "Valid123!" } });
  });
  await act(async () => root.findByType("form").props.onSubmit({ preventDefault() {} }));
  assert.equal(register.mock.callCount(), 1);
  assert.deepEqual(register.mock.calls[0].arguments, ["reader@example.test", "Valid123!", "reader"]);
  assert.match(JSON.stringify(renderer.toJSON()), /Registration successful/);
});
