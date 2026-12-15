use hickory_resolver::{
    config::{ResolverConfig, GOOGLE},
    net::runtime::TokioRuntimeProvider,
    proto::rr::RecordType,
    TokioResolver,
};
use publicsuffix::Psl;
use serde::{Deserialize, Serialize};
use std::{net::IpAddr, time::Duration};
use whois_rust::{WhoIs, WhoIsLookupOptions, WhoIsServerValue};

// ─── Domain Conversion ──────────────────────────────────────────────────────

/// Algorithm for international domain name conversion.
#[derive(Serialize, Deserialize, Clone, Debug, Default, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum ConversionAlgorithm {
    #[default]
    None,
    Punycode,
    #[serde(rename = "uts46")]
    Uts46,
    Ascii,
}

/// Settings controlling domain conversion and PSL cleaning.
#[derive(Serialize, Deserialize, Clone, Debug, Default)]
pub struct ConversionSettings {
    pub enabled: bool,
    pub algorithm: ConversionAlgorithm,
}

/// Convert an international domain name according to the chosen algorithm.
pub fn convert_domain(domain: &str, algorithm: &ConversionAlgorithm) -> String {
    match algorithm {
        ConversionAlgorithm::Punycode | ConversionAlgorithm::Uts46 => {
            // The `idna` crate implements UTS#46 processing which covers
            // punycode encoding as part of the standard pipeline.
            match idna::domain_to_ascii(domain) {
                Ok(ascii) => ascii,
                Err(_) => domain.to_string(),
            }
        }
        ConversionAlgorithm::Ascii => domain.chars().filter(|c| c.is_ascii()).collect(),
        ConversionAlgorithm::None => domain.to_string(),
    }
}

/// Clean a domain via the Public Suffix List — extract the registrable
/// domain (eTLD+1) and strip any leading wildcards.
pub fn psl_clean(domain: &str) -> String {
    // publicsuffix crate: parse the domain and extract the registrable part.
    let list = publicsuffix::List::new();
    match list.domain(domain.as_bytes()) {
        Some(parsed) => {
            let result = std::str::from_utf8(parsed.as_bytes())
                .unwrap_or(domain)
                .to_string();
            result.replace("*.", "")
        }
        None => domain.to_string(),
    }
}

// ─── WHOIS Lookup Options ────────────────────────────────────────────────────

/// Settings for randomising WHOIS lookup parameters (follow depth, timeout,
/// time between queries).
#[derive(Serialize, Deserialize, Clone, Debug, Default)]
pub struct RandomizeSettings {
    pub randomize: bool,
    pub minimum: Option<u64>,
    pub maximum: Option<u64>,
    #[serde(rename = "minimumDepth")]
    pub minimum_depth: Option<u64>,
    #[serde(rename = "maximumDepth")]
    pub maximum_depth: Option<u64>,
}

/// General WHOIS lookup settings.
#[derive(Serialize, Deserialize, Clone, Debug, Default)]
pub struct LookupGeneralSettings {
    pub server: Option<String>,
    pub follow: Option<u64>,
    pub timeout: Option<u64>,
    pub verbose: Option<bool>,
    pub psl: Option<bool>,
    #[serde(rename = "timeBetween")]
    pub time_between: Option<u64>,
}

/// Combined lookup settings passed from the frontend.
#[derive(Serialize, Deserialize, Clone, Debug, Default)]
pub struct LookupSettings {
    #[serde(default)]
    pub general: LookupGeneralSettings,
    #[serde(default)]
    pub conversion: ConversionSettings,
    #[serde(rename = "randomizeFollow", default)]
    pub randomize_follow: RandomizeSettings,
    #[serde(rename = "randomizeTimeout", default)]
    pub randomize_timeout: RandomizeSettings,
    #[serde(rename = "randomizeTimeBetween", default)]
    pub randomize_time_between: RandomizeSettings,
}

/// Compute the effective follow depth, possibly randomised.
pub fn get_follow(settings: &LookupSettings) -> u64 {
    let rf = &settings.randomize_follow;
    if rf.randomize {
        let min = rf.minimum_depth.unwrap_or(0);
        let max = rf.maximum_depth.unwrap_or(2);
        if max > min {
            rand::random_range(min..=max)
        } else {
            min
        }
    } else {
        settings.general.follow.unwrap_or(0)
    }
}

