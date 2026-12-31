# Outline connector

Search/read knowledge and create, update, or delete Markdown documents through
the BitSentry SDK in Desktop or Dashboard, or the standalone debug CLI.

## Build and SDK contract

Requires Node.js 22.12+ and pnpm 10.32.1. This repository owns its dependencies
and `pnpm-lock.yaml`, including when checked out under Desktop CE.

```sh
pnpm --ignore-workspace install --frozen-lockfile
pnpm --ignore-workspace run format
pnpm --ignore-workspace run typecheck
pnpm --ignore-workspace run lint
pnpm --ignore-workspace run knip
pnpm --ignore-workspace test
pnpm --ignore-workspace run build
```

The build validates the connector against the published SDK schema, checks unique
action/field IDs, CRUD coverage, write labels, and matching versions. It produces
`build/outline.connector.js`, `build/index.yaml`, `build/descriptor.json`, and
`build/checksums.sha256`. CI uploads that directory as the `connector` artifact.

The SDK contract is `actions[]` with declared fields, `riskLevel`, and `execute`.
Connectors use `create_*`, `get_*`, `update_*`, and `delete_*` action IDs for CRUD,
plus list/search and provider-specific actions. The SDK does not require every
connector to expose CRUD methods. Host results use `connectorId`, `actionId`,
`ok`, `status`, `summary`, and optional `data`. Provider payloads stay inside
`data`. This connector targets `@bitsentry/connector-sdk` `0.4.0` (contract version 2)
for native persistence, operation cancellation/deadlines, HTTP safety, and
parsing helpers.

## Install in BitSentry

In BitSentry Desktop, open **Installed connectors** in the settings and press
**Install connector**, or run:

```sh
bitsentry connector install outline
```

Both download `outline.connector.js` from the
[releases of this repository](https://github.com/bitsentry-ai/bitsentry-connector-outline/releases)
and check it against the checksum in the BitSentry connector index.

To try a local build instead, point the command at its index:

```sh
bitsentry connector install outline --index-url /absolute/path/to/this-repository/build/index.yaml
bitsentry connector info outline --json
```

Desktop CE's build orchestrates an isolated frozen install/build for this
submodule; it does not add these dependencies to CE's lockfile. The combined
Desktop artifact index remains at `apps/desktop-ce/build/connectors/index.yaml`.
Dashboard does not install connectors while it runs: this one is built into the
worker image. If you set `BITSENTRY_CLOUD_CONNECTOR_ALLOWLIST`, include `outline`.
Desktop and Dashboard resolve their own credentials. No Prisma migration is
needed to install or execute this connector. Dashboard webhook receivers are a
separate backend feature. Building does not update the public connector catalog.

## Debug without the Desktop app

After building, list action IDs, fields, and defaults without connecting:

```sh
pnpm --ignore-workspace run debug
```

Create a credentials file named `auth.local.json`, restrict its permissions, and
set `BITSENTRY_CONNECTOR_AUTH_FILE` to its absolute path. `*.local.json` and `.env*`
are ignored by Git. Never commit real credentials. The debug command reads auth
from the file; it does not put credentials in command-line arguments.

Auth file shape:

```json
{ "apiBase": "https://outline.example.com/api", "accessToken": "YOUR_API_KEY" }
```

`apiBase` defaults to `https://app.getoutline.com/api`. For self-hosting, set
`OUTLINE_ALLOWED_BASE_URLS` (or backwards-compatible `OUTLINE_ALLOWED_API_BASES`)
on the invoking host to the exact HTTPS API URL, including `/api`
(comma-separated for multiple instances). Redirects are rejected.

```sh
export OUTLINE_ALLOWED_BASE_URLS=https://outline.example.com/api
export BITSENTRY_CONNECTOR_AUTH_FILE=/absolute/path/to/auth.local.json
pnpm --ignore-workspace run debug --action list_collections --show-data
pnpm --ignore-workspace run debug --action search_documents --input search.local.json --show-data
```

Example `search.local.json`: `{"query":"database restart","limit":10}`.
Use `--show-data` to include provider results; otherwise output contains only the
SDK summary/status. Results may contain internal document content. Writes require
`--confirm-write` in this debug CLI, in addition to action-specific confirmations.

## Actions

| Action             | Main inputs                                                                           | Risk  |
| ------------------ | ------------------------------------------------------------------------------------- | ----- |
| `list_collections` | optional `limit`, `offset`                                                            | read  |
| `list_documents`   | optional `collectionId`, `limit`, `offset`                                            | read  |
| `search_documents` | `query`, optional `collectionId`, `limit`, `offset`                                   | read  |
| `get_document`     | `id`                                                                                  | read  |
| `create_document`  | `collectionId`, `title`, `text`, optional `parentDocumentId`, `publish`               | write |
| `update_document`  | `id`, at least one of `title`, `text`, `publish`; optional `editMode`, `lastRevision` | write |
| `delete_document`  | `id`, `confirmDelete: true`                                                           | write |

Creation uses Markdown and defaults to an unpublished draft. Example:
`{"collectionId":"YOUR_COLLECTION_UUID","title":"Incident review","text":"# Summary\n\nFindings and resolution.","publish":false}`.
Use collection listing to find the destination. Updates preserve omitted fields;
empty `text` clears content. `editMode` supports replace/append/prepend.
`lastRevision` provides optimistic concurrency on supporting Outline versions.
Deletion moves a document to trash; permanent deletion is not exposed.

Pagination defaults to 25 results at offset 0, with a maximum page size of 100.
Search queries are capped at 500 characters and HTTP response bodies are capped
at 4 MiB. Provider results contain `data` and `pagination`. Requests honor
cancellation and deadlines, with a maximum 30-second timeout. Read actions
automatically back off and retry transient 429/5xx responses (honoring
`Retry-After`), while write actions are never automatically retried. HTTP and
API errors return `ok: false` with redacted allowlisted error codes/messages
(and `retryAfter` on 429). If a 2xx write response omits `data` or `success`,
the connector reports it as completed with a warning so callers reconcile before
retrying. A timeout may follow a successful remote creation; reconcile before
retrying.

Check the key's endpoint scopes, collection access, destination allowlist, and
HTTP status when debugging. No credentials or document bodies are logged by the
connector. Comments, attachments, OAuth acquisition, and webhook subscriptions are
outside this document connector's scope.

See the [official Outline API](https://www.getoutline.com/developers) and
[OpenAPI specification](https://github.com/outline/openapi).
Build validation confirms the SDK contract, not connectivity or permissions on a
particular Outline installation.
