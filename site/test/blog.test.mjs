import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { loadBlog } from "../blog.mjs";

const siteRoot = join(dirname(fileURLToPath(import.meta.url)), "..");

test("loadBlog assigns file slugs and sorts posts newest first", () => {
  const { posts } = loadBlog(siteRoot);
  const files = readdirSync(join(siteRoot, "content/blog")).filter((file) => file.endsWith(".json"));

  assert.equal(posts.length, files.length);
  assert.equal(new Set(posts.map((post) => post.slug)).size, posts.length);
  assert.ok(posts.every((post) => files.includes(`${post.slug}.json`)));
  assert.ok(posts.every((post, index) => index === 0 || posts[index - 1].date >= post.date));
});
