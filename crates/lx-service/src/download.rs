//! Downloads resolved audio to disk, with progress the UI can poll.
//!
//! The player resolves links through the custom sources; a download does the
//! same without touching the audio cache, then streams the response body to
//! `~/Music/LX Music AM/下载` (or the folder the user picked).

use crate::{audiocache, local, Service};
use lx_core::{anyhow, bail, MusicInfo, Result};
use serde::Deserialize;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicU64, AtomicUsize, Ordering};
use std::sync::{Arc, Mutex};

/// What the UI sends: mirrors the download settings.
#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Options {
    pub dir: String,
    pub file_name: String,
    pub quality: String,
    pub parallel: u32,
    pub skip_existing: bool,
    pub use_other_source: bool,
    pub save_lyric: bool,
    pub embed_pic: bool,
    pub embed_lyric: bool,
    /// Sub-folder inside the download directory (e.g. a playlist name).
    pub folder: String,
}

impl Default for Options {
    fn default() -> Self {
        Self {
            dir: String::new(),
            file_name: "name-singer".into(),
            quality: "320k".into(),
            parallel: 2,
            skip_existing: true,
            use_other_source: true,
            save_lyric: true,
            embed_pic: true,
            embed_lyric: true,
            folder: String::new(),
        }
    }
}

impl Options {
    fn normalized(mut self) -> Self {
        if !matches!(self.quality.as_str(), "128k" | "320k" | "flac" | "flac24bit") {
            self.quality = "320k".into();
        }
        if !matches!(self.file_name.as_str(), "name-singer" | "singer-name" | "name") {
            self.file_name = "name-singer".into();
        }
        self.parallel = self.parallel.clamp(1, 6);
        if self.folder.trim().is_empty() {
            self.folder = String::new();
        } else {
            self.folder = self
                .folder
                .chars()
                .map(|c| if r#"<>:"/\|?*"#.contains(c) || c.is_control() { '_' } else { c })
                .collect();
        }
        self
    }
}

#[derive(Clone, serde::Serialize)]
pub struct Task {
    pub id: u64,
    pub name: String,
    pub singer: String,
    pub source: String,
    pub pic: String,
    pub quality: String,
    /// waiting / running / done / error / skipped
    pub state: String,
    pub path: String,
    pub error: String,
    pub done: u64,
    pub total: u64,
}

struct Job {
    task: Mutex<Task>,
    info: MusicInfo,
    cancelled: AtomicBool,
}

impl Job {
    fn update(&self, f: impl FnOnce(&mut Task)) {
        if let Ok(mut t) = self.task.lock() {
            f(&mut t);
        }
    }
}

pub struct Manager {
    jobs: Mutex<Vec<Arc<Job>>>,
    seq: AtomicU64,
}

impl Manager {
    pub fn new() -> Self {
        Self { jobs: Mutex::new(Vec::new()), seq: AtomicU64::new(1) }
    }

    pub fn list(&self) -> Vec<Task> {
        self.jobs.lock().unwrap().iter().map(|j| j.task.lock().unwrap().clone()).collect()
    }

    /// Drops everything that is not still waiting or running.
    pub fn clear(&self) -> Vec<Task> {
        self.jobs.lock().unwrap().retain(|j| {
            let t = j.task.lock().unwrap();
            t.state == "waiting" || t.state == "running"
        });
        self.list()
    }

    /// Drops what has not started yet; running downloads finish.
    pub fn cancel_waiting(&self) -> Vec<Task> {
        self.jobs.lock().unwrap().retain(|j| {
            let t = j.task.lock().unwrap();
            if t.state == "waiting" {
                j.cancelled.store(true, Ordering::Relaxed);
                false
            } else {
                true
            }
        });
        self.list()
    }

