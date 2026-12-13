// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import type { PublicUser } from "@mindora/shared";
import { AuthContext, type AuthState } from "../auth/context";
import { apiClient } from "../../services/api-client";
import { ChildSelectionProvider, useChildSelection } from "./ChildSelection";

it("discards a late response after switching accounts and rejects inaccessible selections", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const host = document.createElement("div");
  const root = createRoot(host);
  const pending: Array<(value: unknown) => void> = [];
  vi.spyOn(apiClient, "get").mockImplementation(
    () => new Promise((resolve) => pending.push(resolve)),
  );
  const user = (id: string): PublicUser => ({
    id,
    role: "PARENT",
    status: "ACTIVE",
    displayName: id,
    email: `${id}@mindora.invalid`,
  });
  function View() {
    const selection = useChildSelection();
    return (
      <>
        <span>{selection.children.map((c) => c.displayName).join(",")}</span>
        <b>{selection.selected}</b>
        <button onClick={() => selection.select("1")}>Select</button>
      </>
    );
  }
  function render(state: AuthState) {
    root.render(
      <AuthContext.Provider
        value={{ state, login: vi.fn(), logout: vi.fn(), retry: vi.fn() }}
      >
        <ChildSelectionProvider>
          <View />
        </ChildSelectionProvider>
      </AuthContext.Provider>,
    );
  }
  try {
    await act(async () => render({ status: "authenticated", user: user("1") }));
    await act(async () => render({ status: "authenticated", user: user("2") }));
    await act(async () =>
      pending[1]!({ data: { data: [{ id: "2", displayName: "Second" }] } }),
    );
    await act(async () =>
      pending[0]!({ data: { data: [{ id: "1", displayName: "First" }] } }),
    );
    expect(host.textContent).toContain("Second");
    expect(host.textContent).not.toContain("First");
    await act(async () => host.querySelector("button")!.click());
    expect(host.querySelector("b")?.textContent).toBe("");
    await act(async () => render({ status: "guest" }));
    expect(host.textContent).not.toContain("Second");
  } finally {
    await act(async () => root.unmount());
    vi.restoreAllMocks();
  }
});