/// Compute the effective timeout, possibly randomised.
pub fn get_timeout(settings: &LookupSettings) -> u64 {
    let rt = &settings.randomize_timeout;
    if rt.randomize {
        let min = rt.minimum.unwrap_or(5000);
        let max = rt.maximum.unwrap_or(30000);
        if max > min {
            rand::random_range(min..=max)
        } else {
            min
        }
    } else {
        settings.general.timeout.unwrap_or(10000)
    }
}

/// Compute the effective time between queries, possibly randomised.
pub fn get_time_between(settings: &LookupSettings) -> u64 {
    let rtb = &settings.randomize_time_between;
    if rtb.randomize {
        let min = rtb.minimum.unwrap_or(0);
        let max = rtb.maximum.unwrap_or(1000);
        if max > min {
            rand::random_range(min..=max)
        } else {
            min
        }
    } else {
        settings.general.time_between.unwrap_or(0)
    }
}

// ─── Core Lookup Functions ───────────────────────────────────────────────────

/// Prepare a domain for lookup: optionally convert IDN and clean via PSL.
pub fn prepare_domain(domain: &str, settings: &LookupSettings) -> String {
    let mut d = domain.to_string();
    if settings.conversion.enabled {
        d = convert_domain(&d, &settings.conversion.algorithm);
    }
    if settings.general.psl.unwrap_or(false) {
        d = psl_clean(&d);
    }
    d
}

const IANA_WHOIS: &str = "whois.iana.org";

/// Perform a WHOIS lookup for the given domain with a configurable timeout.
pub async fn perform_lookup(domain: &str, timeout_ms: u64) -> Result<String, String> {
    lookup_whois(domain, None, 0, timeout_ms, IANA_WHOIS).await
}

/// Perform a WHOIS lookup with full settings support.
pub async fn perform_lookup_with_settings(
    domain: &str,
    settings: &LookupSettings,
) -> Result<String, String> {
    lookup_whois(
        &prepare_domain(domain, settings),
        settings.general.server.as_deref(),
        get_follow(settings),
        get_timeout(settings),
        IANA_WHOIS,
    )
    .await
}

async fn lookup_whois(
    domain: &str,
    server: Option<&str>,
    follow: u64,
    timeout_ms: u64,
    bootstrap: &str,
) -> Result<String, String> {
    let domain = domain.trim().trim_end_matches('.');
    let whois = WhoIs::from_host(bootstrap).map_err(|error| error.to_string())?;
    let mut options = WhoIsLookupOptions::from_str(domain).map_err(|error| error.to_string())?;
    let timeout = Some(Duration::from_millis(timeout_ms));
    options.timeout = timeout;
    options.follow = u16::try_from(follow).map_err(|_| "WHOIS referral depth is too large")?;

    if let Some(server) = server.map(str::trim).filter(|server| !server.is_empty()) {
        options.server = Some(WhoIsServerValue::from_string(server).map_err(|e| e.to_string())?);
    } else {
        // IANA identifies the initial registry. This routing step is separate from
        // following optional registrar referrals in the registry's response.
        let registry_key = if domain.parse::<IpAddr>().is_ok() {
            domain.to_owned()
        } else {
            let ascii = idna::domain_to_ascii(domain).map_err(|e| e.to_string())?;
            ascii.rsplit('.').next().unwrap_or(&ascii).to_ascii_lowercase()
        };
        let mut discovery =
            WhoIsLookupOptions::from_string(registry_key).map_err(|e| e.to_string())?;
        discovery.server =
            Some(WhoIsServerValue::from_string(bootstrap).map_err(|e| e.to_string())?);
        discovery.timeout = timeout;
        discovery.follow = 0;
        let response = whois.lookup_async(discovery).await.map_err(|e| e.to_string())?;
        let registry = ["refer", "whois"]
            .into_iter()
            .find_map(|field| {
                response
                    .lines()
                    .filter_map(|line| line.split_once(':'))
                    .filter(|(name, _)| name.trim().eq_ignore_ascii_case(field))
                    .find_map(|(_, value)| value.split_whitespace().next())
            })
            .ok_or("IANA did not list a WHOIS server for this target; try RDAP.")?;
        options.server = Some(WhoIsServerValue::from_string(registry).map_err(|e| e.to_string())?);
    }

    whois.lookup_async(options).await.map_err(|error| error.to_string())
}

