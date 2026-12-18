"use client";
import { useState } from "react";
import { ChevronRight, Search } from "lucide-react";
import { Snippet } from "./snippet";

type Field = { name: string; description?: string; required?: boolean; schema?: { type?: string; enum?: string[] } };
export type Operation = {
  summary: string;
  security?: unknown[];
  parameters?: Field[];
  requestBody?: { content: { "application/json": { schema: {
    properties?: Record<string, { type?: string; description?: string; enum?: string[] }>;
    required?: string[];
  }; example?: unknown } } };
  responses: Record<string, { description?: string }>;
};

export function EndpointDirectory({ endpoints }: { endpoints: { method: string; path: string; op: Operation }[] }) {
  const [query, setQuery] = useState("");
  const filtered = endpoints.filter(({method, path, op}) =>
    [method, path, op.summary].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  return <div className="manual-directory">
    <label><Search size={17} /><input type="search" aria-label="Filter endpoints" placeholder="Filter by path, method or task" value={query} onChange={e => setQuery(e.target.value)} /><span>{filtered.length}</span></label>
    {filtered.map(({method, path, op}) => {
      const body = op.requestBody?.content["application/json"];
      const fields: Field[] = [...(op.parameters ?? []), ...Object.entries(body?.schema.properties ?? {}).map(([name, schema]) => ({
        name, schema, required: body?.schema.required?.includes(name), description: schema.description,
      }))];
      const success = Object.entries(op.responses).find(([code]) => code.startsWith("2"));
      return <details key={method + path}>
        <summary><b data-method={method}>{method}</b><code>{path}</code><ChevronRight size={16} /></summary>
        <div>
          <p>{op.summary}</p>
          <small>{op.security ? "Optional API key" : "API key required"}</small>
          {fields.length > 0 && <dl className="manual-terms">{fields.map(field => <div key={field.name}>
            <dt><code>{field.name}</code>{field.required && " *"}</dt>
            <dd>{field.description || field.schema?.type}{field.schema?.enum && <div>{field.schema.enum.join(", ")}</div>}</dd>
          </div>)}</dl>}
          {body?.example != null && <Snippet variants={[{ language: "json", label: "Request body", code: JSON.stringify(body.example, null, 2) }]} />}
          {success && <p><strong>HTTP {success[0]}</strong> · {success[1].description}</p>}
        </div>
      </details>;
    })}
    {!filtered.length && <p role="status">No matching endpoints. Try “prices” or “GET”.</p>}
  </div>;
}
