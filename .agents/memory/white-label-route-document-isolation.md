---
name: White-label route document isolation
description: Why strict white-label routes inside a shared SPA require a dedicated initial HTML document.
---

A strict white-label public route inside a shared single-page app must own the initial HTML document, including title, description, social metadata, structured data, canonical handling, theme color, and favicon. Updating the head only after the route component mounts is not sufficient.

**Why:** The shared host document can expose the parent brand before JavaScript runs and to crawlers, social-preview fetchers, no-script clients, and browser tabs. A visually white-labeled React component can therefore still leak the parent identity.

**How to apply:** Give the route a dedicated multi-page HTML entry and make exact route requests resolve to it in development, preview, and production builds. Test the raw HTTP document without executing JavaScript and reject every prohibited brand marker.