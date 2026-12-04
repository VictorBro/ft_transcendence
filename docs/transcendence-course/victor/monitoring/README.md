# Monitoring with Prometheus, Grafana and Alertmanager

> Defence row 15, Monitoring system with Prometheus and Grafana (Major, 2 points): how the app
> measures itself, how Prometheus stores and checks the numbers, how alerts reach Discord, and how
> Grafana shows it all behind a login.

## In one minute

- **Prometheus pulls ("scrapes") numbers every 30 s** from 10 targets in 8 jobs: the API, Caddy,
  Prometheus itself, Alertmanager, and 4 exporters (node, postgres, redis, blackbox).
- **The API serves `GET /metrics` on its own port, 9464**, from a small `node:http` server outside
  Nest. No port is published and Caddy never routes there, so `/api/metrics` is a 404.
- **Prometheus keeps the numbers in its TSDB** for 15 days or 1 GB, whichever comes first.
- **25 alert rules in 6 groups** (7 critical, 18 warning), checked every 30 s, unit-tested by
  `promtool` in CI.
- **Alertmanager groups alerts by name, mutes the symptoms of a known cause, and posts to
  Discord.** The webhook lives only in `.env`. With no webhook it loads `silent.yml`.
- **Grafana is the only monitoring service you can reach**: at `/grafana`, through Caddy, with its
  own login (`admin`, a random password in `.env`). Its 4 dashboards and 2 data sources come from
  files.
- **The config is baked into 3 images**, so a laptop, CI and the server run the same rules.
- **Two scripts check it**: `check-monitoring-config.sh` (static, CI job `monitoring config`) and
  `check-monitoring.sh` (`make monitoring-check`, on a running stack).

## Words to know

| Word | Simple meaning |
| --- | --- |
| Metric, label, series | A named number (`http_requests_in_flight`). Labels add details (`method="POST"`). One name plus one set of label values is one series: a list of (time, value) points. |
| Counter, gauge, histogram | Counter: only goes up. Gauge: goes up and down. Histogram: counts values into ranges ("buckets"), so you can compute percentiles. |
| Scrape | Prometheus calls `GET /metrics` on a target and reads every series in the reply. |
| Exporter | A small program that reads a system (host, Postgres, Redis) and serves its numbers for Prometheus. |
| TSDB | Time series database: Prometheus' own store on disk, built for numbers with a time stamp. |
| PromQL | Prometheus' query language. Rules and Grafana panels are written in it. |
| Pending, firing | A rule's condition is true but not yet for its `for:` time (pending), or for long enough (firing: sent to Alertmanager). |

## How it works

### 1. The picture

```mermaid
%%{init: {"flowchart": {"wrappingWidth": 400}}}%%
flowchart LR
    subgraph NET["internal network ft"]
        C["caddy<br/>publishes 80 and 443"] -->|"/grafana"| G["grafana, with login"]
        G -->|"PromQL queries"| P["prometheus :9090"]
        G -->|"alerts, silences"| AM["alertmanager :9093"]
        P -.->|"scrape every 30 s"| API["api :9464 /metrics"]
        P -.->|"scrape"| CM["caddy :2020"]
        P -.->|"scrape"| EX["node, postgres, redis,<br/>blackbox exporters"]
        P -->|"rules every 30 s,<br/>firing alerts"| AM
    end
    B["Browser"] -->|"HTTPS"| C
    AM -->|"HTTPS webhook, outbound"| D["Discord"]
```

