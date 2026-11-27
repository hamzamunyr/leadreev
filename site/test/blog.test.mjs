import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { loadBlog } from "../blog.mjs";

const siteRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const indexContent = {
  meta: { title: "Blog", description: "Test blog", url: "https://example.test/blog" },
  tag: "Blog",
  title: "Test blog",
  subtitle: "Test posts",
  readMore: "Read post",
  author: "Test team",
  moreTitle: "More posts",
};

function withBlogFixture(posts, run) {
  const root = mkdtempSync(join(tmpdir(), "leadreev-blog-test-"));
  const postDirectory = join(root, "content/blog");
  mkdirSync(postDirectory, { recursive: true });
  writeFileSync(join(root, "content/blog.json"), JSON.stringify(indexContent));
  for (const { slug, ...post } of posts) {
    writeFileSync(join(postDirectory, `${slug}.json`), JSON.stringify(post));
  }
  try {
    return run(root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

test("loadBlog assigns file slugs and sorts posts newest first", () => {
  const { posts } = loadBlog(siteRoot);
  const files = readdirSync(join(siteRoot, "content/blog")).filter((file) => file.endsWith(".json"));

  assert.equal(posts.length, files.length);
  assert.equal(new Set(posts.map((post) => post.slug)).size, posts.length);
  assert.ok(posts.every((post) => files.includes(`${post.slug}.json`)));
  assert.ok(posts.every((post, index) => index === 0 || posts[index - 1].date >= post.date));
});

test("loadBlog orders same-date posts by slug", () => {
  withBlogFixture([
    { slug: "zulu", date: "2026-05-01" },
    { slug: "alpha", date: "2026-05-01" },
  ], (root) => {
    const { posts } = loadBlog(root);
    assert.deepEqual(posts.map((post) => post.slug), ["alpha", "zulu"]);
  });
});
