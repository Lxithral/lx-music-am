//! Song downloads: files named "歌手 - 歌名", tagged with cover art and lyrics, in
//! one folder that is part of the local library.

use crate::{audiocache, local, Service, Store};
use lx_core::{anyhow, bail, MusicInfo, Result};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};

const DIR_KEY: &str = "downloadDir";
const PARALLEL: usize = 2;
/// Finished tasks beyond this are dropped from the list, oldest first.
const MAX_TASKS: usize = 2000;

/// A song to download, with other platforms' copies to turn to if it fails.
#[derive(Clone, Deserialize)]
pub struct Want {
    #[serde(flatten)]
    pub info: MusicInfo,
    #[serde(default)]
    pub alts: Option<Vec<MusicInfo>>,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Task {
    /// The song's id.
    pub id: String,
    pub name: String,
    pub singer: String,
    pub source: String,
    pub pic: Option<String>,
    /// "queued" | "running" | "done" | "error"
    pub state: &'static str,
    pub done: u64,
    pub total: Option<u64>,
    pub path: Option<String>,
    pub quality: Option<String>,
    /// The file was already there.
    pub existed: bool,
    pub error: Option<String>,
    /// Why tags were not written (the audio itself is fine).
    pub tag_error: Option<String>,
}

struct Saved {
    path: PathBuf,
    quality: Option<String>,
    existed: bool,
    tag_error: Option<String>,
}

pub struct Downloads {
    tasks: Arc<Mutex<Vec<Task>>>,
    slots: Arc<tokio::sync::Semaphore>,
}

fn update(tasks: &Mutex<Vec<Task>>, id: &str, f: impl FnOnce(&mut Task)) -> bool {
    let mut tasks = tasks.lock().unwrap();
    let t = tasks.iter_mut().find(|t| t.id == id);
    let found = t.is_some();
    if let Some(t) = t {
        f(t);
    }
    found
}

fn default_dir(data_dir: &Path) -> PathBuf {
    match std::env::var_os("HOME").or_else(|| std::env::var_os("USERPROFILE")) {
        Some(home) => PathBuf::from(home).join("Music").join("LX Music AM").join("下载"),
        None => data_dir.join("downloads"),
    }
}

impl Downloads {
    pub fn new() -> Self {
        Self { tasks: Default::default(), slots: Arc::new(tokio::sync::Semaphore::new(PARALLEL)) }
    }

    pub fn dir(&self, store: &Store, data_dir: &Path) -> PathBuf {
        store
            .get(DIR_KEY)
            .ok()
            .and_then(|v| v.as_str().map(PathBuf::from))
            .filter(|p| !p.as_os_str().is_empty())
            .unwrap_or_else(|| default_dir(data_dir))
    }

    pub fn set_dir(&self, store: &Store, dir: &str) -> Result<()> {
        store.set(DIR_KEY, &Value::from(dir))
    }

    pub fn tasks(&self) -> Vec<Task> {
        self.tasks.lock().unwrap().clone()
    }

    /// Drops finished and failed tasks from the list.
    pub fn clear(&self) {
        self.tasks.lock().unwrap().retain(|t| matches!(t.state, "queued" | "running"));
    }

    /// Drops the tasks that have not started.
    pub fn cancel_queued(&self) {
        self.tasks.lock().unwrap().retain(|t| t.state != "queued");
    }

