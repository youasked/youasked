// Screenshots for coding agents. People send phone screenshots of half a megabyte or more, and assistants limit how much
// a tool can answer with: the Claude app stops at about 150,000 characters, which is roughly 110 KB of picture. So agents
// get a smaller copy that is still easy to read. The original stays what the dashboard and the app show.
import type { Env } from "./types";

/** Longest side and quality, best first. Text in a phone screenshot is still readable at the last one. */
const STEPS = [
  { side: 1568, quality: 75 },
  { side: 1280, quality: 65 },
  { side: 1000, quality: 55 },
] as const;
export const AGENT_PICTURE_BYTES = 100 * 1024;

export type AgentPicture = { bytes: ArrayBuffer; type: string };

/** The picture at no more than `max` bytes, or null when it's gone or can't be made small enough. */
export async function pictureForAgent(env: Env, id: string, max = AGENT_PICTURE_BYTES): Promise<AgentPicture | null> {
  if (!/^upl_[a-z0-9]{24}$/.test(id)) return null;
  const file = await env.UPLOADS.get(id);
  const type = file?.httpMetadata?.contentType ?? "";
  if (!file || !/^image\/(png|jpeg|webp)$/.test(type)) return null;
  const original = await file.arrayBuffer();
  if (original.byteLength <= max) return { bytes: original, type };
  if (!env.IMAGES) return null; // self-hosted without the Images binding: the agent gets a link instead
  for (const { side, quality } of STEPS) {
    try {
      const out = await env.IMAGES.input(new Blob([original]).stream()).transform({ width: side, height: side, fit: "scale-down" }).output({ format: "image/webp", quality });
      const bytes = await out.response().arrayBuffer();
      if (bytes.byteLength <= max) return { bytes, type: "image/webp" };
    } catch (err) {
      console.error("picture resize failed", err instanceof Error ? err.message : err);
      return null;
    }
  }
  return null;
}
