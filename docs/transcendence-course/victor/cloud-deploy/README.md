# Cloud deployment, DNS and HTTPS

> Defence row 17, Cloud deployment with DNS and Let's Encrypt (custom Minor, 1 point): the server
> stack, the DNS record, the Let's Encrypt certificate through Caddy, HSTS, and the overlay for a
> host that already has a reverse proxy in front.

## In one minute

- **Two public hosts, the same files.** The primary, <https://trans.vyantares.ch>: a shared
  Infomaniak VPS, behind that host's front proxy, with monitoring. The copy,
  <https://transcendence.dpdns.org>: an Oracle Cloud instance where our own Caddy gets the
  certificate. That copy is the module's proof.
- **Three files on a server, no checkout:** `compose.deploy.yml`, `Caddyfile` (a copy of
  `infra/caddy/Caddyfile.prod`) and `.env`. No build: every image is pulled, ours from `ghcr.io`.
- **Only Caddy publishes ports:** 80, 443 and 443/udp. DNS is one `A` record,
  `transcendence.dpdns.org` to `140.238.209.2`, TTL 300.
- **HTTPS with no script of ours.** The site address is a real name, so Caddy gets a Let's Encrypt
  certificate over ACME, keeps it in the `caddy-data` volume and renews it itself. Plain HTTP
  answers `308` to `https://`, and every HTTPS answer carries HSTS and security headers.
- **Behind another proxy, one overlay file:** our Caddy publishes nothing, serves plain HTTP to the
  front proxy, and trusts its `X-Forwarded-For`, so the API still sees each visitor's address.
- **Secrets have no default.** Compose refuses to start without them, and `deploy.sh` refuses the
  dev and CI values the repo publishes.

## Words to know

| Word | Simple meaning |
| --- | --- |
| A record | A DNS entry: "this name is at this IPv4 address". |
| TTL | How many seconds resolvers keep a DNS answer before they ask again. |
| Certificate | A file signed by an authority the browser trusts. It proves "this server really is this name". |
| Let's Encrypt, ACME | A free certificate authority that every browser trusts, and the protocol it speaks. |
| Reverse proxy | A server in front of other servers. It takes every request and forwards it to the right one. |
| TLS termination | The point where HTTPS is decrypted. After it, traffic is plain HTTP on the private network. |
| HSTS | A response header: "for this name, use only HTTPS for the next N seconds". |
| Overlay | A second compose file added with another `-f`. It changes or adds services. |

## How it works

### 1. The server stack: what runs, what is open

[compose.deploy.yml](../../../../compose.deploy.yml) pulls released images and never builds. All
services share one bridge network, `ft`, and find each other by service name.

| Service | Image | Port inside | Reached by |
| --- | --- | --- | --- |
| `caddy` | `caddy:2.11.9-alpine` | 80, 443, 443/udp, **published** | the internet |
| `web` | `ghcr.io/victorbro/ft_transcendence/web` | 3000 | caddy |
| `api` | `ghcr.io/victorbro/ft_transcendence/api` | 3001 | caddy, web |
| `db` | `pgvector/pgvector:0.8.7-pg18-trixie` | 5432 | api, migrate |
| `redis` | `redis:8.10.3-alpine` | 6379 | api |
| `migrate` | `ghcr.io/victorbro/ft_transcendence/tooling` | none, one-shot | `--profile migrate` only |

