const origin = "https://wefio.github.io";
const query = `query Blog($account: String!, $start: Date!, $end: Date!) {
  viewer { accounts(filter: {accountTag: $account}) {
    total: rumPageloadEventsAdaptiveGroups(limit: 1, filter: {
      requestHost: "wefio.github.io", date_geq: $start, date_leq: $end
    }) { count sum { visits } }
    pages: rumPageloadEventsAdaptiveGroups(limit: 1000, orderBy: [count_DESC], filter: {
      requestHost: "wefio.github.io", date_geq: $start, date_leq: $end
    }) { count dimensions { requestPath } }
  } }
}`;

const day = (ms) => new Date(ms).toISOString().slice(0, 10);
const clean = (path) =>
  decodeURI(path)
    .replace(/\/index\.html$/, "/")
    .replace(/\/?$/, "/");
export function aggregate(account, posts) {
  const total = account.total[0] ?? { count: 0, sum: { visits: 0 } };
  const pages = {};
  const allowed = new Set(posts.map(({ permalink }) => clean(permalink)));
  // A truncated list does not prove that unlisted posts had zero views.
  if (account.pages.length < 1000) for (const key of allowed) pages[key] = 0;
  for (const row of account.pages) {
    let key;
    try {
      key = clean(row.dimensions.requestPath);
    } catch {
      continue;
    }
    if (allowed.has(key)) pages[key] = (pages[key] ?? 0) + row.count;
  }
  return { views: total.count, visits: total.sum.visits, pages };
}

async function collect(env) {
  const now = Date.now();
  const variables = {
    account: env.ACCOUNT_ID,
    start: day(now - 6 * 86400000),
    end: day(now),
  };
  const [analytics, index] = await Promise.all([
    fetch("https://api.cloudflare.com/client/v4/graphql", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + env.ANALYTICS_TOKEN,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ query, variables }),
    }),
    fetch(origin + "/index.json"),
  ]);
  if (!analytics.ok || !index.ok) throw Error("Upstream unavailable");
  const { data, errors } = await analytics.json();
  if (errors?.length) throw Error(errors[0].message);
  return {
    start: variables.start,
    end: variables.end,
    ...aggregate(data.viewer.accounts[0], await index.json()),
  };
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (request.method !== "GET" || url.pathname !== "/stats" || url.search)
      return new Response(null, { status: 404 });
    const cache = caches.default;
    const key = new Request(url.origin + "/stats");
    const hit = await cache.match(key);
    if (hit) return hit;
    const headers = { "Access-Control-Allow-Origin": origin };
    try {
      const result = Response.json(await collect(env), {
        headers: { ...headers, "Cache-Control": "public, max-age=300" },
      });
      ctx.waitUntil(cache.put(key, result.clone()));
      return result;
    } catch (e) {
      console.error(e.message);
      return new Response(null, { status: 503, headers });
    }
  },
};
