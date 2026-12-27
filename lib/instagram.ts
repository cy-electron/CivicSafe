// Only a caption that explicitly identifies CivicSafe, the issue and its pin
// can be converted to a report. Ignore author and other caption text.
export function reportFromCaption(caption: string) {
  const match = caption.match(
    /(?:^|\s)@civicsafe\s+(garbage dumping|overflowing bin|construction debris|plastic waste)\s+pin:\s*(\d{1,2}\.\d{4,8})\s*,\s*(\d{1,3}\.\d{4,8})(?=\s|$)/i,
  );
  if (!match) return null;
  const [, category, latitude, longitude] = match;
  return {
    category: category[0].toUpperCase() + category.slice(1).toLowerCase(),
    latitude,
    longitude,
  };
}
export function isMediaHost(url: URL) {
  return (
    url.protocol === "https:" &&
    !url.port &&
    !url.username &&
    !url.password &&
    (url.hostname.endsWith(".cdninstagram.com") ||
      url.hostname.endsWith(".fbcdn.net"))
  );
}
export async function instagramReport(
  id: string,
  env: Record<string, string | undefined>,
  request: typeof fetch = fetch,
) {
  const {
    IG_ACCOUNT_ID: account,
    IG_ACCESS_TOKEN: token,
    META_GRAPH_VERSION: version,
  } = env;
  if (
    !token ||
    !account ||
    !version ||
    !/^v\d+\.\d+$/.test(version) ||
    !/^\d+$/.test(account) ||
    !/^\d+$/.test(id)
  )
    return null;
  const endpoint = new URL(
    "https://graph.facebook.com/" + version + "/" + account,
  );
  endpoint.searchParams.set(
    "fields",
    "mentioned_media.media_id(" + id + "){caption,media_type,media_url}",
  );
  const options = {
    signal: AbortSignal.timeout(8000),
    cache: "no-store" as const,
    redirect: "error" as const,
  };
  const response = await request(endpoint, {
    ...options,
    headers: { Authorization: "Bearer " + token },
  });
  if (!response.ok) return null;
  const media = (await response.json()).mentioned_media;
  if (
    !media ||
    !["IMAGE", "VIDEO"].includes(media.media_type) ||
    !media.media_url
  )
    return null;
  const pin = reportFromCaption(media.caption ?? "");
  if (!pin) return null;
  const url = new URL(media.media_url);
  if (!isMediaHost(url)) return null;
  const file = await request(url, options);
  const type = file.headers.get("content-type")?.split(";")[0];
  const limit = 20 * 1024 * 1024;
  if (
    !file.ok ||
    !file.body ||
    !type ||
    !["image/jpeg", "image/png", "image/webp", "video/mp4"].includes(type) ||
    Number(file.headers.get("content-length")) > limit
  )
    return null;
  const reader = file.body.getReader(),
    chunks: ArrayBuffer[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      return null;
    }
    chunks.push(new Uint8Array(value).buffer);
  }
  if (!size) return null;
  const form = new FormData();
  for (const [name, value] of Object.entries({
    ...pin,
    receipt: crypto.randomUUID(),
    source: "Instagram",
    postId: id,
    description: "Instagram mention · " + pin.category,
  }))
    form.set(name, value);
  form.set("media", new File(chunks, "evidence", { type }));
  return form;
}
