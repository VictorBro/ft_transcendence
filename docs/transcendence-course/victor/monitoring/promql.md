# PromQL, one alert rule and one promtool test, line by line

> Annex to the [monitoring part](README.md), defence row 15. Read it to answer "what does this line
> do?" about `alerts.yml`, a Grafana panel, or `alerts.test.yml`.

## In one minute

- **A series** is a metric name plus one set of labels. Each scrape adds one point (time, value).
- **A selector** picks series: `up{job="api"}`.
- **`[5m]`** takes the last 5 minutes of points. **`rate()`** turns a growing counter into "per
  second". **`increase()`** gives "how much it grew".
- **`sum by (x)`** adds series together and keeps only the label `x`.
- **A comparison is a filter**: `> 0.05` drops every series below it. A rule fires when its result
  is not empty.
- **`histogram_quantile(0.95, …)`** reads the 95th percentile from a histogram's buckets.
- **A promtool test** writes fake series, runs the real rules on them, and checks which alerts fire
  at which time.

## 1. What Prometheus reads

The API's `/metrics` reply is plain text, one line per series. A line looks like this (example from
[api/03-infrastructure.md](../../../api/03-infrastructure.md)):

```text
http_request_duration_seconds_count{method="POST",route="/api/auth/login",status_code="200"} 42
```

A **histogram** like `http_request_duration_seconds` is in fact many series:

- `_bucket{le="…"}`: one per bound, from `le="0.005"` to `le="10"`, then `le="+Inf"`. Each counts the
  requests that took **at most** that many seconds (`le` = "less or equal").
- `_sum`: the total seconds of all requests.
- `_count`: the number of requests. This is why rules count requests with `_count`.

All three only go up, like counters.

## 2. Selectors: pick the series

| Selector | Picks | Used in |
| --- | --- | --- |
| `up{job="api"}` | label equal | `ApiDown` |
| `up{job!="api"}` | label not equal | `TargetDown` |
| `{status_code=~"5.."}` | regex: any 5xx | `ApiErrorRateHigh` |
| `{route!~"static\|unmatched\|/api/health"}` | regex, negated | `ApiLatencyHigh` |

`up` is written by Prometheus itself for every target: 1 when the scrape worked, 0 when it failed.

## 3. Ranges, `rate()` and `increase()`

A counter alone says little: "so many requests since the API started". What matters is how fast
it grows.

- `x[5m]` is a **range**: every point of `x` in the last 5 minutes (about 10 points at 30 s).
- `rate(x[5m])` is the average growth **per second** over those 5 minutes. A restart sets a counter
  back to 0; `rate()` sees the drop and does not count it as negative.
- `increase(x[15m])` is the growth over the whole 15 minutes.

Example, per minute instead of per second:

