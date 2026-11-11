---

Connectivity probes must not force a historical DHCP source address. Inspect
the actual selected route and current interface address first; use the normal
route unless a verified interface-specific test is required.

**Why:** A Pi-to-Hub check failed when tied to an operator's older address,
while the current route-selected DHCP source reached the Hub successfully.

**How to apply:** Separate route diagnostics from campaign authority. A current
lease and successful health request do not prove enrolled Pi identity or
automatically update an active campaign's approved source scope.
name: DHCP management LAN boundary
description: Address-selection and static-link rules for Hub, Pi, and monitoring connectivity.
---

Ordinary Hub-to-Pi management traffic defaults to the IPv4 address on the
default-route interface assigned by DHCP. Multi-interface sites may explicitly
select an interface, subnet, advertised IP, or stable DNS/mDNS hostname.
Services bind independently from the address advertised to peers.

**Why:** Interface-name ordering and the first value returned by `hostname -I`
can select an unrelated adapter, while localhost links cannot be opened by
other nodes. A stable advertised hostname or DHCP reservation also survives
lease changes better than copying a transient address.

**How to apply:** Generate peer and monitoring URLs from the selected advertised
host, reject loopback/link-local and placeholder peer addresses, and propagate
Hub details through the generated connection file. Keep Ollama loopback-only.
Do not convert the separate MINT crossover/enclave point-to-point link to DHCP;
that security link intentionally remains static.

The confirmed demonstration fleet uses a dedicated static `10.0.0.0/24`
Ethernet segment: Hub `.1`, Edge `.2`, and Pis `.3+`, with gateway and DNS left
blank so Wi-Fi retains the internet default route.

**Why:** The user confirmed this layout is working and chose to retain it rather
than migrate the fleet to `10.10.10.0/24`.

**How to apply:** Preserve these addresses in fleet guidance and generated local
connection settings. Treat loss of reachability as an interface, route, link,
or firewall fault first; do not recommend renumbering unless an actual subnet
overlap is demonstrated.

The operator reported the Mac Hub's current DHCP address as `192.168.68.50`
on 2026-10-04. Earlier field documents identify the Hub as `192.168.68.54`;
that older lease must not override the latest operator report. Retained field
records identify Mac mini `.59`, Sovereign Pi 1 `.61`, and pentesting Pi 2 `.62`
on the same subnet; their current leases and reachability remain unverified.

**Why:** The operator corrected an unnecessary repeat request for addresses
already supplied. DHCP addresses change; the separately retained static
Ethernet layout is not a replacement for the Wi-Fi/management address.

**How to apply:** Consult retained topology before asking for URLs again. Use
the latest reported Hub address for bounded read-only connectivity checks.
Do not transfer an older exact-IP active-test authorization to a new lease,
probe observer-only nodes, or infer a host is down from a cloud-side timeout.