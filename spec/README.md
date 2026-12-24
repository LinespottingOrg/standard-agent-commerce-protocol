# SACP, draft 1.3.0

Specification text for the Agentic Trade Standard (SACP).

| Path | Contents |
|---|---|
| [docs/](docs/) | Human-readable profile, including the REST rules in [docs/api.md](docs/api.md) |
| [schemas/](schemas/) | JSON Schemas. Relative `$ref` values point at siblings in this directory. |
| [openapi/sacp-v1.yaml](openapi/sacp-v1.yaml) | OpenAPI 3.1 |
| [discovery/](discovery/) | Discovery examples |
| [examples/](examples/) | Message examples and RFC 9421 test vectors |
| [schemas/sacp-error-registry.json](schemas/sacp-error-registry.json) | Error registry |
| [CHANGELOG.md](CHANGELOG.md) | Version history |

## License and attribution

Specification text is © 2026 LineSpotting AB and licensed under [CC BY 4.0](../LICENSE-spec).

This text is adapted from the AgentHandel Standard draft at commit `fe1ad47` of `LinespottingOrg/AgentHandelStandard`. Earlier drafts used the expansion Swedish Agent Commerce Protocol. The public name is Agentic Trade Standard (SACP). The spelled-out expansion is Standard Agent Commerce Protocol.

Schema `$id` values and problem `type` URIs remain on `https://agenthandelstandard.se/` for this draft. The canonical site is the `site` field in [sacp.identity.json](../sacp.identity.json). `agenttradestandard.org` is a redirect alias of that site.

Reference plugin code is not part of the specification. It is Apache-2.0 and lives in [../plugins](../plugins).