    pub fn enqueue(self: &Arc<Self>, svc: Arc<Service>, songs: Vec<MusicInfo>, opts: Options) -> (usize, usize) {
        let opts = opts.normalized();
        let mut queued = Vec::new();
        let mut skipped = 0usize;
        {
            let mut jobs = self.jobs.lock().unwrap();
            // Keep the list from growing without bound on long sessions.
            if jobs.len() > 600 {
                jobs.retain(|j| {
                    let t = j.task.lock().unwrap();
                    t.state == "waiting" || t.state == "running"
                });
            }
            for info in songs {
                if info.source == "local" {
                    skipped += 1;
                    continue;
                }
                let busy = jobs.iter().any(|j| {
                    let t = j.task.lock().unwrap();
                    (t.state == "waiting" || t.state == "running") && j.info.id == info.id
                });
                if busy {
                    skipped += 1;
                    continue;
                }
                let id = self.seq.fetch_add(1, Ordering::Relaxed);
                let task = Task {
                    id,
                    name: info.name.clone(),
                    singer: info.singer.clone(),
                    source: info.source.clone(),
                    pic: info.meta.pic_url.clone().unwrap_or_default(),
                    quality: opts.quality.clone(),
                    state: "waiting".into(),
                    path: String::new(),
                    error: String::new(),
                    done: 0,
                    total: 0,
                };
                let job = Arc::new(Job { task: Mutex::new(task), info, cancelled: AtomicBool::new(false) });
                jobs.push(Arc::clone(&job));
                queued.push(job);
            }
        }
        let count = queued.len();
        if count == 0 {
            return (0, skipped);
        }
        let cursor = Arc::new(AtomicUsize::new(0));
        let queued = Arc::new(queued);
        for _ in 0..opts.parallel {
            let svc = Arc::clone(&svc);
            let queued = Arc::clone(&queued);
            let cursor = Arc::clone(&cursor);
            let opts = opts.clone();
            tokio::spawn(async move {
                loop {
                    let i = cursor.fetch_add(1, Ordering::Relaxed);
                    let Some(job) = queued.get(i) else { break };
                    if job.cancelled.load(Ordering::Relaxed) {
                        continue;
                    }
                    run(&svc, job, &opts).await;
                }
            });
        }
        (count, skipped)
    }
}

async fn run(svc: &Arc<Service>, job: &Job, opts: &Options) {
    if job.cancelled.load(Ordering::Relaxed) {
        return;
    }
    job.update(|t| t.state = "running".into());
    match exec(svc, job, opts).await {
        Ok(state) => job.update(|t| t.state = state.into()),
        Err(e) => job.update(|t| {
            t.state = "error".into();
            t.error = format!("{e:#}");
        }),
    }
}

struct Fetched {
    song: MusicInfo,
    quality: String,
    mime: String,
    path: PathBuf,
    from_cache: bool,
}

async fn fetch_audio(svc: &Arc<Service>, info: &MusicInfo, opts: &Options, dir: &Path, job: &Job) -> Result<Fetched> {
    if let Some(h) = svc.audio.lookup(&info.id, &opts.quality).filter(|h| h.quality == opts.quality) {
        return Ok(Fetched {
            song: info.clone(),
            quality: h.quality,
            mime: h.mime,
            path: PathBuf::from(h.path),
            from_cache: true,
        });
    }

    let temp = dir.join(format!(".{}.part", lx_core::util::md5_hex(&info.id)));
    let online = async {
        let (song, url, quality) = svc.download_source(info, &opts.quality, opts.use_other_source).await?;
        if !audiocache::cacheable_url(&url) {
            bail!("这个源给的是流媒体链接，不能下载");
        }
        let (mime, total) = audiocache::fetch(&url, &temp, |done, total| {
            job.update(|t| {
                t.done = done;
                if let Some(n) = total {
                    t.total = n;
                }
            });
        })
        .await?;
        if total > 0 {
            job.update(|t| t.total = total);
        }
        Ok::<_, lx_core::Error>(Fetched {
            song,
            quality,
            mime: mime.to_string(),
            path: temp.clone(),
            from_cache: false,
        })
    }
    .await;

    match online {
        Ok(f) => Ok(f),
        Err(e) => {
            let _ = tokio::fs::remove_file(&temp).await;
            // Every online copy failed: an earlier cached quality still beats nothing.
            if let Some(h) = svc.audio.lookup(&info.id, &opts.quality) {
                return Ok(Fetched {
                    song: info.clone(),
                    quality: h.quality,
                    mime: h.mime,
                    path: PathBuf::from(h.path),
                    from_cache: true,
                });
            }
            Err(e)
        }
    }
}

async fn exec(svc: &Arc<Service>, job: &Job, opts: &Options) -> Result<&'static str> {
    let info = &job.info;
    let dir = if opts.dir.trim().is_empty() { default_dir() } else { PathBuf::from(opts.dir.trim()) };
    let dir = if opts.folder.trim().is_empty() { dir } else { dir.join(&opts.folder) };
    tokio::fs::create_dir_all(&dir).await?;

    if opts.skip_existing {
        if let Some(existing) = existing(&dir, &file_base(info, &opts.file_name), opts.quality.starts_with("flac")) {
            job.update(|t| t.path = existing.to_string_lossy().into_owned());
            return Ok("skipped");
        }
    }

    let mut fetched = fetch_audio(svc, info, opts, &dir, job).await?;
    let base = file_base(&fetched.song, &opts.file_name);
    if opts.skip_existing {
        if let Some(existing) = existing(&dir, &base, opts.quality.starts_with("flac")) {
            if !fetched.from_cache {
                let _ = tokio::fs::remove_file(&fetched.path).await;
            }
            job.update(|t| t.path = existing.to_string_lossy().into_owned());
            return Ok("skipped");
        }
    }

