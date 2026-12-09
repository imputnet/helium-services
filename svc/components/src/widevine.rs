//! google's widevine cdm, only for browsers that asked their user first.
//! answers point at google's urls: the cdm's codec licenses only cover
//! downloads from google.

use crate::BoxError;
use crate::google::{CHROMIUM_VERSION, MAX_RESPONSE, UPDATE};
use crate::provider::{get, read};
use omaha_protocol::{
    App, AppId, AppResponse, AppStatus, AttributeName, Client, Operation, Outcome, Platform,
    Protocol, Request, Response, Sha256, UpdateCheckResponse, Version, v4,
};
use omaha_server::index::{self, File, Release};
use omaha_server::{BoxFuture, Check, Source};
use std::collections::HashMap;
use std::sync::{Arc, PoisonError, RwLock};
use std::time::Duration;

const APP_ID: &str = "oimompecagnajdejgnnjijobebaeigek";
const CONSENT: &str = "_consent";
pub(crate) const REFRESH: Duration = Duration::from_secs(3600);

/// `@os`, `arch`, `os.platform` and `os.arch`, as chromium sends them.
const TARGETS: [(&str, &str, &str, &str); 6] = [
    ("mac", "arm64", "Mac OS X", "arm64"),
    ("mac", "x64", "Mac OS X", "x86_64"),
    ("win", "x64", "Windows", "x86_64"),
    ("win", "arm64", "Windows", "arm64"),
    ("linux", "x64", "Linux", "x86_64"),
    ("linux", "arm64", "Linux", "arm64"),
];

#[derive(Clone, Debug, PartialEq, Eq)]
struct Offer {
    version: Version,
    sha256: Sha256,
    size: u64,
    urls: Vec<String>,
}

pub struct Widevine {
    url: String,
    chromium_version: String,
    offers: RwLock<HashMap<(&'static str, &'static str), Offer>>,
}

pub(crate) fn appid() -> Result<AppId, BoxError> {
    AppId::new(APP_ID).ok_or_else(|| "invalid widevine app id".into())
}

impl Widevine {
    pub fn new(url: String, chromium_version: String) -> Self {
        Widevine {
            url,
            chromium_version,
            offers: RwLock::default(),
        }
    }

    pub(crate) async fn refresh(&self, http: &reqwest::Client) -> Result<(), BoxError> {
        let version = get(http, &self.chromium_version, MAX_RESPONSE).await?;
        let version: Version = String::from_utf8(version)?.trim().parse()?;
        let mut answered = 0;

        for (os, arch, platform, cpu) in TARGETS {
            match self.ask(http, &version, os, arch, platform, cpu).await {
                Ok(offer) => {
                    self.offers
                        .write()
                        .unwrap_or_else(PoisonError::into_inner)
                        .insert((os, arch), offer);
                    answered += 1;
                }
                Err(e) => eprintln!("widevine: {os}-{arch}: {e}"),
            }
        }

        if answered == 0 {
            return Err("no update for any platform".into());
        }

        Ok(())
    }

    async fn ask(
        &self,
        http: &reqwest::Client,
        version: &Version,
        os: &str,
        arch: &str,
        platform: &str,
        cpu: &str,
    ) -> Result<Offer, BoxError> {
        let appid = appid()?;
        let mut app = App::new(appid.clone());
        app.version = "0.0.0.0".parse().ok();
        app.updatecheck = Some(Default::default());
        let request = Request {
            protocol: Protocol::V4,
            client: Client {
                updater: Some("chrome".into()),
                prodversion: Some(version.clone()),
                updaterversion: Some(version.clone()),
                os: Some(os.into()),
                arch: Some(arch.into()),
                platform: Some(Platform {
                    platform: Some(platform.into()),
                    arch: Some(cpu.into()),
                    ..Platform::default()
                }),
                acceptformat: vec!["crx3".into(), "download".into(), "run".into()],
                ..Client::default()
            },
            apps: vec![app],
        };
        let request = http
            .post(&self.url)
            .header(http::header::CONTENT_TYPE, "application/json")
            .body(v4::encode_request(&request, None)?);
        let response = read(request, &self.url, MAX_RESPONSE).await?;
        offer(&v4::decode_response(&response)?.response, &appid)
    }

    fn answer(&self, check: &Check<'_>, app: &App) -> AppResponse {
        let consented = AttributeName::new(CONSENT)
            .and_then(|name| app.attributes.get(&name))
            .is_some_and(|value| value == "1");

        if !consented {
            return AppResponse::new(app.appid.clone(), AppStatus::UnknownApplication);
        }

        let offers = self.offers.read().unwrap_or_else(PoisonError::into_inner);
        let releases: Vec<Release> = offers
            .iter()
            .filter_map(|((os, arch), offer)| {
                let mut release = Release::new(
                    offer.version.clone(),
                    File {
                        path: offer.urls.first()?.clone(),
                        sha256: offer.sha256,
                        size: offer.size,
                    },
                );
                release.requires.os = vec![(*os).into()];
                release.requires.arch = vec![(*arch).into()];
                Some(release)
            })
            .collect();
        let mut answer = index::answer(
            &releases,
            check.protocol,
            check.client,
            app,
            &[String::new()],
        );

        // all of google's urls, not just the first
        if let Some(UpdateCheckResponse {
            outcome: Outcome::Update { pipelines, .. },
            ..
        }) = &mut answer.updatecheck
        {
            for operation in pipelines.iter_mut().flat_map(|p| p.operations.iter_mut()) {
                if let Operation::Download { out, urls, .. } = operation
                    && let Some(offer) = offers.values().find(|o| o.sha256 == *out)
                {
                    urls.clone_from(&offer.urls);
                }
            }
        }

        answer
    }
}

fn offer(response: &Response, appid: &AppId) -> Result<Offer, BoxError> {
    let Some(Outcome::Update {
        nextversion,
        pipelines,
    }) = response
        .apps
        .iter()
        .find(|a| a.appid == *appid)
        .and_then(|a| a.updatecheck.as_ref())
        .map(|u| &u.outcome)
    else {
        return Err("no update".into());
    };
    let (urls, sha256, size) = pipelines
        .iter()
        .find_map(|p| p.full_crx())
        .ok_or("no full crx")?;
    let urls: Vec<String> = urls
        .iter()
        .filter(|u| u.starts_with("https://"))
        .cloned()
        .collect();

    if urls.is_empty() {
        return Err("no https url".into());
    }

    Ok(Offer {
        version: nextversion.clone(),
        sha256: *sha256,
        size,
        urls,
    })
}

impl Default for Widevine {
    fn default() -> Self {
        Widevine::new(UPDATE.into(), CHROMIUM_VERSION.into())
    }
}

pub(crate) struct Answers(pub Arc<Widevine>);

impl Source for Answers {
    fn check<'a>(&'a self, check: Check<'a>) -> BoxFuture<'a, Vec<AppResponse>> {
        Box::pin(async move {
            check
                .apps
                .iter()
                .map(|app| self.0.answer(&check, app))
                .collect()
        })
    }
}
