---
name: White-label route document isolation
 description: Why strict white-label routes need dedicated documents and branded auth, denial, and failure states.
---

A strict white-label public route inside a shared single-page app must own the initial HTML document, including title, description, social metadata, structured data, canonical handling, theme color, and favicon. Updating the head only after the route component mounts is not sufficient.

**Why:** The shared host document can expose the parent brand before JavaScript runs and to crawlers, social-preview fetchers, no-script clients, and browser tabs. A visually white-labeled React component can therefore still leak the parent identity.

**How to apply:** Give the route a dedicated multi-page HTML entry and make exact route requests resolve to it in development, preview, and production builds. Test the raw HTTP document without executing JavaScript and reject every prohibited brand marker.

A protected white-label route must also own every authentication state: sign-in, subscription denial, sign-out destination, offline/auth-provider failure, loading, and access-unavailable screens. Shared parent-product components must not render on those paths.

**Why:** A customer route can be visually isolated after access succeeds but still leak the parent brand during normal denied-subscription or auth-failure flows. A generic offline fallback can also accidentally fail open and render protected data.

**How to apply:** Choose branded auth and denial components from the normalized destination path, preserve a validated local post-auth destination, and fail closed to a customer-branded unavailable screen whenever the required auth provider cannot initialize.