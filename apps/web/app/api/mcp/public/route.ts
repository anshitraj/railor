import { mcpGet, mcpPost, mcpDelete } from "../server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

export function POST(request: Request) { return mcpPost(request, "public"); }
export function GET(request: Request) { return mcpGet(request, "public"); }
export const DELETE = mcpDelete;