/// Check if a domain has NS records via DNS resolution.
pub async fn dns_lookup(domain: &str) -> Result<bool, String> {
    let resolver = TokioResolver::builder_with_config(
        ResolverConfig::udp_and_tcp(&GOOGLE),
        TokioRuntimeProvider::default(),
    )
    .build()
    .map_err(|error| error.to_string())?;

    dns_has_ns(resolver.ns_lookup(domain).await)
}

fn dns_has_ns(
    result: Result<hickory_resolver::lookup::Lookup, hickory_resolver::net::NetError>,
) -> Result<bool, String> {
    use hickory_resolver::net::{DnsError, NetError, NoRecords};
    use hickory_resolver::proto::op::ResponseCode;

    match result {
        Ok(ns) => Ok(ns
            .answers()
            .iter()
            .any(|record| record.record_type() == RecordType::NS)),
        Err(NetError::Dns(DnsError::NoRecordsFound(NoRecords {
            response_code: ResponseCode::NXDomain | ResponseCode::NoError,
            ..
        }))) => Ok(false),
        Err(error) => Err(format!("DNS lookup failed: {error}")),
    }
}

/// Query the RDAP service for domain registration data.
pub async fn rdap_lookup(domain: &str) -> Result<String, String> {
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(10))
        .build()
        .map_err(|error| error.to_string())?;
    let url = format!("https://rdap.org/domain/{}", domain);
    rdap_response(client.get(url)).await
}

async fn rdap_response(request: reqwest::RequestBuilder) -> Result<String, String> {
    let res = request.send().await.map_err(|e| e.to_string())?;
    if !res.status().is_success() {
        return Err(format!("RDAP lookup failed: HTTP {}", res.status()));
    }
    res.text().await.map_err(|e| e.to_string())
}

