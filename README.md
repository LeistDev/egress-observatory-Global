<div align="center">

# Egress · IP purity check

**English** · [简体中文](README.zh-CN.md) · [Русский](README.ru.md)

<img src="docs/screenshot.png" alt="Egress website screenshot" width="900">

Open it and it detects your local exit IP, then gives you a quality score that explains exactly where every point was lost.

[![Use online](https://img.shields.io/badge/%E5%9C%A8%E7%BA%BF%E4%BD%BF%E7%94%A8-Egress-2563eb)](https://blackslience-reaper.github.io/egress-observatory/)
[![Stars](https://img.shields.io/github/stars/BlackSlience-Reaper/egress-observatory?style=flat)](https://github.com/BlackSlience-Reaper/egress-observatory/stargazers)
[![License: GPL-3.0](https://img.shields.io/badge/license-GPL--3.0-blue)](LICENSE)
[![Afdian](https://img.shields.io/badge/%E7%88%B1%E5%8F%91%E7%94%B5-%E8%B5%9E%E5%8A%A9-946ce6)](https://ifdian.net/a/Harukili)

**v2.0 · 2026-11-05**

[**Open the website**](https://blackslience-reaper.github.io/egress-observatory/) · [Scoring rules](SCORING.md) (in Chinese) · [Data sources](DATA-SOURCES.md) (in Chinese) · [Browser extension](browser-helper/README.md) · [Contribute](CONTRIBUTING.md)

</div>

Egress combines more than 20 IP databases, 16 DNS blocklists, 17 threat, proxy and datacenter lists, the reputation of same-/24 neighbours and of the entire ASN, then measures WebRTC, DNS, TCP fingerprints, IPv6, Cloudflare Turnstile and Google reCAPTCHA live using your current browser and network.

- **Multi-source cross-check**: the same underlying database only counts once in the weighting, avoiding duplicate votes.
- **Explainable results**: every deduction keeps its source and reason.
- **Updated while you look**: results are re-scored as they arrive, and failed sources each show their own reason.
- **No account needed**: the page has no accounts or third-party analytics, exported reports are generated locally in the browser; the shared-user estimate stores only a salted hash (see [Privacy](#privacy)).

> The score is an estimate based on public data and does not represent any website's actual risk-control verdict.

## Usage

- The page detects your local exit and runs the checks as soon as you open it; the **Check local exit** button re-identifies at any time (use it after switching proxy nodes).
- Enter any public IPv4 / IPv6 to look up someone else's address; only IP reputation is computed then, and the live connection tests do not apply. `?ip=1.2.3.4` can be shared directly.
- **Hide IP** masks every address on the page for screenshots; **Export report** generates a local JSON, and IPs are redacted there as well while hidden.

## What is checked

| Part | Content |
| --- | --- |
| IP intelligence databases | IPinfo (highest weight), Proxycheck, ip-api.com, IP2Location, DB-IP (via the backend); IPLocate, GeoIPLookup, TechnikNews IPgeo (fallbacks when the primary source fails); optional IPQualityScore, Scamalytics, IPRegistry, IPData, vpnapi.io, IPHub, GetIPIntel, AbuseIPDB (each needs its own key); IPQuery, ipapi.is, IPinfo, ipwho.is, IP.SB, ipleak (MaxMind), GeoJS, ipapi.co, iplocation.net, FreeIPAPI, GeoLite2 (RIPEstat), Blackbox v3 beta, Cloudflare (local only) |
| Registration and routing | RDAP (each RIR), ip.guide, Net Atlas (IPtoASN / DB-IP City Lite), RIR allocation records, RIPEstat prefix / routing / RPKI, PeeringDB, RDAP autnum |
| Threat and scanning | Shodan InternetDB (ports and proxy tags), StopForumSpam, Tor Project Onionoo, AlienVault OTX, PTR lookup; optional GreyNoise, CrowdSec CTI, VirusTotal, AbuseIPDB |
| Blocklists | SpamCop, Barracuda, PSBL, Mailspike, UCEPROTECT, GBUdb, NordSpam, JustSpam, SEM, SPFBL, 0spam, InterServer, blocklist.de, S5H, DroneBL, dan.me.uk Tor (via DNS-over-HTTPS) |
| Lists | FireHOL Level 1/2/3, IPsum (≥3 blocklists), blocklist.de, GreenSnow, CyberCrime, ET compromised hosts, CINS Army, BotScout, StopForumSpam 7-day, DShield attack ranges, public SOCKS / HTTPS proxies, Tor exits, X4BNet datacenter and VPN ranges (IPv4) |
| Neighbours and ASN reputation | listing counts of other addresses in the same /24, whether the whole range is listed, Tor relays in the same range; abuse density of the ASN's entire announced space compared with the network-wide average |
| Multi-source IP type | the usage type (residential / mobile / business / datacenter...) and company type reported by each database, compared source by source |
| ASN profile | inferred network type (carrier / mobile / datacenter / CDN / backbone / enterprise / education), PeeringDB self-report, announcement size, registration date, RPKI, optional Cloudflare Radar machine-traffic share, address-range leasing assessment |
| Live connection tests | the exit seen by various sites, WebRTC, DNS resolvers and EDNS subnet, TCP/IP SYN fingerprint, timezone and language, IPv6, Cloudflare WARP, Turnstile, reCAPTCHA v3 |

For indirectly supplemented sources and the reasoning behind these trade-offs, see [DATA-SOURCES.md](DATA-SOURCES.md): TechnikNews IPgeo only fills in after the main ip-api query of the round fails; Blackbox uses the public v3 beta's per-item classification instead of the overly broad Y/N verdicts; Net Atlas adds network ownership, prefix and DB-IP City Lite geodata, with same-database fields deduplicated.

## Scoring

Scoring is security-first: the IP's own records, neighbours and ASN reputation carry the highest weight; the baseline is 92 points and positive evidence can add at most 10 points. Bonuses and deductions for the IP itself and for the live connection tests are listed separately; items with insufficient evidence or a risk of misjudgement are marked ?, counted proportionally, and a reputable carrier ASN slightly reduces the database flags against the IP itself. When domestic/foreign splitting is enabled and the proxy side also resolves the test domain, a domestic DNS resolution is recorded as a "split resolution" and only lightly penalized. See [SCORING.md](SCORING.md) for the full rules.

The **ASN cross-check** is a low-weight hint: when a database labels the IP as residential but the ASN announcing it is inferred to be a datacenter or CDN, points are deducted separately and the reason is explained under "ASN consistency"; backbone networks are only flagged, not penalized; ranges sub-allocated to other companies, recently registered, or managed by an IP leasing platform are marked "leased / resold".

Explicit VPN, proxy, Tor, datacenter, relay, crawler and abuse flags on the website feed the existing weighted vote, and explicit 0–100 risk scores feed the risk score. IPSuper's per-database risk matrix also fills in these fields automatically; unsupported cells and failed fetches do not vote. Named risk scores from IPQS, Scamalytics and AbuseIPDB are used for scoring, while other bar percentages keep their original meaning. Same-database results from the website, Chrome, IPSuper and IPOK are merged so that only one source weight remains, and the total and usage scores are recalculated immediately when fields arrive.

## Browser extension v1.3.5 (optional)

It works without installing: by default the website reads IPSuper's per-database types, risk scores and risk matrix in the cloud, auto-completing them for every visitor.

**Store install** (one click, auto-updating):

<!-- helper-stores -->
- Chrome Web Store: Chromium browsers such as Chrome, Brave, Vivaldi and Arc; pending publication
- Microsoft Edge Add-ons: Edge; pending publication
- Firefox Add-ons: Firefox 140 and newer desktop versions; pending publication
- Opera add-ons: Opera; pending publication; you can also install from the Chrome Web Store via Opera's "Install Chrome Extensions" extension
<!-- /helper-stores -->

**Offline install** (if you cannot reach the Chrome Web Store, or want to review the code first): [**Download the Chrome extension v1.3.5 (ZIP)**](https://blackslience-reaper.github.io/egress-observatory/downloads/egress-browser-helper-v1.3.5.zip), then enable developer mode on the extensions page and load the extracted `browser-helper` folder; see the [installation instructions](browser-helper/README.md) for details. The offline package works for Chrome, Edge and other Chromium browsers; Firefox can only install the store-signed version.

[Extension privacy policy](https://blackslience-reaper.github.io/egress-observatory/privacy.html)

The extension uses the visitor's current browser session to enhance the local results, covering 18 sources and filling in fields the APIs are missing:

- After installation, "Look up" and "Re-check" automatically create a temporary tab group, open at most 3 source lookup pages at a time, read the target fields from each and then close the tab; every field read is merged into the result, so there is no step-by-step import.
- No cookies are copied to the server. The page shows the plugin's per-source auto-read status and the failure reason for each source.
- When a CAPTCHA appears, click "Verify" to complete it manually; the plugin keeps waiting and, once you pass, fills in the fields and re-scores automatically.
- Clicking "Stop waiting", switching lookups or closing the check page cancels the round and cleans up the temporary tabs opened by that page; other tabs stay untouched.

The install package is kept in the repository's `downloads/` and contains the full `browser-helper/` folder; the website's "Multi-source IP type" section also offers the download and installation instructions.

Maintainers run `python browser-helper/pack.py` in the repository root to generate the offline package and the per-browser store upload packages from the same source and manifest version, and to sync the version and store links in the page and docs. Store copy, permission disclosures and release steps are in [STORE.md](browser-helper/STORE.md).

## Automated code review

[OpenAI PR Review](https://github.com/BlackSlience-Reaper/egress-observatory/actions/workflows/openai-review.yml) runs automatically when a triggerer with repository write access updates a non-draft PR from the same repository. It always uses `gpt-6-astra` with Medium reasoning effort and publishes a GitHub Review bound to the actual head commit as `github-actions[bot]`. A new commit cancels the previous run, and stale, closed or draft-converted PRs get no report; the review only states opinions and never approves or merges a PR.

It takes effect once a repository admin configures a dedicated `OPENAI_API_KEY` in [Actions Secrets](https://github.com/BlackSlience-Reaper/egress-observatory/settings/secrets/actions); calls count against the OpenAI API project that owns the key. When the key is missing, the workflow summary clearly shows that it needs configuration and skips the review. Maintainers can also click **Run workflow** on the workflow page and enter a PR number to run it manually; fork PRs use this maintainer entry point.

The review rules live in [`.github/codex/review.md`](.github/codex/review.md) and are read from the default branch. The review job is read-only on code and forbids network access and execution of project code; the publish job runs separately and never touches the OpenAI key; by default only triggerers with repository write access can call the model. Reports distinguish static evidence from actual runs and follow the project rule of not adding or running tests. GitHub's automated review and the Agent definition stored in the OpenAI Platform are configured separately.

## Using your own API key

IPinfo, IPRegistry, IPData, vpnapi.io and ipapi.is allow direct browser calls. After you enter a key under "Multi-source IP type → Use your own API key" on the page, those sources are queried directly by your browser, using your own quota.

- The key is sent only to the corresponding service, never through Egress's backend, and never enters share links or exported reports.
- By default it is kept only until you close the tab; after ticking "Remember" it is stored in this browser and can be cleared at any time. Clearing it also deletes the results obtained with the key.
- The page loads Cloudflare and Google CAPTCHA scripts, which run in the same environment as the page, so please use a dedicated key with a limited quota that you can revoke at any time.

Proxycheck, IPQualityScore, AbuseIPDB, GreyNoise, IPHub and VirusTotal do not allow direct browser calls and cannot be used this way.

## Running locally

Requires Python 3.12 or newer; the website uses plain JavaScript and needs no npm install or build.

macOS / Linux:

```bash
python3 local_server.py
```

Windows (you can also double-click 启动网站.cmd):

```powershell
python local_server.py
```

Open <http://127.0.0.1:4187/>. The page runs on port 4187 and the local lookup service on port 4188, both listening only on `127.0.0.1`. The online API only accepts cross-origin requests from GitHub Pages and from the local port 4187, so use that port for local development. Adding `?captchaTest=1` (local only) runs the Turnstile flow with Cloudflare's test key, and the result is always pass.

Local **Look up** additionally needs Playwright and Chromium; install them the first time (use `python3` on macOS / Linux):

```bash
python -m pip install -r requirements.txt
python -m playwright install chromium
```

The local lookup service opens the source pages using this computer's exit by default. To use a different exit, set `EGRESS_LOOKUP_PROXY` before starting, written as `http://host:port`, `http://user:password@host:port`, or `socks5://host:port` without authentication. At startup the window shows the proxy in use, without the username and password. On Windows you can also set it as a user environment variable, and double-clicking 启动网站.cmd will pick it up too.

```powershell
$env:EGRESS_LOOKUP_PROXY = "http://127.0.0.1:7890"
python local_server.py
```

This setting only governs the web-page lookups on port 4188. Other requests on the page use the browser's own network; to move those to the same exit you need to set a proxy for the browser separately and stop WebRTC from bypassing it, for example Chrome's `--proxy-server` and `--force-webrtc-ip-handling-policy=disable_non_proxied_udp`.

Delivery is judged by the actual behaviour of user-facing entry points: record the operation and result of the page, command or Action. `tests/` is kept as a historical asset, and tests are neither run nor used as a completion condition.

## Configuration

`config.js` holds public values only: the backend address, the Turnstile site key and the reCAPTCHA site key. When a key is left empty, the corresponding live test shows "not configured" and the other scores are unaffected. Both keys must register these domains: `blackslience-reaper.github.io`, `127.0.0.1`, `localhost`. Secrets live only in the backend runtime and never enter this repository.

A backend status check retries once on connection failure; "Re-check" and the CAPTCHA "Try again" re-check the backend. When a status check fails, Radar and the CAPTCHAs still try their own endpoints, and connection failures are shown as the actual error. Google script loading, initialization, execution and server-side verification all have timeouts, and the retry button remains after a failure; "not configured" is shown only when the backend explicitly reports a missing key.

## Architecture

| Component | Location | How it ships |
| --- | --- | --- |
| Website | repository root, GitHub Pages | the maintainer manually runs Deploy Pages, publishing the selected `master` commit |
| Browser extension | `browser-helper/`, packed into `downloads/` and the browser stores | visitors install from a store or the offline ZIP |
| Local lookup service | `local_server.py`, `provider_pages.py` | runs locally only |
| Online backend | maintained separately, not in this repository | deployed by the maintainer; the page calls it through the public address in `config.js` |

### Code structure

| Path | Purpose |
| --- | --- |
| `src/main.js` | orchestration: identify the exit, query concurrently, re-score as results arrive |
| `src/sources.js` | adapters for each data source, normalized to one shape; fields that were not returned stay `null` and are not treated as "no" |
| `src/blocklists.js` | DNS blocklists (DoH) and CIDR lists |
| `src/asn.js` | ASN profile, type inference and leasing assessment |
| `src/probes.js`, `src/captcha.js` | live connection tests and CAPTCHAs |
| `src/score.js` | scoring engine, keeping the source and explanation of every deduction |
| `src/render.js`, `styles.css` | page presentation |
| `src/page-lookups.js`, `src/provider-pages.js`, `src/page-extract.js`, `src/page-providers.js`, `src/ipinfo-page.js`, `src/ipsuper.js`, `src/supplements.js` | source page reading and third-party supplements |
| `local_server.py`, `provider_pages.py` | local launcher and source page reading |
| `browser-helper/` | browser extension (Chrome, Edge, Firefox) |
| `tests/` | historical test assets, kept and not used as delivery evidence |

### Web-page supplements

When API fields are insufficient, Egress fills them in from source web pages. Results on these paths always verify the target IP per source and only add missing fields; same-database results are merged into a single record.

**Lookup paths**

- **IPinfo and IPSuper**: after you click "Look up", the service reads the IP's IPinfo detail page and IPSuper multi-database table in parallel, each verifying the target address and filling in missing fields. Page results for the same IP are kept in memory for 10 minutes. The IPinfo web page and the official API are merged into one database record; types added by IPSuper are identified by their original database name.
- **Other sources**: when fields are insufficient, the lookup service further tries the fixed lookup entry points of IPHub, IPQualityScore, IPData, IPRegistry, DB-IP, Scamalytics, ipapi.is, IPQuery and Blackbox. Each page is checked against the target IP; the page and the API still form one source record. Under verification, quota or network limits, the reason is kept per source and existing API results keep being shown.
- **IPOK**: offered as an indirect supplement alongside the existing public API; when the third party fails or the quota runs out, the reason is kept.
- **Manual import**: "Fill in from source pages" in the multi-source type section offers bookmark and report import entry points, and can read fields from an official result page the visitor already has open.
- **IPHub's special handling**: block 0 shows "residential or business" and does not add a residential vote; when the page provides no type, it stays unknown.

**Connection and recovery**

- Pages on GitHub Pages read source pages through the backend, so visitors only need to open the website and query. The first request after the service sleeps may need to wait for a wake-up.
- Cloud lookups are rate-limited per visitor exit IP. Concurrent requests for the same source and IP are merged, and successful reports are kept for at most 10 minutes from the original observation time.
- The frontend retries a limited number of times on connection breaks and temporary service errors; when the query rate is exceeded it shows the reason for the wait and stops retrying. A whole round lasts at most 4 minutes, and switching lookups cancels the old request. The status bar shows connection and retry progress, and failures keep the specific reason.
- The local page prefers the 4188 service and falls back to the same online endpoint after a connection failure.

## Privacy

The IP being checked is sent to the data services listed above; the live connection tests make the browser contact STUN, bash.ws, ip-api EDNS, tcpip.incolumitas.com, Cloudflare and Google. The page has no accounts or third-party analytics, and exported reports are generated locally in the browser. To estimate the number of shared users, this site's API records the target IP and the requester of each check, storing the requester only as a salted hash (the salt is randomly generated and exists only in the backend database); it never stores the requester's IP or raw browser identifiers; records older than 30 days are no longer counted and are deleted on any later check; the browser stores one randomly generated anonymous identifier. API keys you enter on the page are kept only in the browser and sent only to the corresponding service.

## Contributing

Tasks live in [Issues](https://github.com/BlackSlience-Reaper/egress-observatory/issues), changes land through PRs, and `master` is protected. When reporting a problem or proposing a new data source, please [choose the matching template](https://github.com/BlackSlience-Reaper/egress-observatory/issues/new/choose), and be careful not to expose real IPs.

The online backend is not in this repository, so contributing needs no backend access or key. Environment setup (including Windows), branch conventions and the change requirements for each module are in [CONTRIBUTING.md](CONTRIBUTING.md).

### Agent development entry points

Repository rules are maintained in one place at [AGENTS.md](AGENTS.md), and the Claude and Copilot entry points reference the same rules. Codex project skills provide `$egress-change` (development, fixes and handover) and `$egress-release` (extension packaging and release); they can be invoked directly inside the repository, with examples and evidence formats in the [Agent workflow](docs/agent-workflow.md).

GitHub Actions provides automatic PR scope labels, Python/Chromium environment setup for Copilot, and an [extension draft Release](https://github.com/BlackSlience-Reaper/egress-observatory/actions/workflows/helper-release.yml) entry point. Dependabot checks Actions and Python dependencies weekly. The default branch keeps PRs, squash history and discussion-resolution rules, and deliveries record the entry points actually invoked and the observed results.

Website deployment is run manually from [Deploy Pages → Run workflow](https://github.com/BlackSlience-Reaper/egress-observatory/actions/workflows/deploy-page.yml) with the `master` branch selected. Neither merging nor pushing triggers a website deployment.

## Star History

The chart below is served by the Star History dynamic API and updates automatically, so the README needs no periodic edits. The image service and GitHub caches may delay what is displayed; clicking the chart opens an interactive page.

<a href="https://www.star-history.com/?type=date&repos=BlackSlience-Reaper%2Fegress-observatory">
 <picture>
   <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/chart?repos=BlackSlience-Reaper/egress-observatory&type=date&theme=dark&legend=top-left" />
   <source media="(prefers-color-scheme: light)" srcset="https://api.star-history.com/chart?repos=BlackSlience-Reaper/egress-observatory&type=date&legend=top-left" />
   <img alt="Star History Chart" src="https://api.star-history.com/chart?repos=BlackSlience-Reaper/egress-observatory&type=date&legend=top-left" />
 </picture>
</a>

## Contact and collaboration

For advertising, data collaboration or other partnerships, contact [@BlackSlience](https://x.com/BlackSlience) on X. Bug reports and feature suggestions go to [Issues](https://github.com/BlackSlience-Reaper/egress-observatory/issues); security issues should not be public — submit them through a [private vulnerability report](https://github.com/BlackSlience-Reaper/egress-observatory/security/advisories/new).

## Sponsorship

If Egress has helped you, you can support the project's development on Afdian:

[![Sponsor on Afdian](https://img.shields.io/badge/%E5%9C%A8%E7%88%B1%E5%8F%91%E7%94%B5%E8%B5%9E%E5%8A%A9-ifdian.net%2Fa%2FHarukili-946ce6?style=for-the-badge)](https://ifdian.net/a/Harukili)

Starring the project, reporting an issue or submitting a PR is also a big help.

### Donating API keys

Sources shown as "not configured" on the page are missing a key. If you have spare quota, you can donate it to the project so that all visitors can use that data:

1. Confirm that the service's terms allow sharing a key. If they do not, you can sponsor the project via Afdian and the author will buy the quota themselves.
2. Create a key specifically for Egress and set a quota cap. A donated key will be consumed by all visitors' lookups.
3. Send a private message to [@BlackSlience](https://x.com/BlackSlience) on X. **Do not post it in an Issue, PR or anywhere public**; revoke any key that has already been made public immediately.

The key is kept only in the backend runtime, never enters this repository, and you can revoke it at any time. Currently only one key is used per source.

## License

This project is licensed under the [GNU General Public License v3.0](LICENSE). The terms of service and attribution requirements of each data source still apply; for example, the page keeps the "IP Geolocation by DB-IP" attribution.
