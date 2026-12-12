import { renderToStaticMarkup } from "react-dom/server";
import { createMemoryRouter, RouterProvider } from "react-router";
import { expect, it } from "vitest";
import { routes } from "./router";

it.each([
  ["/", "MINDORA learning platform"],
  ["/login", "Public Workspace · Log in"],
  ["/register", "Public Workspace · Register"],
  ["/specialist", "Specialist Workspace"],
  ["/parent", "Parent Workspace"],
  ["/child", "Child Learning Space"],
  ["/admin", "System Administration"],
  ["/missing", "Page not found"],
])("renders the requested page for %s", (path, heading) => {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const markup = renderToStaticMarkup(<RouterProvider router={router} />);
  expect(markup).toContain(`<h1>${heading}</h1>`);
  if (path === "/child") expect(markup).not.toContain("<nav");
});
