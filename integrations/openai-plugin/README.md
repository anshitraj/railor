# Railor plugin for ChatGPT and Codex

This package connects ChatGPT and Codex to `https://www.railor.xyz/api/mcp/public`.

- `.codex-plugin/plugin.json`: listing text, links, icon, review test cases, release notes.
- `.mcp.json` uses `none` for all 13 tools. This endpoint ignores credentials and excludes
  workspace history and connected prices. The standard `/api/mcp` endpoint remains separate.
- `assets/icon.png`: copy of `apps/web/app/icon.png` (512×512).

The three starter questions cover a personal bank transfer, a currency conversion and a client invoice. Clients that support MCP prompts can open ten examples via `prompts/list` and `prompts/get`. Opening a question does not request a price.

Before uploading, confirm the public server lists `convert_currency` and 13 tools. Review the local validation and public source checks in [quote coverage](../../docs/quote-coverage.md).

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
3. Resolve any metadata findings in the portal.
4. Under MCPs, connect Railor. Verify that `https://www.railor.xyz/.well-known/openai-apps-challenge`
   serves the exact token shown in the portal. Check the tool scan shows 13 tools with
   `readOnlyHint: true` and no `get_price_history` entry. For an existing listing, stage the
   URL change as an [MCP update](https://developers.openai.com/plugins/deploy/submission).
5. Check the five positive and three negative cases imported from the ZIP. Add the required
   walkthrough URL showing the cases in ChatGPT with the public server connected.
   No reviewer credentials are needed.
6. Submit for review, then Publish once approved.

After publication OpenAI rescans the server daily. Tool changes go live after automated checks
without a new ZIP; listing text, icon or test-case changes need a new ZIP with a higher `version`.

## Codex without the directory

```bash
codex mcp add railor --url https://www.railor.xyz/api/mcp/public
```