    if fetched.from_cache {
        let tmp = dir.join(format!(".{}.part", lx_core::util::md5_hex(&info.id)));
        tokio::fs::copy(&fetched.path, &tmp).await.map_err(|e| anyhow!("写不了下载文件夹：{e}"))?;
        fetched.path = tmp;
        fetched.from_cache = false;
    }
    let ext = ext_for(&fetched.mime, &fetched.path);
    let dest = dir.join(format!("{base}.{ext}"));
    job.update(|t| t.quality = fetched.quality.clone());

    // Cover and lyrics are best effort: the audio is already on disk.
    let lyric = if opts.save_lyric || opts.embed_lyric {
        svc.lyric_for(&fetched.song)
            .await
            .ok()
            .map(|l| l.lxlyric.as_deref().filter(|s| !s.trim().is_empty()).unwrap_or(&l.lyric).to_string())
    } else {
        None
    };
    if opts.save_lyric {
        if let Some(text) = lyric.as_deref().filter(|s| !s.trim().is_empty()) {
            let lrc_path = dir.join(format!("{base}.lrc"));
            let _ = tokio::fs::write(lrc_path, text).await;
        }
    }
    if opts.embed_pic || opts.embed_lyric {
        let pic = if opts.embed_pic { svc.cover_bytes(&fetched.song).await.ok().flatten() } else { None };
        let lrc = if opts.embed_lyric { lyric.filter(|s| !s.trim().is_empty()) } else { None };
        let (tmp, song) = (fetched.path.clone(), fetched.song.clone());
        let tag = tokio::task::spawn_blocking(move || local::tag_download(&tmp, &song, pic, lrc.as_deref().unwrap_or(""))).await;
        if let Ok(Err(e)) = tag {
            eprintln!("tag download: {e:#}");
        }
    }

    if let Err(e) = tokio::fs::rename(&fetched.path, &dest).await {
        let _ = tokio::fs::remove_file(&fetched.path).await;
        return Err(anyhow!("存不了文件 {}：{e}", dest.display()));
    }
    job.update(|t| t.path = dest.to_string_lossy().into_owned());
    Ok("done")
}

pub fn default_dir() -> PathBuf {
    local::music_root().join("下载")
}

fn file_base(info: &MusicInfo, style: &str) -> String {
    let name = clean(if info.name.trim().is_empty() { "未知歌曲" } else { &info.name });
    let singer = clean(if info.singer.trim().is_empty() { "未知歌手" } else { &info.singer });
    match style {
        "singer-name" => format!("{singer} - {name}"),
        "name" => name,
        _ => format!("{name} - {singer}"),
    }
}

/// Windows-invalid characters and the separators Unix dislikes both become `_`.
fn clean(s: &str) -> String {
    let mut out: String = s
        .chars()
        .map(|c| if r#"<>:"/\|?*"#.contains(c) || c.is_control() { '_' } else { c })
        .collect();
    out = out.trim_matches(|c: char| c == '.' || c.is_whitespace()).to_string();
    if out.len() > 150 {
        let mut cut = 0;
        for (i, c) in out.char_indices() {
            if i + c.len_utf8() > 150 {
                break;
            }
            cut = i + c.len_utf8();
        }
        if cut > 0 {
            out.truncate(cut);
        }
    }
    if out.is_empty() {
        "未知歌曲".into()
    } else {
        out
    }
}

fn existing(dir: &Path, base: &str, lossless: bool) -> Option<PathBuf> {
    let exts: Vec<&str> = if lossless { vec!["flac"] } else { local::AUDIO_EXTS.to_vec() };
    exts.iter().map(|e| dir.join(format!("{base}.{e}"))).find(|p| p.is_file())
}

fn ext_for(mime: &str, path: &Path) -> &'static str {
    match mime {
        "audio/flac" => "flac",
        "audio/mp4" => "m4a",
        "audio/ogg" => "ogg",
        "audio/wav" => "wav",
        "audio/webm" => "webm",
        "audio/mpeg" => "mp3",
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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn names() {
        let song = |singer: &str, name: &str| MusicInfo::online("tx", "1", name, singer);
        assert_eq!(file_base(&song("歌手", "歌"), "singer-name"), "歌手 - 歌");
        assert_eq!(file_base(&song("歌手", "歌"), "name-singer"), "歌 - 歌手");
        assert_eq!(file_base(&song("歌手", "歌"), "name"), "歌");
        assert_eq!(file_base(&song("", "晴天"), "singer-name"), "未知歌手 - 晴天");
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