Seven services run it ([compose.yml](../../../../compose.yml#L191-L315)), none with a published
port. Hard `mem_limit`s: prometheus 256m, grafana 320m, alertmanager 64m, exporters 32m or 48m.

### 2. The API measures itself

**Its own port.** A bare Node HTTP server on 9464 answers only `GET /metrics`. `main.ts` starts it
after the app listens on 3001. If it fails, the error is logged, not thrown: "Prometheus then
reports the api as down, which is the right alarm" ([main.ts](../../../../apps/api/src/main.ts#L22-L29)).

[apps/api/src/metrics/metrics-server.ts](../../../../apps/api/src/metrics/metrics-server.ts#L14-L24)

```ts
export function startMetricsServer(port: number): Promise<Server> {
  const server = createServer((req, res) => {
    if (req.method !== 'GET' || req.url !== '/metrics') {
      res.writeHead(404).end();
      return;
    }
    registry.metrics().then(
      (body) => res.writeHead(200, { 'content-type': registry.contentType }).end(body),
      () => res.writeHead(500).end(),
    );
  });
```

**Every HTTP request is timed.** One Express middleware, the first in `configureApp`
([app.setup.ts](../../../../apps/api/src/app.setup.ts#L54-L55)), feeds the histogram
`http_request_duration_seconds` (buckets: the library defaults, 5 ms to 10 s). It records on
`close`, once the final status is known. `499` means the client left early.

[apps/api/src/metrics/http-metrics.middleware.ts](../../../../apps/api/src/metrics/http-metrics.middleware.ts#L10-L20)

```ts
export function httpMetrics(req: Request, res: Response, next: NextFunction): void {
  const stop = httpRequestDuration.startTimer({ method: methodOf(req) });
  httpRequestsInFlight.inc();
  res.once('close', () => {
    httpRequestsInFlight.dec();
    // 499: the client left before the reply finished.
    const status = res.writableFinished ? res.statusCode : 499;
    stop({ route: routeOf(req, status), status_code: status });
  });
  next();
}
```

`routeOf()` gives the route template (`/api/courses/:lang/lessons/:id`), never the URL. A request
no route matched is `static` (below 400) or `unmatched`. A histogram also has a `_count` series,
the number of requests, so the error-rate rule reads `http_request_duration_seconds_count`.

**Business events** (LLM calls, restocks, placement exams, lessons, WebSocket events) are counters
and gauges in [metrics.ts](../../../../apps/api/src/metrics/metrics.ts), on the API's own registry.
Labels are small closed sets: never a user id, an email or a raw URL. Every label set a rule or
panel reads starts at 0: `increase()` cannot see the first step of a series born at 1.

**Gauges filled at scrape time.** `MetricsCollector` gives 6 gauges a `collect()` function that
the scrape triggers. Five read Postgres (accounts, courses, achievements, friendships, the question
bank), at most once a minute and never twice at once. One counts the signed-in users of the last
5 minutes, in memory. A query that fails or takes over 3 s logs a warning, and the gauge keeps its
last value.

[apps/api/src/metrics/metrics.collector.ts](../../../../apps/api/src/metrics/metrics.collector.ts#L19-L21)

```ts
const CACHE_MS = 60_000;
/** Well inside Prometheus' 10 s scrape timeout, so a stuck database cannot drop the scrape. */
const COLLECT_TIMEOUT_MS = 3_000;
```

### 3. The other targets

- **Caddy**: its request metrics, on a second site `http://:2020`, inside the network only.
- **node-exporter**: host CPU, memory, swap, load, root disk (one host bind: `/:/rootfs:ro`).
- **postgres-exporter**: `pg_up`, connections, transactions, deadlocks, size.
- **redis-exporter**: `redis_up`, memory, clients, AOF status, stored sessions (`sess:*` keys).
- **blackbox-exporter**: calls web's `/healthz` and `/healthz/upstream`, and Grafana's
  `/grafana/api/health`, from outside. Any web route is public through Caddy, so web is watched this way.

### 4. Prometheus: scrape, store, evaluate

[infra/monitoring/prometheus/prometheus.yml](../../../../infra/monitoring/prometheus/prometheus.yml#L5-L48)

```yaml
global:
  # ...
  scrape_interval: 30s
  scrape_timeout: 10s
  evaluation_interval: 30s
  # ...
storage:
  tsdb:
    # Here, not as flags: the retention flags are deprecated in 3.x. Whichever
    # limit is reached first applies.
    retention:
      time: 15d
      size: 1GB
# ...
  - job_name: api
    static_configs:
      - targets: ["api:9464"]
```

- **Scrape.** Every 30 s (not the usual 15 s: the server is a shared-core box), Prometheus calls
  each target by its compose name. It also writes `up` per target: 1 if the scrape worked, else 0.
- **Store: the TSDB.** A database made for numbers with a time stamp. It appends new points fast,
  reads a time range fast, and deletes old data in whole blocks. It lives in the `prometheus-data`
  volume. When data is older than 15 days, or the store passes 1 GB, the oldest data goes. The
  Infrastructure dashboard shows "TSDB on disk" and "Active series".
- **Evaluate.** Every 30 s, it runs `rules/*.yml` and sends firing alerts to `alertmanager:9093`.
- **`source` label** (`external_labels`): the server's `SITE_DOMAIN`, or `local (<git user.name>)`
  from `make`. Every alert carries it, and the Discord title starts with it.

### 5. One alert rule

[infra/monitoring/prometheus/rules/alerts.yml](../../../../infra/monitoring/prometheus/rules/alerts.yml#L11-L19)

```yaml
      - alert: ApiDown
        expr: up{job="api"} == 0
        for: 1m
        labels:
          severity: critical
        annotations:
          summary: "The API has not answered a scrape for a minute"
          description: "Sign-in and every page that needs data fail. Check the api container's
            state and logs."
```

When `expr` returns a series, the alert is **pending**. After `for` (1 minute) of that, it is
**firing**. It keeps the series' labels (`job`, `instance`) and adds `severity`. The `summary` is
the Discord message. **critical**: learners see an outage. **warning**: degraded, or about to be.
PromQL, a longer rule and a `promtool` test, line by line: [promql.md](promql.md).

### 6. Alertmanager to Discord

[infra/monitoring/alertmanager/alertmanager.yml](../../../../infra/monitoring/alertmanager/alertmanager.yml#L7-L15)

```yaml
route:
  receiver: discord
  group_by: [alertname]
  group_wait: 30s
  # ...
  group_interval: 1m
  repeat_interval: 4h
```

- **Grouping**: one message per kind of problem. The first waits 30 s to collect its group. Later
  changes, a resolve included, go out at the next 1-minute tick (`group_interval`). A firing
  alert repeats every 4 h, every 1 h when critical.
- **Inhibition** (muting): while `ApiDown` fires, its 5 symptom alerts are muted. While
  `PostgresDown` or `RedisDown` fires, `ApiErrorRateHigh`, `ApiLatencyHigh` and
  `QuestionRestocksFailing` are muted. Grafana still shows them; only Discord stays quiet.
- **The webhook is a secret.** Alertmanager never reads environment variables in its config. So
  the entrypoint writes `DISCORD_WEBHOOK_URL` to a file on a tmpfs (memory, never a volume) with
  `umask 077`, unsets the variable, and the config reads `webhook_url_file`. Empty: it loads
  `silent.yml` ([entrypoint.sh](../../../../infra/monitoring/alertmanager/entrypoint.sh#L8-L16)).
- **The title**, from [discord.tmpl](../../../../infra/monitoring/alertmanager/templates/discord.tmpl):
  the `source` label first, as in `local (<git user.name>): [FIRING:1] ApiDown` or
  `trans.vyantares.ch: [FIRING:1] ApiDown`, later `[RESOLVED] ApiDown`. Its link opens Grafana.

**From `docker compose stop api` to Discord:** up to 30 s to the failed scrape, up to 30 s to the
next evaluation (pending), 1 minute of `for` (firing), 30 s of `group_wait`. So Grafana shows it
firing 1 to 2 minutes after the stop, and Discord gets it 1.5 to 2.5 minutes after.

### 7. Grafana

- **Data sources**, in [datasources.yml](../../../../infra/monitoring/grafana/provisioning/datasources/datasources.yml):
  Prometheus (`http://prometheus:9090`, `timeInterval: 30s`, `manageAlerts: true` so the Alerting
  page lists the 25 rules) and Alertmanager (its alerts and silences).
- **Dashboards**, in [dashboards.yml](../../../../infra/monitoring/grafana/provisioning/dashboards/dashboards.yml#L6-L11):
  the JSON files, folder `ft_transcendence`, with `allowUiUpdates: false`: the repo is the source
  of truth, and saving in the browser is refused. **Overview** (home page, 18 panels), **API**
  (17), **Learning** (22), **Infrastructure** (26). Each refreshes every 30 s, on the last 6 hours.
- **The password.** `make env-file` writes 48 random hex characters into `GRAFANA_ADMIN_PASSWORD`
  and `GRAFANA_SECRET_KEY` in `.env` when they are empty. The entrypoint refuses an empty
  password, `admin`, or an empty key ([entrypoint.sh](../../../../infra/monitoring/grafana/entrypoint.sh#L13-L15)).
  Grafana applies the password when its `grafana-data` volume is created.
- **The lock**, in [grafana.ini](../../../../infra/monitoring/grafana/grafana.ini): no sign-up, no
  anonymous access, no public dashboards or snapshots, no embedding, secure cookies, 5 wrong
  passwords in 5 minutes lock that client IP, sessions of 1 day idle and 7 days at most, its
  `/metrics` off.
- **The route**, in [Caddyfile](../../../../infra/caddy/Caddyfile#L82-L98): `/grafana/metrics`
  gets a 404 first, then `/grafana/*` goes to `grafana:3000` with `X-Real-IP` overwritten, so
  nobody can fake an IP to dodge the lockout.

## Why we built it this way

**Why a separate port 9464, and not `/api/metrics`?**
Outside Nest, it needs no guard, throttler or Swagger exemption. It is never published or routed,
so nothing public needs protecting. A Supertest and a Playwright test pin the 404 on
`/api/metrics` ([metrics-server.ts](../../../../apps/api/src/metrics/metrics-server.ts#L9-L13)).

**Why a middleware, and not a Nest interceptor?**
Interceptors run after guards: they would never see the 401s, the 429s, unknown routes or body
parser errors. The middleware runs first and records on `close`, after the final status
([http-metrics.middleware.ts](../../../../apps/api/src/metrics/http-metrics.middleware.ts#L5-L9)).

**Why the route template as a label, and not the URL?**
Each label value makes a new series. One per lesson id or query string would grow without end.
`/api/courses/:lang/lessons/:id` is one series for all lessons. Odd methods become `OTHER`
([http-metrics.middleware.ts](../../../../apps/api/src/metrics/http-metrics.middleware.ts#L22-L35)).

**Why fill 6 gauges at scrape time, and not as things happen?**
They describe state (accounts, courses, questions), not events. Read from Postgres, they are right
after a restart and show seeded data with nobody signed in
([metrics.collector.ts](../../../../apps/api/src/metrics/metrics.collector.ts#L67-L68)).

**Why does Prometheus pull, and not the app push?**
The app only answers a URL; it does not need to know where Prometheus is. And a target that stops
answering is itself the signal: its `up` becomes 0, which is exactly `ApiDown`
([alerts.yml](../../../../infra/monitoring/prometheus/rules/alerts.yml#L11-L13)).

**Why bake the config into images, and not mount it?**
The server has no checkout, only its deploy files. Baked config means a laptop, CI and the server
run the same rules, and a rule ships like code. In dev, `make monitoring-up` rebuilds in seconds
([operations/monitoring.md](../../../operations/monitoring.md#where-the-config-lives)).

**Why rules in Prometheus, and not Grafana alerts?**
A rule file in the repo can be unit-tested by `promtool` in CI before it deploys. Grafana only
shows them (`manageAlerts: true`). And alerts still reach Discord when Grafana is down, as
`GrafanaDown`'s description says ([alerts.yml](../../../../infra/monitoring/prometheus/rules/alerts.yml#L61-L69)).

**Why is only Grafana reachable?**
Prometheus and Alertmanager have no login, so they get no route. Grafana shows their rules,
alerts and silences behind its login. A script fails CI if any service but Caddy publishes a port
in the production or server stacks ([operations/monitoring.md](../../../operations/monitoring.md#6-what-is-exposed-and-why)).

**Why does `HostMemoryLow` count swap?**
The OOM killer acts only when RAM and swap are both gone. A small server with a swapfile sits near
90% of RAM in normal use. A promtool test proves "Low RAM with free swap stays quiet"
([operations/monitoring.md](../../../operations/monitoring.md#the-rules)).

## Show it at the defence

1. After `make` (it prints the Grafana address), run `make monitoring-check`:
   `ok    10 scrape targets up`, `ok    every rule evaluates`, `ok    Alertmanager found`, then
   `The monitoring stack is wired.`
2. `grep GRAFANA_ADMIN_PASSWORD .env`. Open `https://localhost/grafana`
   (`https://localhost:<HTTPS_PORT>/grafana` when `HTTPS_PORT` is not 443). Log in as `admin`.
3. **Overview** (home): every "Is it up" stat is green, with traffic from the Playwright run.
   **Dashboards**, folder `ft_transcendence`: **Learning** (question bank by level; demo learners
   when `DEMO_PASSWORD` was set before `make`) and **API** (requests and latency by route).
4. **Alerting**, Alert rules: the 25 rules, in the 6 groups of `alerts.yml`.
5. What is closed, from a terminal:

   ```bash
   BASE=https://caddy    # inside the devcontainer; from the host: https://localhost:<HTTPS_PORT>
   curl -sk -o /dev/null -w '%{http_code}\n' $BASE/grafana/api/search    # 401
   curl -sk -o /dev/null -w '%{http_code}\n' $BASE/grafana/metrics       # 404
   curl -sk -o /dev/null -w '%{http_code}\n' $BASE/api/metrics           # 404
   docker ps --format '{{.Names}}\t{{.Ports}}'                           # only caddy publishes
   ```

6. `docker compose stop api`. Under **Alerting**, `ApiDown` goes Pending, then Firing 1 to 2
   minutes after the stop. With `DISCORD_WEBHOOK_URL` set, Discord gets
   `local (<git user.name>): [FIRING:1] ApiDown`.
7. `docker compose start api`: resolved within 1 to 2 minutes. `ApiRestarting` (2 starts in 15
   minutes) can show too, as expected after `make` and its Playwright restart test.
8. Live change, if asked. In `alerts.yml`, set `HostDiskAlmostFull` to `< 0.20` and its summary to
   "Less than 20% of the root disk is free". `./scripts/check-monitoring-config.sh` fails and
   prints the expected and the got summary. Copy the summary into `alerts.test.yml`: green. Then
   `make up`, and Alerting shows the new rule.
9. A query, if asked: **Explore**, Prometheus,
   `sum by (route) (rate(http_request_duration_seconds_count{job="api"}[5m]))`.

## Tests

| File | What it proves |
| --- | --- |
| [check-monitoring-config.sh](../../../../scripts/check-monitoring-config.sh) | No stack needed, with the validators of the pinned images: `promtool check config` and `test rules`, `amtool check-config` and a Discord route test, `caddy validate`, dashboard lint, both entrypoints, which services publish ports on 5 stacks. CI job `monitoring config`, and `make ci` |
| [check-monitoring.sh](../../../../scripts/check-monitoring.sh) | On a running stack (`make monitoring-check`, polls up to 150 s): 10 targets up, every rule healthy, Alertmanager found, every probe green, every series a rule or panel reads present. Runs in `make` and the e2e workflow |
| [alerts.test.yml](../../../../infra/monitoring/prometheus/tests/alerts.test.yml) | Every critical rule fires, the 1-minute ones not before their minute; the error rate needs real traffic; fixture restock failures stay quiet; low RAM with free swap stays quiet |
| [metrics-server.spec.ts](../../../../apps/api/src/metrics/metrics-server.spec.ts), [http-metrics.middleware.spec.ts](../../../../apps/api/src/metrics/http-metrics.middleware.spec.ts), [metrics.collector.spec.ts](../../../../apps/api/src/metrics/metrics.collector.spec.ts), [metrics.spec.ts](../../../../apps/api/src/metrics/metrics.spec.ts) | `/metrics` in Prometheus' format, 500 when the registry fails; route template, 499, `unmatched`, one count per request; one query a minute; last values kept when the database fails or hangs; series at 0 from the start |
| [metrics.e2e-spec.ts](../../../../apps/api/test/metrics.e2e-spec.ts) | The real Nest pipeline: counted under the route template, "serves no metrics at /api/metrics", gauges collected at scrape |
| [monitoring.spec.ts](../../../../e2e/tests/monitoring.spec.ts) | Through Caddy: login page only, 401 for anonymous reads, sign-up off, both metrics paths 404, 4 dashboards, Prometheus feeds Grafana |

```sh
./scripts/check-monitoring-config.sh                 # promtool rule tests and every static check
pnpm --filter @ft/api exec vitest run src/metrics    # the API's metrics unit tests
make ci                                              # every CI check, API e2e tests included
make monitoring-check                                # the live stack, after make or make up
make playwright                                      # the browser suite, monitoring.spec.ts included
```

## Questions an evaluator may ask

**What is the difference between Prometheus and Grafana?**
Prometheus collects the numbers, stores them and runs the alert rules. Grafana keeps no metrics
of its own: it asks Prometheus in PromQL and draws the answers.

**What is a TSDB, and how long do you keep data?**
A database for numbers with a time stamp. Prometheus keeps 15 days or 1 GB, whichever comes first
(`storage.tsdb.retention` in `prometheus.yml`), in the `prometheus-data` volume.

**How do you know an alert rule works before it fires for real?**
`promtool test rules` feeds fake series to the real rules and checks which alerts fire at which
time. It runs in CI. Every critical rule has a firing test.

**Why does `ApiErrorRateHigh` also check the traffic?**
Without it, one failed request on a quiet night is 100% errors. The 5% only counts above 0.05
requests a second (3 a minute). A promtool test proves each side.

**What if Postgres is slow when Prometheus scrapes?**
The collector gives up after 3 s, logs a warning and keeps its last value. The scrape still
succeeds, so a slow database never looks like a dead API.

**How is Grafana secured?**
One account, `admin`, with a random 192-bit password from `.env`. No sign-up, no anonymous view,
an IP lock after 5 wrong passwords. Its `/metrics` is off, and Caddy answers 404 for it too.

**Is production monitored?**
Yes. The primary server runs the same 3 images from `compose.deploy.monitoring.yml`, with Grafana
at `https://trans.vyantares.ch/grafana`. The `source` label says which stack sent each alert.

## Go deeper

- [promql.md](promql.md): PromQL line by line, one full rule, and one promtool test step by step.
- [modules/monitoring.md](../../../modules/monitoring.md): what the subject asks and how we meet it.
- [operations/monitoring.md](../../../operations/monitoring.md): every panel (section 3), rule and
  routing (4), metric (5), Grafana setting (6), and how to add a metric, panel or alert (7).
- [api/03-infrastructure.md](../../../api/03-infrastructure.md), "metrics/": each file of
  `apps/api/src/metrics/`, one by one.
- [operations/development.md](../../../operations/development.md), "Monitoring in development":
  `make monitoring-up`, editing a rule or a dashboard.
