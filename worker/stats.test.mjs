import { test } from "node:test";
import assert from "node:assert/strict";
import worker, { aggregate } from "./stats.mjs";

test("only publish counts for public posts, combining URL variants", () => {
  const posts = [
    { permalink: "/posts/文章/" },
    { permalink: "/posts/unread/" },
  ];
  const pages = [
    "/posts/文章",
    "/posts/文章/index.html",
    "/posts/%E6%96%87%E7%AB%A0/",
    "/private/",
    "/bad%",
  ].map((requestPath) => ({ count: 2, dimensions: { requestPath } }));
  assert.deepEqual(
    aggregate({ total: [{ count: 10, sum: { visits: 4 } }], pages }, posts),
    {
      views: 10,
      visits: 4,
      pages: { "/posts/文章/": 6, "/posts/unread/": 0 },
    },
  );
});
test("public handler accepts no caller-defined queries", async () => {
  for (const path of ["/", "/stats?requestHost=another.site"]) {
    assert.equal(
      (await worker.fetch(new Request("https://example.org" + path))).status,
      404,
    );
  }
});