[infra/monitoring/prometheus/rules/alerts.yml](../../../../infra/monitoring/prometheus/rules/alerts.yml#L131-L135)

```yaml
      - alert: SignInFailuresSpike
        expr: >-
          sum(rate(http_request_duration_seconds_count{job="api",route=~"/api/auth/login|/api/auth/2fa/verify",status_code=~"401|429"}[5m]))
          * 60 > 20
        for: 5m
```

Read it inside out: the login and 2FA requests that ended in 401 or 429, per second over 5 minutes,
all added together, times 60. More than 20 failed sign-ins a minute, for 5 minutes: fire.

In Grafana panels the window is `$__rate_interval` instead of `[5m]`. Grafana picks it so it always
holds enough points. It knows the scrape interval from `timeInterval: 30s` in
[datasources.yml](../../../../infra/monitoring/grafana/provisioning/datasources/datasources.yml#L17-L18).

## 4. `sum` and `sum by`

- `sum(…)` adds every series into one number. All labels go.
- `sum by (route) (…)` gives one number **per route**. Only `route` stays. The API dashboard's
  "Requests by route" panel is exactly that
  ([api.json](../../../../infra/monitoring/grafana/dashboards/api.json#L112)), where `$route` is the
  dashboard's route picker:

```text
sum by (route) (rate(http_request_duration_seconds_count{job="api",route=~"$route"}[$__rate_interval]))
```

A label kept by `sum by` can go into the alert's text. This rule keeps `lang` and `level`:

[infra/monitoring/prometheus/rules/alerts.yml](../../../../infra/monitoring/prometheus/rules/alerts.yml#L170-L176)

```yaml
      - alert: PlacementPoolExhausted
        expr: sum by (lang, level) (increase(ft_placement_pool_exhausted_total[30m])) > 0
        for: 0m
        labels:
          severity: warning
        annotations:
          summary: "A learner ran out of {{ $labels.lang }} {{ $labels.level }} questions"
```

So the message reads "A learner ran out of fr B2 questions". `for: 0m` means it fires at once.

## 5. Comparisons, `and`, `or vector(0)`

- `== 0`, `> 0.05`, `< 0.10`: a **filter**. Series that fail it vanish. An empty result is a quiet
  rule.
- `A and B`: keep `A` only if `B` also has a result.
- `X or vector(0)`: if `X` is empty, use 0. The Overview panel "API 5xx ratio" divides by all
  requests, and the 5xx series only exist after a first error. With `or vector(0)` a healthy stack
  shows 0% instead of "No data"
  ([overview.json](../../../../infra/monitoring/grafana/dashboards/overview.json#L800)).

## 6. Walkthrough: `ApiErrorRateHigh`

[infra/monitoring/prometheus/rules/alerts.yml](../../../../infra/monitoring/prometheus/rules/alerts.yml#L84-L92)

```yaml
      # The second half keeps a quiet night from paging on one failed request.
      - alert: ApiErrorRateHigh
        expr: >-
          (sum(rate(http_request_duration_seconds_count{job="api",status_code=~"5.."}[5m]))
          / sum(rate(http_request_duration_seconds_count{job="api"}[5m]))) > 0.05
          and sum(rate(http_request_duration_seconds_count{job="api"}[5m])) > 0.05
        for: 5m
        labels:
          severity: critical
```

1. Top line: 5xx answers per second, all routes added.
2. Divided by all answers per second: the error ratio. `> 0.05` keeps it only above 5%.
3. `and` the total traffic `> 0.05` requests a second, which is 3 a minute.
4. True for 5 minutes in a row: firing, critical.

With the numbers of its test: 2 requests a second, 10% failing. The ratio is 0.1 (above 0.05) and
the traffic is 2 (above 0.05), so it fires. With 2 requests a minute, all failing, the ratio is 1
but the traffic is about 0.033: the `and` side is empty, so it stays quiet.

## 7. `histogram_quantile`: the API latency panel

The Overview dashboard's "API latency" panel draws p50, p95 and p99. The p95 line:

[infra/monitoring/grafana/dashboards/overview.json](../../../../infra/monitoring/grafana/dashboards/overview.json#L868)

```text
histogram_quantile(0.95, sum by (le) (rate(http_request_duration_seconds_bucket{job="api",route!~"static|unmatched|/api/health"}[$__rate_interval])))
```

1. `http_request_duration_seconds_bucket{…}`: every bucket series, minus `static`, `unmatched`
   and `/api/health`. Health checks are frequent and fast, and would pull the line down.
2. `rate(…)`: per bucket, how many requests per second fell in it.
3. `sum by (le)`: add the routes together, but keep the bucket bound `le`. It must stay:
   `histogram_quantile` needs it.
4. `histogram_quantile(0.95, …)`: find the bucket where 95% of requests are reached, and estimate
   the time inside it. "95% of requests took less than this."

The rule `ApiLatencyHigh` is the same query with `[5m]`, plus `> 1` (one second), for 10 minutes
([alerts.yml](../../../../infra/monitoring/prometheus/rules/alerts.yml#L99-L103)).

## 8. Two more functions

- `changes(process_start_time_seconds{job="api"}[15m]) >= 2` (`ApiRestarting`). The process start
  time changes at each restart. Two changes in 15 minutes: the API restarted twice.
- `predict_linear(node_filesystem_avail_bytes{mountpoint="/"}[6h], 24 * 3600) < 0`
  (`HostDiskFullSoon`). Draw a straight line through the last 6 hours of free disk space, and look
  24 hours ahead. Below 0: the disk fills within a day.

## 9. Anatomy of an alert rule

| Field | `ApiDown` | Meaning |
| --- | --- | --- |
| `alert` | `ApiDown` | The name. Alertmanager groups and mutes by it. |
| `expr` | `up{job="api"} == 0` | PromQL. A non-empty result means "condition true". |
| `for` | `1m` | How long it must stay true before firing. Until then: pending. |
| `labels` | `severity: critical` | Added to the series' own labels. Routing reads `severity`. |
| `annotations` | `summary`, `description` | Text. `summary` is the Discord line; `description` says what to check first. |

```mermaid
%%{init: {"state": {"wrappingWidth": 400}}}%%
stateDiagram-v2
    [*] --> Inactive
    Inactive --> Pending: expr returns a series
    Pending --> Inactive: expr empty again
    Pending --> Firing: still true after for
    Firing --> Inactive: expr empty,<br/>sent as RESOLVED
```

Annotations can use the series' labels: `TargetDown`'s summary is
`"{{ $labels.job }} at {{ $labels.instance }} cannot be scraped"`.

## 10. Anatomy of a promtool test

[infra/monitoring/prometheus/tests/alerts.test.yml](../../../../infra/monitoring/prometheus/tests/alerts.test.yml#L15-L34)

```yaml
  - name: ApiDown fires after a minute without a scrape, not before
    interval: 30s
    input_series:
      - series: 'up{job="api", instance="api:9464"}'
        values: "1 1 0 0 0 0"
    alert_rule_test:
      - eval_time: 1m30s
        alertname: ApiDown
        exp_alerts: []
      - eval_time: 2m30s
        alertname: ApiDown
        exp_alerts:
          - exp_labels:
              severity: critical
              job: api
              instance: api:9464
            exp_annotations:
              summary: "The API has not answered a scrape for a minute"
              description: "Sign-in and every page that needs data fail. Check the api container's
                state and logs."
```

- `interval: 30s`: one fake point every 30 s, like a real scrape.
- `input_series`: the fake data. `values: "1 1 0 0 0 0"` is up, up, then down for 4 points.
- `alert_rule_test`: at `eval_time`, which alerts named `alertname` must be firing.
- `exp_alerts: []`: none. Pending does not count.
- `exp_labels`, `exp_annotations`: the firing alert, compared **exactly**. So the test repeats the
  rule's text word for word.

The timeline:

| Time | `up` | `ApiDown` |
| --- | --- | --- |
| 0s, 30s | 1 | inactive |
| 1m | 0 | pending |
| 1m30s | 0 | pending for 30 s: the test expects no alert |
| 2m | 0 | true for 1 minute: firing |
| 2m30s | 0 | firing: the test expects it, with these labels and texts |

**Short notation** for long series: `a+bxn` means start at `a`, add `b`, `n` times. So `"0+5x60"`
is 0, 5, 10, … up to 300. `"10x40"` is 10, repeated (`b` is 0). The test "Restock failures from the
fixture provider stay quiet" feeds `reason="llm_disabled"` failures with `0+5x60`: the rule filters
that reason out, so `exp_alerts: []` at 25 minutes.

**What the tests catch.** Change `HostDiskAlmostFull` to `< 0.20` and its summary to "Less than 20%
of the root disk is free", but not the test. `./scripts/check-monitoring-config.sh` fails, and
promtool prints the alert it expected (`summary="Less than 15% of the root disk is free"`) next to
the one it got (`summary="Less than 20% of the root disk is free"`). Copy the new summary into the
test, and it passes.

## Run it

```sh
./scripts/check-monitoring-config.sh   # "ok    alert rule unit tests" among its lines
```

It runs `promtool test rules /etc/prometheus/tests/alerts.test.yml` inside the pinned Prometheus
image, so the test and the server use the same PromQL engine. CI runs it in the job
`monitoring config`.
