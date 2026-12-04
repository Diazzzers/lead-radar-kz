# Lead Radar KZ

A local lead discovery and scoring prototype using search results from public sources. Includes a browser dashboard, configurable scanning intervals and optional Gmail/Telegram notifications. Search results depend on indexing; real-time completeness is not guaranteed.

## Setup

1. Install Node.js 18+.
2. Run `npm install`.
3. Copy `.env.example` to `.env` and set your own credentials. Do not commit this file.
4. Run `npm start` and open `http://localhost:3100`.

Use only authorized APIs and public data; comply with service terms and privacy requirements. Keep locally stored leads and notification identifiers out of Git. Do not expose this prototype publicly without an authentication and security review.

## Status

Recovered v1.4 prototype. Personal bot references removed; credentials and runtime state are excluded. External integrations have not been live-tested.
