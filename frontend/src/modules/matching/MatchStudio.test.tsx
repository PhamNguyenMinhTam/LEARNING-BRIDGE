// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { matchingDemos } from "@mindora/shared";
import { AxiosError, type AxiosAdapter } from "axios";
import { apiClient } from "../../services/api-client";
import { MatchStudio } from "./MatchStudio";
import { assignedRun, previewRun } from "./matching-runtime";

let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function click(name: string) {
  const button = [...container.querySelectorAll("button")].find(
    (node) => node.textContent === name,
  );
  expect(button, name).toBeDefined();
  await act(async () => button?.click());
}
const options = () => [
  ...container.querySelectorAll<HTMLButtonElement>(".match-options button"),
];
async function choose(index: number) {
  const choice = options()[index]!;
  await act(async () => {
    choice.click();
    choice.click();
  });
}

it("runs a reusable preview with replay, hints, retry, pause, completion and restart without API calls", async () => {
  const config = matchingDemos()[1]!;
  const event = vi.fn();
  const network = vi.spyOn(apiClient, "post");
  const get = vi.spyOn(apiClient, "get");
  await act(async () =>
    root.render(
      <MatchStudio
        title={config.title}
        run={previewRun(config)}
        preview
        onEvent={event}
      />,
    ),
  );
  await click("Start activity");
  expect(container.querySelector("h2")?.textContent).toBe(
    "Find the matching shape.",
  );
  expect(
    container
      .querySelector(".match-sample [aria-label]")
      ?.getAttribute("aria-label"),
  ).toBe("circle");
  const play = vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
  await click("Replay instruction");
  expect(play).toHaveBeenCalledTimes(1);
  expect(
    event.mock.calls.filter(([name]) => name === "instruction-presented"),
  ).toHaveLength(2);
  await choose(1);
  expect(container.querySelector('[role="status"]')?.textContent).toContain(
    "We can try again.",
  );
  expect(
    event.mock.calls.filter(([name]) => name === "answer-evaluated"),
  ).toHaveLength(1);
  await click("Try again");
  await click("Show hint");
  expect(options()[0]?.textContent).toBe("Hint");
  await click("Pause");
  expect(options()).toHaveLength(0);
  await click("Resume");
  expect(options()[0]?.textContent).toBe("Hint");
  await choose(0);
  expect(container.querySelector('[role="status"]')?.textContent).toContain(
    "You found it!",
  );
  await click("Next trial");
  expect(container.querySelector(".match-progress")?.textContent).toBe(
    "Trial 2 of 3",
  );
  await choose(1);
  await click("Next trial");
  await choose(2);
  await click("Finish activity");
  expect(container.querySelector("h2")?.textContent).toBe("Activity completed");
  expect(options()).toHaveLength(0);
  await click("Restart preview");
  await click("End activity");
  expect(container.querySelector("h2")?.textContent).toBe("Activity ended");
  expect(network).not.toHaveBeenCalled();
  expect(get).not.toHaveBeenCalled();
});

it("keeps the presented trial on a network failure and retries the same API command", async () => {
  const config = matchingDemos()[2]!;
  const local = previewRun(config);
  const session = await local.start("1");
  const requests: unknown[] = [];
  const adapter: AxiosAdapter = async (req) => {
    let data: unknown;
    if (req.url === "/auth/csrf")
      data = { success: true, data: { csrfToken: "test" } };
    else if (req.url?.endsWith("/matching-assignments/2/sessions"))
      data = { data: session };
    else if (req.url?.endsWith("/matching-sessions/1/trials")) {
      const action = JSON.parse(req.data);
      requests.push(action);
      if (requests.length === 1)
        throw new AxiosError("Offline", "ERR_NETWORK", req);
      data = { data: await local.trial(session, action) };
    } else throw new Error("Unexpected request");
    return { data, status: 200, statusText: "OK", headers: {}, config: req };
  };
  const original = apiClient.defaults.adapter;
  apiClient.defaults.adapter = adapter;
  try {
    await act(async () =>
      root.render(
        <MatchStudio title={config.title} run={assignedRun("3", "2")} />,
      ),
    );
    await click("Start activity");
    await choose(0);
    expect(container.querySelector('[role="alert"]')?.textContent).toContain(
      "Could not reach",
    );
    expect(container.querySelector(".match-progress")?.textContent).toBe(
      "Trial 1 of 3",
    );
    expect(container.textContent).not.toContain("You found it!");
    expect(options()[0]?.getAttribute("aria-disabled")).toBe("true");
    await click("Retry last action");
    expect(requests).toHaveLength(2);
    expect(requests[0]).toEqual(requests[1]);
    expect(container.textContent).toContain("You found it!");
    await click("Next trial");
    expect(container.querySelector(".match-progress")?.textContent).toBe(
      "Trial 2 of 3",
    );
  } finally {
    apiClient.defaults.adapter = original;
  }
});
