import { test } from "node:test";
import assert from "node:assert/strict";
import {
  instagramReport,
  reportFromCaption,
  isMediaHost,
} from "../lib/instagram.ts";
const env = {
  IG_ACCOUNT_ID: "123",
  IG_ACCESS_TOKEN: "test-only",
  META_GRAPH_VERSION: "v23.0",
};
test("Only explicit issue pins are associated with a tagged report", () => {
  assert.equal(reportFromCaption("@civicsafe problem in Andheri"), null);
  assert.equal(
    reportFromCaption("@anotheraccount garbage dumping pin: 19.1197,72.8464"),
    null,
  );
  assert.deepEqual(
    reportFromCaption(
      "Private caption @civicsafe Garbage dumping pin: 19.1197, 72.8464",
    ),
    { category: "Garbage dumping", latitude: "19.1197", longitude: "72.8464" },
  );
  assert.equal(
    isMediaHost(new URL("https://cdninstagram.com.example.org/photo")),
    false,
  );
});
test("Instagram adapter drops username, caption and unrelated media URLs", async () => {
  let calls = 0;
  const form = await instagramReport("987", env, async (url, opts) => {
    calls++;
    if (calls === 1) {
      assert.equal(url.hostname, "graph.facebook.com");
      assert.equal(opts.headers.Authorization, "Bearer test-only");
      return Response.json({
        mentioned_media: {
          media_type: "IMAGE",
          media_url: "https://scontent.cdninstagram.com/a",
          username: "private",
          caption: "private @civicsafe Overflowing bin pin: 19.1197, 72.8464",
        },
      });
    }
    assert.equal(opts.headers, undefined);
    assert.equal(opts.redirect, "error");
    return new Response(new Uint8Array([1, 2, 3]), {
      headers: { "content-type": "image/jpeg" },
    });
  });
  assert.equal(calls, 2);
  assert.equal(form.get("source"), "Instagram");
  assert.equal(form.get("postId"), "987");
  assert.equal(form.get("media").size, 3);
  assert.equal(form.has("username"), false);
  assert.ok(!form.get("description").includes("private"));
  assert.equal(
    await instagramReport("333", env, async () =>
      Response.json({
        mentioned_media: {
          media_type: "IMAGE",
          caption: "@civicsafe",
          media_url: "https://scontent.cdninstagram.com/a",
        },
      }),
    ),
    null,
  );
});