    /// Queues songs. One already queued or running is left alone; a finished one
    /// runs again (and finds its file, unless it was deleted).
    pub fn start(&self, svc: &Arc<Service>, songs: Vec<Want>, quality: &str, dir: PathBuf) {
        for want in songs {
            if want.info.source == "local" {
                continue;
            }
            let id = want.info.id.clone();
            {
                let mut tasks = self.tasks.lock().unwrap();
                if tasks.iter().any(|t| t.id == id && matches!(t.state, "queued" | "running")) {
                    continue;
                }
                tasks.retain(|t| t.id != id);
                if tasks.len() >= MAX_TASKS {
                    if let Some(i) = tasks.iter().position(|t| matches!(t.state, "done" | "error")) {
                        tasks.remove(i);
                    }
                }
                tasks.push(Task {
                    id: id.clone(),
                    name: want.info.name.clone(),
                    singer: want.info.singer.clone(),
                    source: want.info.source.clone(),
                    pic: want.info.meta.pic_url.clone(),
                    state: "queued",
                    done: 0,
                    total: None,
                    path: None,
                    quality: None,
                    existed: false,
                    error: None,
                    tag_error: None,
                });
            }
            let (svc, tasks, slots) = (svc.clone(), self.tasks.clone(), self.slots.clone());
            let (quality, dir) = (quality.to_string(), dir.clone());
            tokio::spawn(async move {
                let _slot = slots.acquire_owned().await;
                // Gone from the list: cancelled while it waited.
                if !update(&tasks, &id, |t| t.state = "running") {
                    return;
                }
                let r = save(&svc, &want, &quality, &dir, |done, total| {
                    update(&tasks, &id, |t| {
                        t.done = done;
                        t.total = total;
                    });
                })
                .await;
                update(&tasks, &id, |t| match r {
                    Ok(s) => {
                        t.state = "done";
                        t.path = Some(s.path.to_string_lossy().into_owned());
                        t.quality = s.quality;
                        t.existed = s.existed;
                        t.tag_error = s.tag_error;
                    }
                    Err(e) => {
                        t.state = "error";
                        t.error = Some(format!("{e:#}"));
                    }
                });
            });
        }
    }
}

/// "歌手 - 歌名", safe as a file name everywhere and at most 180 bytes.
fn file_base(song: &MusicInfo) -> String {
    let clean = |s: &str| {
        let s: String = s.chars().map(|c| if c.is_control() || r#"/\:*?"<>|"#.contains(c) { ' ' } else { c }).collect();
        s.split_whitespace().collect::<Vec<_>>().join(" ")
    };
    let (singer, name) = (clean(&song.singer), clean(&song.name));
    let mut base = if singer.is_empty() { name } else { format!("{singer} - {name}") };
    while base.len() > 180 {
        base.pop();
    }
    let base = base.trim_matches(['.', ' ']).to_string();
    if base.is_empty() {
        song.id.clone()
    } else {
        base
    }
}

/// The song's file from an earlier download. When lossless is asked for, only a
/// lossless file counts, so an MP3 can be followed by a FLAC.
fn existing(dir: &Path, base: &str, lossless: bool) -> Option<PathBuf> {
    let exts: &[&str] = if lossless { &["flac"] } else { &["mp3", "m4a", "aac", "ogg", "flac", "wav"] };
    exts.iter().map(|e| dir.join(format!("{base}.{e}"))).find(|p| p.is_file())
}

fn ext_for(mime: &str, path: &Path) -> &'static str {
    match mime {
        "audio/flac" => "flac",
        "audio/mp4" => "m4a",
        "audio/ogg" => "ogg",
        "audio/wav" => "wav",
        _ => {
            // Raw AAC (ADTS) has the same sync bits as MP3, but layer 0.
            use std::io::Read;
            let mut b = [0u8; 2];
            let read = std::fs::File::open(path).and_then(|mut f| f.read_exact(&mut b)).is_ok();
            if read && b[0] == 0xFF && b[1] & 0xF6 == 0xF0 {
                "aac"
            } else {
                "mp3"
            }
        }
    }
}

async fn save(svc: &Arc<Service>, want: &Want, quality: &str, dir: &Path, progress: impl Fn(u64, Option<u64>)) -> Result<Saved> {
    let song = &want.info;
    let base = file_base(song);
    let done = |path: PathBuf| Saved { path, quality: None, existed: true, tag_error: None };
    if let Some(p) = existing(dir, &base, quality.starts_with("flac")) {
        return Ok(done(p));
    }
    let tmp = dir.join(format!(".{}.part", lx_core::util::md5_hex(&song.id)));
    let (mime, quality) = match get_audio(svc, want, quality, &tmp, progress).await {
        Ok(r) => r,
        Err(e) => {
            let _ = tokio::fs::remove_file(&tmp).await;
            return Err(e);
        }
    };
    let dest = dir.join(format!("{base}.{}", ext_for(&mime, &tmp)));
    if dest.is_file() {
        let _ = tokio::fs::remove_file(&tmp).await;
        return Ok(done(dest));
    }

    // Cover and lyrics are extras: a song without them is still a song.
    let (cover, lyric) = tokio::join!(svc.cover_bytes(song), svc.lyric(song));
    let lyric = lyric.map(|l| l.lyric).unwrap_or_default();
    let tag_error = {
        let (tmp, song) = (tmp.clone(), song.clone());
        tokio::task::spawn_blocking(move || local::tag_download(&tmp, &song, cover.ok().flatten(), &lyric)).await?.err()
    };
    if let Err(e) = tokio::fs::rename(&tmp, &dest).await {
        let _ = tokio::fs::remove_file(&tmp).await;
        bail!("存不了文件 {}：{e}", dest.display());
    }
    Ok(Saved { path: dest, quality: Some(quality), existed: false, tag_error: tag_error.map(|e| format!("{e:#}")) })
}

/// Puts the song's audio into `tmp`: from the play cache when it holds this
/// quality, else online from the song and then its other copies, else the cache
/// in whatever quality it has. Returns (type, quality).
async fn get_audio(svc: &Service, want: &Want, quality: &str, tmp: &Path, progress: impl Fn(u64, Option<u64>)) -> Result<(String, String)> {
    let copies = || std::iter::once(&want.info).chain(want.alts.iter().flatten());
    let cached = |exact: bool| copies().filter_map(|c| svc.audio.lookup(&c.id, quality)).find(|h| !exact || h.quality == quality);
    if let Some(h) = cached(true) {
        tokio::fs::copy(&h.path, tmp).await.map_err(|e| anyhow!("写不了下载文件夹：{e}"))?;
        return Ok((h.mime, h.quality));
    }
    let mut first_err = None;
    for c in copies() {
        let r = async {
            let (_, p) = svc.resolve(c, quality, true).await?;
            if !audiocache::cacheable_url(&p.url) {
                bail!("这个源给的是流媒体链接，不能下载");
            }
            let (mime, _) = audiocache::fetch(&p.url, tmp, &progress).await?;
            Ok::<_, lx_core::Error>((mime.to_string(), p.quality))
        };
        match r.await {
            Ok(got) => return Ok(got),
            Err(e) => first_err = first_err.or(Some(e)),
        }
    }
    if let Some(h) = cached(false) {
        tokio::fs::copy(&h.path, tmp).await.map_err(|e| anyhow!("写不了下载文件夹：{e}"))?;
        return Ok((h.mime, h.quality));
    }
    Err(first_err.unwrap_or_else(|| anyhow!("没有可下载的版本")))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn names() {
        let song = |singer: &str, name: &str| MusicInfo::online("tx", "1", name, singer);
        assert_eq!(file_base(&song("AC/DC", "What: Next?")), "AC DC - What Next");
        assert_eq!(file_base(&song("", "晴天")), "晴天");
        assert_eq!(file_base(&song("", "...")), "tx_1");
        let long = file_base(&song("歌手", &"长".repeat(200)));
        assert!(long.len() <= 180 && long.starts_with("歌手 - 长"));
    }

    #[test]
    fn an_mp3_does_not_stand_in_for_lossless() {
        let dir = std::env::temp_dir().join(format!("lx-dl-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        std::fs::write(dir.join("a - b.mp3"), b"x").unwrap();
        assert!(existing(&dir, "a - b", false).is_some());
        assert!(existing(&dir, "a - b", true).is_none());
        let _ = std::fs::remove_dir_all(&dir);
    }
}