// ─── Tests ───────────────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;
    use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader};
    use tokio::net::TcpListener;

    #[test]
    fn dns_negative_answers_are_not_transport_failures() {
        use hickory_resolver::net::{DnsError, NetError, NoRecords};
        use hickory_resolver::proto::op::{Query, ResponseCode};
        use hickory_resolver::proto::rr::Name;

        let query = Query::query(Name::from_ascii("example.com.").unwrap(), RecordType::NS);
        for code in [ResponseCode::NXDomain, ResponseCode::NoError] {
            let error = DnsError::NoRecordsFound(NoRecords::new(query.clone(), code)).into();
            assert_eq!(dns_has_ns(Err(error)), Ok(false));
        }
        let refused = DnsError::ResponseCode(ResponseCode::Refused).into();
        assert!(dns_has_ns(Err(refused)).is_err());
        assert!(dns_has_ns(Err(NetError::Timeout)).is_err());
    }

    #[tokio::test]
    async fn rdap_rejects_http_errors_instead_of_returning_the_error_body() {
        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let address = listener.local_addr().unwrap();
        let server = tokio::spawn(async move {
            let (socket, _) = listener.accept().await.unwrap();
            let mut socket = BufReader::new(socket);
            loop {
                let mut line = String::new();
                assert_ne!(socket.read_line(&mut line).await.unwrap(), 0);
                if line == "\r\n" {
                    break;
                }
            }
            socket
                .get_mut()
                .write_all(b"HTTP/1.1 429 Too Many Requests\r\nContent-Length: 4\r\nConnection: close\r\n\r\nslow")
                .await
                .unwrap();
        });
        let client = reqwest::Client::builder()
            .no_proxy()
            .timeout(Duration::from_secs(5))
            .build()
            .unwrap();
        let result = rdap_response(client.get(format!("http://{address}/domain/example.com"))).await;
        assert!(result.unwrap_err().contains("HTTP 429"));
        server.await.unwrap();
    }

    async fn serve_once(query: &'static str, response: String) -> String {
        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let address = listener.local_addr().unwrap().to_string();
        tokio::spawn(async move {
            let (socket, _) = listener.accept().await.unwrap();
            let mut socket = BufReader::new(socket);
            let mut line = String::new();
            socket.read_line(&mut line).await.unwrap();
            assert_eq!(line, query);
            socket.get_mut().write_all(response.as_bytes()).await.unwrap();
        });
        address
    }

    #[tokio::test]
    async fn whois_defaults_query_the_registry_even_without_registrar_follow() {
        let body = "Domain Name: EXAMPLE.COM\r\n";
        let registry = serve_once("example.com\r\n", body.into()).await;
        let iana = serve_once("com\r\n", format!("whois: {registry}\r\n")).await;
        assert_eq!(
            lookup_whois("example.com", None, 0, 1000, &iana).await.unwrap(),
            body
        );
    }

    #[tokio::test]
    async fn whois_custom_server_bypasses_iana_and_honors_settings() {
        let body = "Domain Name: EXAMPLE.NET\r\n";
        let server = serve_once("example.net\r\n", body.into()).await;
        let settings = LookupSettings {
            general: LookupGeneralSettings {
                server: Some(server),
                follow: Some(0),
                timeout: Some(1000),
                ..Default::default()
            },
            ..Default::default()
        };
        assert_eq!(
            perform_lookup_with_settings("example.net", &settings).await.unwrap(),
            body
        );
    }

    // ── Domain conversion ────────────────────────────────────────────────

    #[test]
    fn test_convert_domain_ascii() {
        assert_eq!(
            convert_domain("héllo.com", &ConversionAlgorithm::Ascii),
            "hllo.com"
        );
    }

    #[test]
    fn test_convert_domain_none() {
        assert_eq!(
            convert_domain("héllo.com", &ConversionAlgorithm::None),
            "héllo.com"
        );
    }

    #[test]
    fn test_convert_domain_punycode() {
        let result = convert_domain("münchen.de", &ConversionAlgorithm::Punycode);
        assert!(
            result.contains("xn--"),
            "Expected punycode output, got: {}",
            result
        );
    }

    #[test]
    fn test_convert_domain_uts46() {
        let result = convert_domain("münchen.de", &ConversionAlgorithm::Uts46);
        assert!(
            result.contains("xn--"),
            "Expected UTS46 output, got: {}",
            result
        );
    }

    #[test]
    fn test_convert_domain_pure_ascii_passthrough() {
        assert_eq!(
            convert_domain("example.com", &ConversionAlgorithm::Punycode),
            "example.com"
        );
    }

    // ── Lookup settings ──────────────────────────────────────────────────

    #[test]
    fn test_get_follow_default() {
        let settings = LookupSettings::default();
        assert_eq!(get_follow(&settings), 0);
    }

    #[test]
    fn test_get_follow_static() {
        let settings = LookupSettings {
            general: LookupGeneralSettings {
                follow: Some(5),
                ..Default::default()
            },
            ..Default::default()
        };
        assert_eq!(get_follow(&settings), 5);
    }

    #[test]
    fn test_get_follow_random_in_range() {
        let settings = LookupSettings {
            randomize_follow: RandomizeSettings {
                randomize: true,
                minimum_depth: Some(1),
                maximum_depth: Some(3),
                ..Default::default()
            },
            ..Default::default()
        };
        let f = get_follow(&settings);
        assert!(f >= 1 && f <= 3);
    }

    #[test]
    fn test_get_timeout_default() {
        let settings = LookupSettings::default();
        assert_eq!(get_timeout(&settings), 10000);
    }

    #[test]
    fn test_get_time_between_default() {
        let settings = LookupSettings::default();
        assert_eq!(get_time_between(&settings), 0);
    }

    // ── prepare_domain ───────────────────────────────────────────────────

    #[test]
    fn test_prepare_domain_no_conversion() {
        let settings = LookupSettings::default();
        assert_eq!(prepare_domain("example.com", &settings), "example.com");
    }

    #[test]
    fn test_prepare_domain_with_conversion() {
        let settings = LookupSettings {
            conversion: ConversionSettings {
                enabled: true,
                algorithm: ConversionAlgorithm::Ascii,
            },
            ..Default::default()
        };
        assert_eq!(prepare_domain("héllo.com", &settings), "hllo.com");
    }
}
