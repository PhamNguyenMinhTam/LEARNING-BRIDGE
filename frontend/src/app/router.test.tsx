// @vitest-environment jsdom
import { act } from "react";
import { transferableAbortController } from "node:util";
import { createRoot, type Root } from "react-dom/client";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { PublicUser, UserRole } from "@mindora/shared";
import { AuthProvider } from "../modules/auth/AuthProvider";
import { loginDestination } from "../modules/auth/context";
import { apiClient, sessionExpired } from "../services/api-client";
import { routes } from "./router";

const user = (role: UserRole = "PARENT"): PublicUser => ({
  id: "1",
  displayName: "Synthetic User",
  email: "synthetic@mindora.invalid",
  role,
  status: "ACTIVE",
});
const ok = (account: PublicUser) => ({
  data: { success: true, data: { user: account }, error: null },
});
const unauthorized = { isAxiosError: true, response: { status: 401 } };
let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.stubGlobal(
    "AbortController",
    class {
      constructor() {
        return transferableAbortController();
      }
    },
  );
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  vi.spyOn(apiClient, "get").mockRejectedValue(unauthorized);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function renderAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  await act(async () =>
    root.render(
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>,
    ),
  );
  return router;
}
function field(name: string) {
  return container.querySelector<HTMLInputElement>(`input[name="${name}"]`)!;
}
async function submit() {
  await act(async () => {
    container
      .querySelector("form")!
      .dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
  });
}

it.each([
  ["/", "MINDORA learning platform"],
  ["/login", "Log in"],
  ["/register", "Create account"],
  ["/child", "Child Learning Space"],
  ["/missing", "Page not found"],
])("renders the public surface at %s", async (path, heading) => {
  await renderAt(path);
  expect(container.querySelector("h1")?.textContent).toBe(heading);
  if (path === "/child") expect(container.querySelector("nav")).toBeNull();
});

it("shows initialization, hides workspace content and then redirects guests", async () => {
  let finish!: (failure: unknown) => void;
  vi.mocked(apiClient.get).mockImplementation(
    () =>
      new Promise((_resolve, reject) => {
        finish = reject;
      }),
  );
  const router = await renderAt("/specialist");
  expect(container.querySelector('[role="status"]')?.textContent).toContain(
    "Checking",
  );
  expect(container.textContent).not.toContain("Specialist Workspace");
  await act(async () => finish(unauthorized));
  expect(router.state.location.pathname).toBe("/login");
  expect(field("email").labels?.[0]?.textContent).toContain("Email");
  expect(field("password").labels?.[0]?.textContent).toContain("Password");
  expect(field("email").required).toBe(true);
  expect(field("password").required).toBe(true);
});

it.each([
  ["SPECIALIST", "/specialist"],
  ["PARENT", "/parent"],
  ["ADMIN", "/admin"],
] as const)(
  "redirects a successful %s login to the compatible workspace",
  async (role, path) => {
    const post = vi.spyOn(apiClient, "post").mockResolvedValue(ok(user(role)));
    const router = await renderAt("/login");
    field("email").value = "synthetic@mindora.invalid";
    field("password").value = "a synthetic passphrase";
    await submit();
    expect(post).toHaveBeenCalledWith("/auth/login", {
      email: "synthetic@mindora.invalid",
      password: "a synthetic passphrase",
    });
    expect(router.state.location.pathname).toBe(path);
    expect(container.textContent).toContain("Synthetic User");
  },
);

it("blocks incompatible workspaces, supports logout and responds to session expiry", async () => {
  vi.mocked(apiClient.get).mockResolvedValue(ok(user()));
  const post = vi
    .spyOn(apiClient, "post")
    .mockResolvedValue({ data: { success: true } });
  const router = await renderAt("/admin");
  expect(router.state.location.pathname).toBe("/parent");
  expect(container.textContent).not.toContain("System Administration");
  const button = [...container.querySelectorAll("button")].find(
    (item) => item.textContent === "Log out",
  )!;
  await act(async () => button.click());
  expect(post).toHaveBeenCalledWith("/auth/logout");
  expect(router.state.location.pathname).toBe("/login");
});

it("redirects after a session-expired event and denies a parent the child runtime", async () => {
  vi.mocked(apiClient.get).mockResolvedValue(ok(user()));
  const router = await renderAt("/parent");
  await act(async () => {
    await router.navigate("/child");
  });
  expect(container.textContent).toContain("requires an authorized launch");
  await act(async () => {
    await router.navigate("/parent");
  });
  await act(async () => sessionExpired.dispatchEvent(new Event("expired")));
  expect(router.state.location.pathname).toBe("/login");
});

it("explains boot network failures and retries without treating them as logout", async () => {
  vi.mocked(apiClient.get)
    .mockRejectedValueOnce({ isAxiosError: true })
    .mockResolvedValueOnce(ok(user()));
  const router = await renderAt("/parent");
  expect(router.state.location.pathname).toBe("/parent");
  expect(container.querySelector('[role="alert"]')?.textContent).toContain(
    "Check your connection",
  );
  await act(async () => container.querySelector("button")!.click());
  expect(container.textContent).toContain("Synthetic User");
  vi.spyOn(apiClient, "post").mockRejectedValue({ isAxiosError: true });
  await act(async () => container.querySelector("button")!.click());
  expect(router.state.location.pathname).toBe("/parent");
  expect(container.textContent).toContain("Synthetic User");
});

it("validates password confirmation and submits only public registration fields", async () => {
  const post = vi.spyOn(apiClient, "post").mockResolvedValue(ok(user()));
  const router = await renderAt("/register");
  field("displayName").value = "Synthetic User";
  field("email").value = "synthetic@mindora.invalid";
  field("password").value = "a synthetic passphrase";
  field("confirmation").value = "different passphrase";
  container.querySelector<HTMLInputElement>('[value="PARENT"]')!.checked = true;
  await submit();
  expect(container.querySelector('[role="alert"]')?.textContent).toMatch(
    /must match/,
  );
  expect(post).not.toHaveBeenCalled();
  field("confirmation").value = field("password").value;
  await submit();
  expect(post).toHaveBeenCalledWith("/auth/register", {
    displayName: "Synthetic User",
    email: "synthetic@mindora.invalid",
    password: "a synthetic passphrase",
    role: "PARENT",
  });
  expect(router.state.location.pathname).toBe("/login");
  expect(container.textContent).toContain("Account created");
});

it.each([
  "//outside.example",
  "https://outside.example",
  "/admin",
  "/parent?next=//outside.example",
])("does not redirect a parent to %s", (destination) =>
  expect(loginDestination("PARENT", destination)).toBe("/parent"),
);
