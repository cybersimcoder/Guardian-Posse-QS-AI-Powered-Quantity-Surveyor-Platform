---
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