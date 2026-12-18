# Railor plugin for ChatGPT and Codex

The package OpenAI's plugin directory takes (one directory, shared by ChatGPT and Codex).
It points at the same MCP server Claude uses: `https://www.railor.xyz/api/mcp`.

- `.codex-plugin/plugin.json`: listing text, links, icon, review test cases, release notes.
- `.mcp.json` uses `none` for the entire server. The 12 public tools work anonymously.
  `get_price_history` requires a Business or Enterprise workspace connected via OAuth or API key.
  With this package's anonymous configuration, expect HTTP 401 and an OAuth challenge for history.
- `assets/icon.png`: copy of `apps/web/app/icon.png` (512×512).

## Build the ZIP

From the repo root:

```bash
python -c "import shutil; shutil.make_archive('railor-openai-plugin', 'zip', 'integrations/openai-plugin')"
```

The ZIP root must hold `.codex-plugin/`, `.mcp.json` and `assets/` directly (no wrapper folder).
Leave this README out or in; it is ignored.

## Submit (https://platform.openai.com/plugins)

1. Verify your identity first: organization settings → verification (individual = your name,
   business = "Railor"). The directory shows that verified name; an unverified name is rejected.
   Use a project with global data residency (EU-residency projects can't submit MCP plugins).
2. Plugins → Upload new or existing plugin → choose the developer identity → upload the ZIP.
3. Metadata & Skills: fix any findings (e.g. if "Finance" isn't an accepted category title,
   change `interface.category` and re-upload).
4. MCPs → railor → Connect. The portal shows a domain-verification token: Railor must serve it at
   `https://www.railor.xyz/.well-known/openai-apps-challenge` as plain text. Send the token to the
   developer; it is added as a route like `app/.well-known/mcp-registry-auth` and deployed.
   Then Connect, wait for the tool scan, and check all 13 tools show `readOnlyHint: true`.
5. Review details: the 5 positive and 3 negative cases import from the ZIP. Add a demo video URL
   (required): a screen recording of the five positive prompts in ChatGPT with Railor connected
   (Settings → Apps → Developer mode → create app with the MCP URL). Reviewer credentials: none;
   no account is needed.
6. Submit for review, then Publish once approved.

After publication OpenAI rescans the server daily. Tool changes go live after automated checks
without a new ZIP; listing text, icon or test-case changes need a new ZIP with a higher `version`.

## Codex without the directory

```bash
codex mcp add railor --url https://www.railor.xyz/api/mcp
```
