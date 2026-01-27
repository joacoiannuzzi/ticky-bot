/**
 * Zod schemas for GitHub API responses
 * Used for runtime validation instead of type casting
 */

import { z } from "zod";

/**
 * Schema for GitHub tree item
 */
const githubTreeItemSchema = z.object({
  path: z.string().optional(),
  mode: z.string().optional(),
  type: z.string().optional(),
  sha: z.string().optional(),
  size: z.number().optional(),
  url: z.string().optional(),
});

/**
 * Schema for GitHub tree response
 */
export const githubTreeResponseSchema = z.object({
  sha: z.string(),
  url: z.string(),
  tree: z.array(githubTreeItemSchema),
  truncated: z.boolean().optional(),
});