[compose.deploy.yml](../../../../compose.deploy.yml#L52-L60)

```yaml
    ports:
      - "80:80"
      - "443:443"
      - "443:443/udp"
    volumes:
      - ./Caddyfile:/etc/caddy/Caddyfile:ro
      # The issued certificates live here. Lose it and every restart asks the
      # CA again, which is rate limited to a handful per domain per week.
      - caddy-data:/data
```

Caddy's ports `2019` (admin API, loopback only) and `2020` (metrics) are not published. **Oracle's
cloud firewall** (its security list) opens 22/tcp (SSH), 80/tcp, 443/tcp and 443/udp, nothing else.
**Monitoring** is the overlay [compose.deploy.monitoring.yml](../../../../compose.deploy.monitoring.yml):
seven services, no published port, a hard `mem_limit` each (800 MB together). The primary loads it;
the Oracle copy, a 1 GB free-tier VM, runs the app alone (its `/grafana` answers 503).

### 2. DNS

One record: type `A`, name `@`, value the public IP, TTL `300`, so a new address reaches everyone
within 5 minutes ([deployment.md §4](../../../operations/deployment.md#4-dns)). It must resolve
**before** the first start: Caddy asks for the certificate as soon as it starts.

### 3. The certificate: Let's Encrypt through Caddy

[Caddyfile.prod](../../../../infra/caddy/Caddyfile.prod#L9-L33)

```caddyfile
{
	email {$ACME_EMAIL}
	# ...
}
# ...
{$SITE_DOMAIN} {
```

1. The site address `{$SITE_DOMAIN}` is a real public name, so Caddy's **automatic HTTPS** turns on.
   Caddy talks ACME with Let's Encrypt, with `ACME_EMAIL` as the contact address.
2. Let's Encrypt sends a challenge, and Caddy answers it on port 80 or 443. Only the server the `A`
   record points to can answer, so this proves we control the name.
3. Caddy stores the certificate and the ACME account in `caddy-data`, mounted at `/data` (files
   under `/data/caddy/certificates`). It lasts 90 days, and Caddy renews it on its own: no
   `certbot`, no cron job. On the primary, the front proxy does this for `trans.vyantares.ch`.

### 4. HTTPS only: the redirect, HSTS and the headers

There is no redirect line in `Caddyfile.prod`. Automatic HTTPS also listens on port 80 and answers
every plain HTTP request with `308 Permanent Redirect` to the same URL on `https://`.

[infra/caddy/Caddyfile.prod](../../../../infra/caddy/Caddyfile.prod#L38-L48)

```caddyfile
	header {
		-Server
		X-Content-Type-Options nosniff
		X-Frame-Options DENY
		Referrer-Policy strict-origin-when-cross-origin
		Permissions-Policy "camera=(), microphone=(), geolocation=()"
		# ...
		Strict-Transport-Security "max-age=31536000; includeSubDomains"
	}
```

`-Server` hides the software name. `nosniff`: the browser never guesses a content type. `DENY`: no
site can frame our pages (no clickjacking). `Referrer-Policy`: other sites see only our origin.
`Permissions-Policy`: camera, microphone and geolocation are off.

**HSTS** (HTTP Strict Transport Security): the redirect still lets one plain HTTP request out.
HSTS removes it. After one HTTPS visit, for `31536000` seconds (365 days), the browser turns every
`http://` URL for this name into `https://` itself. `includeSubDomains` covers subdomains too.

### 5. Caddy ends TLS and routes

Caddy is more than a TLS terminator. It is the reverse proxy of the whole app: it picks the service
by path, adds the headers, compresses (`encode zstd gzip`) and logs (`log`). `/api` and `/ws` keep
their prefix, the WebSocket upgrade passes through `reverse_proxy`, `/grafana/metrics` gets `404`.

```mermaid
%%{init: {"flowchart": {"wrappingWidth": 400}}}%%
flowchart LR
    B["Browser"] -- "HTTPS 443, TCP<br/>or HTTP/3 on UDP" --> C["caddy<br/>TLS, headers, routing"]
    B -. "HTTP 80" .-> C
    C -. "308 to https://" .-> B
    C -- "/api, /ws" --> A["api :3001"]
    C -- "/grafana<br/>(503 without monitoring)" --> G["grafana :3000"]
    C -- "everything else" --> W["web :3000"]
```

### 6. The primary: behind another reverse proxy

On the shared VPS, `caddy-docker-proxy` already owns 80 and 443 for several projects. It routes by
Docker labels on containers that join its network. The overlay
[compose.deploy.proxy.yml](../../../../compose.deploy.proxy.yml#L10-L28) adapts our stack:

```yaml
  caddy:
    # The front proxy owns them.
    ports: !reset []
    environment:
      # ...
      SITE_DOMAIN: http://${SITE_DOMAIN:?set the public hostname, e.g. ft.example.com}
      # ...
      CADDY_TRUSTED_PROXIES: private_ranges
    labels:
      caddy: ${SITE_DOMAIN:?set the public hostname, e.g. ft.example.com}
      caddy.reverse_proxy: "{{upstreams 80}}"
```

No published port. Plain `http://` on the hop from the front proxy (an `https` site would redirect
that hop and loop). The labels route the name to our Caddy, port 80, on the front proxy's network
(`PROXY_NETWORK`, default `web`), and the front proxy holds the certificate. Our Caddy keeps all
its routing, so two Caddies proxy each request and answers carry `via: 1.1 Caddy` twice.
[deploy.sh](../../../../infra/deploy/deploy.sh#L25-L27) adds each overlay it finds on the host.

**Why trusted proxies matter.** The API's rate limits and Grafana's login lockout count per
visitor address:

[infra/caddy/Caddyfile.prod](../../../../infra/caddy/Caddyfile.prod#L21-L31)

```caddyfile
	servers {
		trusted_proxies static {$CADDY_TRUSTED_PROXIES:127.0.0.1/32}
	}
}

# ...
(visitor) {
	header_up X-Forwarded-For {client_ip}
}
```

- Caddy sends `X-Forwarded-For: {client_ip}` to the API and web (`X-Real-IP` to Grafana), and the
  API, which trusts one proxy hop ([app.setup.ts](../../../../apps/api/src/app.setup.ts#L62-L65)),
  takes it as the visitor. `{client_ip}` is the address that connected to Caddy; when that is a
  trusted proxy, Caddy takes the visitor from the proxy's own `X-Forwarded-For` instead.
- **Default `127.0.0.1/32`:** on the Oracle copy Caddy is the edge. A header the client sends must
  not choose the address the limits key on, so Caddy trusts nobody outside its container.
- **Behind the front proxy, `private_ranges`:** every request comes from the front proxy's private
  address. Without trust, all visitors would share one rate limit (20 login tries a minute, for
  everyone together) and one Grafana lockout. It is safe because this Caddy publishes no port:
  everything it receives came through the front proxy or from inside the stack.

### 7. Secrets on the server

The server's `.env` is a copy of [.env.example](../../../../.env.example), filled in on the server,
and git-ignored. Required keys:

| Key | Value |
| --- | --- |
| `SITE_DOMAIN`, `ACME_EMAIL` | the public name; a real address (still required behind a front proxy) |
| `SESSION_SECRET` | `openssl rand -hex 32`, at least 32 characters. It signs the session cookie |
| `POSTGRES_PASSWORD` | `openssl rand -hex 32`. Hex, because a `/` from base64 breaks `DATABASE_URL` |
| `LLM_PROVIDER` | `fixture`, `gemini` or `disabled` |
| `GRAFANA_ADMIN_PASSWORD`, `GRAFANA_SECRET_KEY` | with monitoring only: `openssl rand -hex 24`, `-hex 32` |

Every server also uncomments `COMPOSE_PROJECT_NAME=ft_transcendence_prod`: compose prefixes each
volume with it, so a checkout on the same host never shares the server's database. Three guards
keep a public value out of production:

1. **`:?` in compose:** an empty key stops compose with its message, e.g.
   `${SESSION_SECRET:?set an explicit SESSION_SECRET, at least 32 characters}`
   ([compose.deploy.yml](../../../../compose.deploy.yml#L101-L103)).
2. **The template stays empty:** check 5 of `scripts/check-env-example.sh` fails if a required key
   gets a value in `.env.example`. A copied template cannot start.
3. **`deploy.sh` refuses published values:** a `SESSION_SECRET`, `POSTGRES_PASSWORD` or Grafana key
   holding a dev or CI value (`ft_local_dev`, `dev-only-…`, `ci-only-…`) stops it. It names the key,
   never the value.

### 8. First-time setup, in short

The Oracle copy, from [deployment.md](../../../operations/deployment.md) sections 2 to 5:

1. **Instance:** `VM.Standard.E2.1.Micro`, Ubuntu 24.04, a public IPv4; cloud-init installs Docker.
2. **DNS:** the `A` record. Wait until `dig +short A transcendence.dpdns.org` answers.
3. **Files:** `scp` `compose.deploy.yml`, `infra/caddy/Caddyfile.prod` as `~/Caddyfile`, and
   `.env.example` as `~/.env`. Fill `.env` (section 7). On a 1 GB shape, add a 2 GB swapfile.
4. **Start:** pull, migrate and seed, start. Caddy gets the certificate at this first start.

   ```bash
   docker compose -f compose.deploy.yml --profile migrate pull
   docker compose -f compose.deploy.yml --profile migrate run --rm migrate
   docker compose -f compose.deploy.yml up -d
   ```

Then `ft-deploy.timer` runs `deploy.sh` every 5 minutes; it redeploys only when an image moved.

## Why we built it this way

**Why one Caddy in front of everything and not a public port per service?** One entry point holds
TLS, the headers and the routing. It also puts `/` and `/api` on one origin: no CORS, and the
session cookie stays first-party and `httpOnly`. See
[Why one origin matters](../../../architecture/overview.md#why-one-origin-matters).

**Why Caddy's automatic HTTPS and not certbot with a cron job?** Two lines get a certificate: a real
site address and `email`. Caddy requests, stores and renews it itself, so there is no script of
ours to maintain. HTTP/3 comes with it once 443/udp is published. See
[the certificate](../../../modules/custom-cloud-deploy.md#the-certificate).

**Why two Caddyfiles and not one?** The routing is the same. The header of `Caddyfile.prod` lists
four differences: a real domain, a Let's Encrypt certificate, HSTS, and the visitor's address
through a front proxy. A laptop has no public name to validate, so the dev
[Caddyfile](../../../../infra/caddy/Caddyfile) uses `local_certs`, Caddy's own certificate
authority. HSTS is keyed on the host name, not the port: on `localhost` it would force HTTPS on
every other project a teammate runs there, for months. CI validates both files.

**Why is `compose.deploy.yml` standalone and not built on `compose.yml`?** `compose.yml` has
`build:` sections that need the source code. The server has no checkout: it pulls released images
from `ghcr.io`, which serves them publicly, so no registry login either. See
[compose.deploy.yml](../../../../compose.deploy.yml#L7-L22).

**Why a named volume for the certificate, and DNS before the first start?** Let's Encrypt allows
only a handful of certificates per domain per week, and a failed check counts too. In
`caddy-data`, the certificate survives restarts and new images. With DNS ready first, the first
certificate request succeeds. See [deployment.md §4](../../../operations/deployment.md#4-dns).

**Why an overlay for the primary and not a second TLS layer?** The front proxy already owns 80 and
443 and holds the certificate; an `https` site behind it would loop. The overlay changes only what
that host needs ([the primary](../../../operations/deployment.md#the-primary-behind-another-reverse-proxy)).

**Why do secrets have no default?** The repo is public, so a default is a public secret: anyone
could forge a session cookie with it. `:?` stops an empty key, and `deploy.sh` stops the repo's
dev and CI values. See [deploy.sh](../../../../infra/deploy/deploy.sh#L10-L20).

## Show it at the defence

From any machine with internet; the commands only read. Start with the Oracle copy (our Caddy).

1. **DNS, certificate, HTTPS only.**

   ```bash
   HOST=transcendence.dpdns.org
   dig "$HOST" A +noall +answer          # without dig: getent ahostsv4 "$HOST"
   echo | openssl s_client -connect "$HOST:443" -servername "$HOST" 2>/dev/null \
     | openssl x509 -noout -issuer -subject -dates -ext subjectAltName
   curl -sI "http://$HOST/"
   curl -sI "https://$HOST/"
   ```

   - `dig`: `transcendence.dpdns.org. 300 IN A 140.238.209.2`.
   - `openssl`: issuer `O=Let's Encrypt`, subject `CN=transcendence.dpdns.org`, 90 days from
     `notBefore` to `notAfter`.
   - `http://`: `308 Permanent Redirect` to `https://transcendence.dpdns.org/`.
   - `https://`: `307` (the app sends `/` to `/en`), `strict-transport-security: max-age=31536000;
     includeSubDomains`, `x-frame-options: DENY`, `via: 1.1 Caddy`, `alt-svc: h3=":443"`.

2. **The primary.** `HOST=trans.vyantares.ch`, then the `openssl` and `curl` lines again: a Let's
   Encrypt certificate, and `via: 1.1 Caddy` twice (the front proxy, then ours).
3. **In the browser.** Open <https://transcendence.dpdns.org>, click the lock: no warning.
4. **The config.** [Caddyfile.prod](../../../../infra/caddy/Caddyfile.prod): `email {$ACME_EMAIL}`,
   `{$SITE_DOMAIN}`, HSTS. [compose.deploy.yml](../../../../compose.deploy.yml): three ports,
   `caddy-data`. [compose.deploy.proxy.yml](../../../../compose.deploy.proxy.yml): no ports, `http://`, two labels.
5. **The Oracle server** (needs the SSH key):

   ```bash
   ssh ubuntu@140.238.209.2
   ls -a                                     # compose.deploy.yml, Caddyfile, .env among others
   docker compose -f compose.deploy.yml ps
   docker compose -f compose.deploy.yml exec caddy find /data/caddy/certificates -name '*.crt'
   docker compose -f compose.deploy.yml logs caddy | grep -i certificate
   ```

   `ps`: Caddy is the only service with published ports. `find`: the certificate in its volume.
6. **The primary server** (the runbook's SSH alias is `AntaresVps`), in `~/ft_transcendence`:

   ```bash
   docker compose -f compose.deploy.yml -f compose.deploy.monitoring.yml -f compose.deploy.proxy.yml ps
   ```

   The seven monitoring services run next to the app, and no service publishes a port.

## Tests

DNS and the certificate are proven live (demo steps 1 and 2); the rest is checked in CI.

| File | What it proves |
| --- | --- |
| [check-monitoring-config.sh](../../../../scripts/check-monitoring-config.sh), section 5 | `caddy validate` passes on both Caddyfiles, and on `Caddyfile.prod` with the proxy overlay's values |
| same script, section 7 | Each deploy stack: only `caddy` publishes, only 80 and 443. Behind a proxy nothing publishes, and `caddy` joins the proxy network with its label |
| same script, section 9 | The `caddy`, `db`, `redis` and exporter images in the deploy files match `compose.yml` |
| [check-env-example.sh](../../../../scripts/check-env-example.sh), checks 3 and 5 | Every variable the deploy files read is in `.env.example`, and every `:?` key is empty there |

```sh
./scripts/check-monitoring-config.sh   # needs docker and jq
./scripts/check-env-example.sh
make ci                                # both, with every other CI check
```

## Questions an evaluator may ask

**What is HSTS, and why add it when you already redirect?** A header: "HTTPS only for this name,
for a year". The redirect still lets one plain HTTP request out; HSTS makes the browser switch first.

**How does Let's Encrypt know the domain is yours?** Caddy answers an ACME challenge on port 80 or
443 for that name. Only the server the `A` record points to can answer it.

**Is Caddy only a TLS terminator?** No. It ends TLS and is the reverse proxy: it routes by path to
`api`, `web` and `grafana`, sets the headers, compresses and logs. On the primary the front proxy
ends TLS, and our Caddy still does all the routing.

**Reverse proxy or load balancer?** A reverse proxy forwards requests to other servers; ours picks
the service by path. A load balancer is a reverse proxy that spreads one service's requests over
several copies of it. One API instance is enough for our load. To run several, we would list them
as `reverse_proxy` upstreams, add the Socket.IO Redis adapter and keep the rate-limit counters in Redis.

**Caddy talks plain HTTP to the API. Is that allowed?** Yes: the [subject](../../../subject/summary.md)
allows unencrypted container-to-container traffic, and it never leaves the Docker network. The API
trusts one proxy hop, so it learns from `X-Forwarded-Proto` that the visitor used HTTPS.

**Why is 443/udp open?** For HTTP/3, which runs over UDP. The site advertises it: `alt-svc: h3=":443"`.

**Can someone reach Postgres or Grafana directly?** No. Their ports are never published: only Caddy
publishes, and on the Oracle copy the firewall opens only 22, 80, 443 and 443/udp. Grafana is
reached through Caddy at `/grafana`, with its own login.

**Why this module, and why a Minor?** The subject demands HTTPS; a public server proves it with a
certificate every browser trusts, and anyone can open the app without cloning the repo. We claim 1
point for the infrastructure and its config. The automatic builds and deploys count under CI/CD.

## Go deeper

- [custom-cloud-deploy.md, How it works](../../../modules/custom-cloud-deploy.md#how-it-works): the request path, the certificate, the primary.
- [custom-cloud-deploy.md, How to show it](../../../modules/custom-cloud-deploy.md#how-to-show-it-at-the-defence): the official demo steps.
- [deployment.md, sections 2 to 5](../../../operations/deployment.md#2-creating-the-instance): instance settings, cloud-init, DNS, every `sed` line for `.env`.
- [deployment.md, The primary](../../../operations/deployment.md#the-primary-behind-another-reverse-proxy): a host behind another reverse proxy, step by step.
- [Caddy, automatic HTTPS](https://caddyserver.com/docs/automatic-https): how Caddy gets and renews certificates.
