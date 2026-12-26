/**
 * Lightweight UI localisation.
 *
 * The templates are written in Chinese, so instead of threading a `t()` call
 * through every component we keep a Chinese → English dictionary and translate
 * rendered text nodes (plus a few attributes) after Vue commits them. Added
 * nodes are picked up through a MutationObserver, so lists and conditional
 * blocks keep translating as they render.
 *
 * Switching languages reloads the app (see Settings.vue), which keeps the DOM
 * translation one-way and avoids having to restore Chinese originals.
 */
import { settings } from '../stores/settings'

const EN: Record<string, string> = {
  全部: 'All',
  上一页: 'Previous',
  下一页: 'Next',
  上一首: 'Previous',
  下一首: 'Next',
  下一首播放: 'Play next',
  下载: 'Download',
  下载中: 'Downloading',
  '下载中…': 'Downloading…',
  下载全部歌曲: 'Download all songs',
  下载失败: 'Download failed',
  下载失败时尝试其他音源: 'Try another source when a download fails',
  下载完成: 'Completed',
  下载文件夹: 'Download folder',
  下载的音频保存在: 'Downloads are saved in',
  下载管理: 'Downloads',
  下载音质: 'Download quality',
  下载音频: 'Download audio',
  '不喜欢（下一首）': 'Dislike (skip)',
  不循环: 'No repeat',
  专辑: 'Album',
  中午好: 'Good afternoon',
  主页: 'Home',
  '主页、排行榜和歌单的默认平台': 'Default platform for Home, Charts and Playlists',
  '从 B站找音乐': 'Find music on Bilibili',
  从文件导入: 'Import from file',
  从这个歌单移除: 'Remove from this playlist',
  '会直接写进这个文件的标签，别的播放器也能看到。': 'Written into the file tags, visible in other players.',
  低性能模式: 'Low performance mode',
  侧边栏: 'Sidebar',
  保存: 'Save',
  全局快捷键: 'Global shortcuts',
  全屏: 'Fullscreen',
  全部下载: 'Download all',
  全部分类: 'All categories',
  全部添加到待播歌单: 'Add all to queue',
  播放全部: 'Play all',
  随机播放: 'Shuffle',
  关于: 'About',
  关闭: 'Close',
  '关闭到托盘，后台继续播放': 'Close to tray, keep playing',
  '关闭窗口，音乐继续播放': 'Close window, keep playing',
  内嵌封面: 'Embedded cover',
  内嵌歌词: 'Embedded lyrics',
  出错: 'Error',
  分P: 'Part',
  '分享歌单《…》: https://…': 'Share playlist “…”: https://…',
  列表循环: 'Repeat all',
  创建: 'Create',
  删除: 'Delete',
  删除歌单: 'Delete playlist',
  刷新: 'Refresh',
  前往更新: 'Go to update',
  前进: 'Forward',
  加载中: 'Loading',
  加载失败: 'Failed to load',
  单曲: 'Single',
  单曲循环: 'Repeat one',
  取消: 'Cancel',
  取消喜欢: 'Unlike',
  '只下载音频，下载好的歌在「本地音乐」里播放。': 'Audio only — play downloads from Local Music.',
  右侧: 'Right',
  同时下载: 'Concurrent downloads',
  同时保存歌词: 'Save lyrics too',
  向下还原: 'Restore down',
  启用全局快捷键: 'Enable global shortcuts',
  咪咕: 'Migu',
  'B站下载': 'Bilibili',
  QQ音乐: 'QQ Music',
  UP主: 'Creator',
  下午好: 'Good afternoon',
  喜欢: 'Like',
  '喜欢 / 取消喜欢': 'Like / Unlike',
  在任务栏上显示当前歌曲播放进度: 'Show playback progress on the taskbar',
  在文件夹中显示: 'Show in folder',
  '在歌曲上点 ♡，或右键「添加到歌单」；也可以把音乐文件夹直接拖进来。':
    'Tap ♡ on a song, right-click “Add to playlist”, or drag a music folder here.',
  '在歌曲右键菜单或歌单里选择「下载」，文件会保存到设置里的下载文件夹。':
    'Choose “Download” in a song menu or playlist; files go to the folder set in Settings.',
  在浏览器中打开: 'Open in browser',
  备用: 'Fallback',
  复制歌名: 'Copy song name',
  外观: 'Appearance',
  夜深了: 'Late night',
  导入: 'Import',
  导入歌单: 'Import playlist',
  '导入歌单（链接）': 'Import playlist (URL)',
  导入的歌单: 'Imported playlists',
  导入的音乐: 'Imported music',
  导入音乐文件夹到这里: 'Drop a music folder here',
  尾页: 'Last',
  '左侧 macOS': 'Left macOS',
  已保存: 'Saved',
  已删除歌单: 'Playlist deleted',
  已复制: 'Copied',
  '已存在，跳过': 'Already exists, skipped',
  已完成: 'Completed',
  已清除音频缓存: 'Audio cache cleared',
  已重命名: 'Renamed',
  平台: 'Platform',
  当前的声音输出设备被改变时暂停播放: 'Pause when the audio output device changes',
  待播歌单: 'Queue',
  待播歌单是空的: 'The queue is empty',
  循环: 'Repeat',
  快捷键: 'Shortcuts',
  '快进 5 秒': 'Forward 5s',
  '快退 5 秒': 'Rewind 5s',
  我喜欢的音乐: 'Liked Music',
  我的歌单: 'My playlists',
  我的资料库: 'My library',
  '或粘贴脚本链接 https://…': 'Or paste a script URL https://…',
  所有任务: 'All tasks',
  打开播放页: 'Open player page',
  扫描出错了: 'Scan failed',
  拖动歌曲可调整播放顺序: 'Drag songs to reorder the queue',
  '按下新的快捷键…': 'Press new shortcut…',
  按住歌单拖动可调整顺序: 'Drag playlists to reorder',
  按住歌曲拖动可调整顺序: 'Drag songs to reorder',
  '换个关键词试试。': 'Try another keyword.',
  排行榜: 'Charts',
  排队中: 'Queued',
  接下来播放: 'Up next',
  搜索: 'Search',
  搜索出错了: 'Search failed',
  搜索失败: 'Search failed',
  播放: 'Play',
  '播放 / 暂停': 'Play / Pause',
  播放出错时自动播放下一首: 'Skip to the next song on error',
  播放页动态背景: 'Animated background on the player page',
  收藏: 'Favorite',
  已收藏: 'Favorited',
  收起: 'Collapse',
  '文件会复制到本地音乐文件夹，并加入这个歌单': 'Files are copied to Local Music and added to this playlist',
  文件命名: 'File naming',
  文件夹: 'Folder',
  文件夹路径: 'Folder path',
  新建歌单: 'New playlist',
  '新建歌单…': 'New playlist…',
  无损: 'Lossless',
  '无损 FLAC': 'Lossless FLAC',
  无法播放: "Can't play",
  早上好: 'Good morning',
  时长: 'Duration',
  是的: 'Yes',
  '显示 / 隐藏窗口': 'Show / hide window',
  显示右侧歌词栏: 'Show lyrics panel',
  显示更多: 'Show more',
  显示歌词翻译: 'Show translations',
  显示罗马音: 'Show romanization',
  显示音源筛选条: 'Show source filter',
  晚上好: 'Good evening',
  暂无歌词: 'No lyrics',
  更多: 'More',
  更多榜单: 'More charts',
  更改: 'Change',
  更改位置: 'Change location',
  更新歌单: 'Update playlist',
  最大化: 'Maximize',
  最小化: 'Minimize',
  '最小化 / 恢复': 'Minimize / restore',
  最小化窗口: 'Minimize window',
  最近搜索: 'Recent searches',
  最近播放: 'Recently played',
  '未启用自定义源，无法播放': "No custom source enabled, can't play",
  未设置: 'Not set',
  本地: 'Local',
  本地播放服务没有启动: "Local playback service isn't running",
  本地音乐: 'Local Music',
  松手导入音乐: 'Drop to import music',
  松手添加到这个歌单: 'Drop to add to this playlist',
  查看: 'View',
  '标准 128k': 'Standard 128k',
  标题: 'Title',
  格式不支持: 'Unsupported format',
  格式不支持或链接已失效: 'Unsupported format or link expired',
  歌单: 'Playlist',
  歌单名称: 'Playlist name',
  歌单广场: 'Playlists',
  歌名: 'Song',
  '歌名 - 歌手': 'Song - Artist',
  歌名不能为空: "Song name can't be empty",
  歌手: 'Artist',
  '歌手 - 歌名': 'Artist - Song',
  歌曲: 'Song',
  全部歌曲: 'All songs',
  歌曲列表: 'Song list',
  歌词: 'Lyrics',
  歌词远处行模糊: 'Blur distant lyric lines',
  正在下载: 'Downloading',
  正在播放: 'Now playing',
  '正在读取歌单…': 'Loading playlist…',
  没有匹配的歌: 'No matching songs',
  没有可下载的歌曲: 'Nothing to download',
  没有在播放: 'Nothing is playing',
  没有在播放的歌曲: 'Nothing is playing',
  没有找到可导入的音频文件: 'No importable audio files found',
  没有结果: 'No results',
  洛雪音乐: 'LX Music',
  '洛雪音乐 AM': 'LX Music AM',
  浅色: 'Light',
  深色: 'Dark',
  添加到待播歌单: 'Add to queue',
  添加到歌单: 'Add to playlist',
  添加文件夹: 'Add folder',
  清空最近播放: 'Clear recently played',
  清除: 'Clear',
  清除已完成: 'Clear completed',
  '清除已缓存的音频？下次播放会重新下载。': 'Clear cached audio? It will download again next time.',
  清除记录: 'Clear history',
  点击播放: 'Click to play',
  热门搜索: 'Trending searches',
  热门歌单: 'Popular playlists',
  界面: 'Interface',
  看全部: 'See all',
  确定: 'OK',
  移除: 'Remove',
  '移除这个文件夹（不会删除文件）': 'Remove this folder (files stay)',
  窗口按钮: 'Window buttons',
  等待下载: 'Waiting',
  '等待下载…': 'Waiting…',
  '筛选歌名、歌手、专辑': 'Filter songs, artists, albums',
  '粘贴 B站链接或分享文字，或输入关键词': 'Paste a Bilibili link or share text, or type a keyword',
  '粘贴视频链接或 App 里分享出来的整段文字，或者输入关键词搜索。':
    'Paste a video link or the text shared from the app, or search by keyword.',
  '纯音乐，请欣赏': 'Instrumental, enjoy',
  给歌单起个名字: 'Name your playlist',
  '给歌单起个名字，比如「开车听」': 'Name your playlist, e.g. “Driving”',
  编辑信息: 'Edit info',
  '编辑信息…': 'Edit info…',
  缩放: 'Zoom',
  网易云: 'NetEase',
  网络错误: 'Network error',
  聚焦搜索: 'Focus search',
  自动: 'Auto',
  自定义源: 'Custom sources',
  自定义源加载中: 'Loading custom source',
  自定义源更新提示: 'Custom source update available',
  视频: 'Video',
  设置: 'Settings',
  资料库: 'Library',
  跳过已存在的文件: 'Skip existing files',
  软件内快捷键: 'In-app shortcuts',
  返回: 'Back',
  还没有下载任务: 'No download tasks yet',
  还没有喜欢的歌: 'No liked songs yet',
  还没有导入自定义源: 'No custom sources imported',
  还没有播放记录: 'No play history yet',
  还没有添加音乐文件夹: 'No music folders added',
  这个分类里没有任务: 'No tasks in this category',
  这个文件夹里没有找到音频文件: 'No audio files in this folder',
  这个来源暂时没有结果: 'No results from this source',
  这个歌单还是空的: 'This playlist is empty',
  这些文件夹里没有找到音频文件: 'No audio files in these folders',
  这些歌曲已经下载过或在队列中: 'Already downloaded or queued',
  退出应用: 'Quit',
  选择音乐文件夹: 'Choose music folder',
  酷我: 'Kuwo',
  酷狗: 'Kugou',
  重命名歌单: 'Rename playlist',
  重新扫描: 'Rescan',
  静音: 'Mute',
  面板: 'Panel',
  音乐来源: 'Music source',
  '音量 +': 'Volume +',
  '音量 -': 'Volume -',
  '音频文件加入「导入的音乐」，文件夹会变成一个歌单':
    'Audio files go to “Imported music”; folders become playlists',
  音频缓存: 'Audio cache',
  音频输出: 'Audio output',
  '音频输出设备发生变化，已暂停播放': 'Audio output device changed — playback paused',
  首选: 'Preferred',
  首选音质: 'Preferred quality',
  首页: 'Home',
  '高品质 320k': 'High 320k',
  默认: 'Default',
  新: 'New',
  编辑: 'Edit',
  复制: 'Copy',
  关闭窗口: 'Close window',
  重启: 'Restart',
  清除缓存: 'Clear cache',
  已下载: 'Downloaded',
  下载设置: 'Download settings',
  播放设置: 'Playback',
  界面设置: 'Interface',
  全部平台: 'All platforms',
  /* longer hints, empty states and sentences */
  暂停: 'Pause',
  隐藏: 'Hide',
  空: 'Empty',
  识别为: 'Detected',
  未知歌手: 'Unknown artist',
  未知创建者: 'Unknown creator',
  默认位置: 'Default location',
  界面语言: 'Interface language',
  收藏的歌单: 'Saved playlists',
  删除本地文件: 'Delete local files',
  歌曲已在歌单里: 'Song is already in the playlist',
  这个歌单里没有歌: 'This playlist has no songs',
  '里。': '.',
  '，也会出现在': ', and also show up in',
  '粘贴网易云、QQ音乐、酷我、咪咕或酷狗的歌单链接（或 App 里「分享」复制的整段文字），会存成你的歌单。':
    'Paste a playlist link from NetEase Cloud Music, QQ Music, Kuwo, Migu or Kugou (or the whole text copied from Share in the app) and it becomes your playlist.',
  '添加一个放着 MP3、M4A、FLAC、WAV、OGG 的文件夹，里面的歌（包括子文件夹）都会出现在这里。同名的 .lrc 文件会作为歌词。':
    'Add a folder of MP3, M4A, FLAC, WAV or OGG files — every song inside (subfolders included) shows up here. A matching .lrc file is used as lyrics.',
  '一首歌一个任务，数字越大越占带宽': 'One task per song; larger numbers use more bandwidth',
  下载的歌曲保存到这里: 'Downloaded songs are saved here',
  主页与搜索页顶部的平台切换: 'Shows the source switch at the top of Home and Search',
  '关闭模糊与动画，适合核显 / 高分屏': 'Turns off blur and motion — for integrated GPUs or high-resolution screens',
  包括其他平台的同一首歌: 'Include the same song from other platforms',
  '听过的歌下次走本地，最多约 2 GB': 'Songs you have played are served locally next time, up to about 2 GB',
  '最小化 / 最大化 / 关闭的位置': 'Placement of minimize / maximize / close',
  '目前提供 English，韩国语 / 繁体中文后续补齐': 'English is available now; Korean and Traditional Chinese are coming later',
  窗口不在前台时也生效: 'Also works when the window is not focused',
  '搜索、排行榜、歌单与歌词接口移植自 LX Music（lyswhut/lx-music-desktop，Apache-2.0）。界面风格参考 Apple Music，与 Apple 无关。':
    'Search, chart, playlist and lyric APIs are ported from LX Music (lyswhut/lx-music-desktop, Apache-2.0). The look is inspired by Apple Music; this app is not affiliated with Apple.',
  '本应用不提供任何音乐资源，播放链接由你导入的洛雪音乐（LX Music）自定义源脚本提供。脚本在 Rust 内置的 QuickJS 沙盒里运行，只能通过受控的网络请求访问外部。导入多个源后，播放先问首选源；拿不到能用的链接时，同时问其余的源，用最先给出能播放链接的那个。都不行时，再换别的平台上的同一首歌。':
    'This app does not host any music. Playback links come from the LX Music custom-source scripts you import. Scripts run in an embedded QuickJS sandbox on the Rust side and can reach the network only through controlled requests. With several sources imported, playback asks the preferred source first; if it cannot produce a usable link, the others are asked at once and the first playable link wins. If none works, the same song is tried on another platform.',
  '点击右侧的组合键后按下新快捷键；Esc 取消，Backspace / Delete 清除。':
    'Click a shortcut field on the right, then press the new keys; Esc cancels, Backspace / Delete clears it.',
  '格式不支持或链接已失效（Linux 播放 AAC/M4A 需安装 gstreamer1.0-libav）':
    'Unsupported format or expired link (on Linux, AAC/M4A playback needs gstreamer1.0-libav)',
  '过大的同时下载数量可能会导致你的 IP 被自定义源封禁，是否确认修改？':
    'Too many concurrent downloads may get your IP banned by the custom source. Change it anyway?',

  /* sound effects */
  '音效设置…': 'Sound effects…',
  音效设置: 'Sound effects',
  实验性: 'Experimental',
  均衡器: 'Equalizer',
  '调节各频段增益，塑造喜欢的声音': 'Adjust each band to shape the sound',
  另存预设: 'Save preset',
  预设: 'Presets',
  重置: 'Reset',
  完成: 'Done',
  环境混响: 'Space & reverb',
  干声增益: 'Dry gain',
  混响增益: 'Reverb gain',
  '模拟不同空间的声音反射': 'Simulate how sound reflects in different spaces',
  '点击上方任一环境开启混响，再次点击可关闭。': 'Pick a space above to turn on reverb; pick it again to turn it off.',
  '3D 立体环绕': '3D surround',
  需使用耳机: 'Use headphones',
  启用立体环绕: 'Enable 3D surround',
  环绕速度: 'Rotation speed',
  声音距离: 'Distance',
  音调升降调节: 'Pitch shift',
  '改变音高，不改变播放速度': 'Change pitch without changing playback speed',
  '实时处理会额外占用 CPU；若声音异常，请暂停片刻或降低升降幅度。':
    'Real-time processing uses extra CPU. If audio glitches, pause briefly or reduce the shift.',
  重置全部音效: 'Reset all sound effects',
  更改会立即生效并自动保存: 'Changes apply instantly and save automatically',
  删除预设: 'Delete preset',
  另存均衡器预设: 'Save equalizer preset',
  另存混响预设: 'Save reverb preset',
  给这个音效起个名字: 'Name this sound effect',
  请输入预设名称: 'Enter a preset name',
  已重置全部音效: 'All sound effects reset',
  退出全屏: 'Exit fullscreen',
  环境混响音效加载失败: 'Failed to load reverb sound',
  音调升降调节加载失败: 'Failed to load pitch shifter',
  流行: 'Pop',
  舞曲: 'Dance',
  摇滚: 'Rock',
  古典: 'Classical',
  人声: 'Vocals',
  慢歌: 'Slow',
  电子乐: 'Electronic',
  重低音: 'Bass boost',
  柔和: 'Soft',
  电话: 'Telephone',
  教堂: 'Church',
  大厅: 'Hall',
  电影院: 'Cinema',
  餐厅: 'Restaurant',
  卫生间: 'Bathroom',
  室内: 'Room',
  立体声: 'Stereo',
  '矩阵混响（1）': 'Matrix reverb (1)',
  '矩阵混响（2）': 'Matrix reverb (2)',
  心形扩散: 'Cardioid spread',
  磁性立体声: 'Magnetic stereo',
  反馈弹簧: 'Feedback spring',
}

/** Converts Simplified Chinese to Traditional Chinese for the zh-TW UI. */
const S2T: [RegExp, string][] = [
  [/音乐/g, '音樂'],
  [/搜索/g, '搜尋'],
  [/歌单/g, '歌單'],
  [/专辑/g, '專輯'],
  [/歌手/g, '歌手'],
  [/下载/g, '下載'],
  [/喜欢/g, '喜歡'],
  [/播放/g, '播放'],
  [/暂停/g, '暫停'],
  [/停止/g, '停止'],
  [/设置/g, '設定'],
  [/界面/g, '介面'],
  [/本地/g, '本地'],
  [/文件/g, '檔案'],
  [/创建/g, '建立'],
  [/复制/g, '複製'],
  [/删除/g, '刪除'],
  [/重命名/g, '重新命名'],
  [/列表/g, '清單'],
  [/播放器/g, '播放器'],
  [/歌词/g, '歌詞'],
  [/歌曲/g, '歌曲'],
  [/队列/g, '待播清單'],
  [/统计/g, '統計'],
]

function toTraditional(text: string): string {
  let out = text
  for (const [re, v] of S2T) out = out.replace(re, v)
  return out
}

const isOne = (n: string) => Number(n.replace(/,/g, '')) === 1
const count = (n: string, one: string, many = `${one}s`) => `${n} ${isOne(n) ? one : many}`
const songs = (n: string) => count(n, 'song')
const playlists = (n: string) => count(n, 'playlist')
const compact = (v: number) => {
  if (v >= 1e6) return `${(v / 1e6).toFixed(1).replace(/\.0$/, '')}M`
  if (v >= 1e3) return `${(v / 1e3).toFixed(1).replace(/\.0$/, '')}K`
  return String(v)
}
/** Re-run the lookup on a fragment embedded in a longer message. */
const tr = (s: string) => translateKey(s.trim()) ?? s

/**
 * Messages assembled at runtime (counts, toasts, confirm dialogs, list labels).
 * Vue compiles `text {{ expr }} text` into one string, so these arrive as a
 * single text node and can be matched as a whole.
 */
const RULES: [RegExp, (m: RegExpMatchArray) => string][] = [
  /* counts and pagination */
  [/^第 ([\d,]+) \/ ([\d,]+) 页$/, m => `Page ${m[1]} / ${m[2]}`],
  [/^本页 ([\d,]+) 首$/, m => `${songs(m[1])} on this page`],
  [/^本页 ([\d,]+) 个歌单$/, m => `${playlists(m[1])} on this page`],
  [/^已加载 ([\d,]+) 首$/, m => `${songs(m[1])} loaded`],
  [/^共 ([\d,]+) 首$/, m => songs(m[1])],
  [/^([\d,]+) 首$/, m => songs(m[1])],
  [/^([\d,]+) 首歌$/, m => songs(m[1])],
  [/^([\d,]+) 首歌曲$/, m => songs(m[1])],
  [/^([\d,]+) 个歌单$/, m => playlists(m[1])],
  [/^([\d,]+) 个任务$/, m => count(m[1], 'task')],
  [/^([\d,]+) 个文件夹$/, m => count(m[1], 'folder')],
  [/^([\d,]+) (?:次)?播放$/, m => count(m[1], 'play')],
  [/^([\d,]+) 个结果$/, m => count(m[1], 'result')],
  [/^([\d,]+) 个分P$/, m => count(m[1], 'part')],
  [/^([\d.]+)亿$/, m => compact(Number(m[1]) * 1e8)],
  [/^([\d.]+)万$/, m => compact(Number(m[1]) * 1e4)],

  /* search */
  [/^已加载 ([\d,]+) 首其他来源的歌。$/, m => `Loaded ${songs(m[1])} from other sources.`],
  [/^已加载 ([\d,]+) 个其他来源的歌单。$/, m => `Loaded ${playlists(m[1])} from other sources.`],

  /* home */
  [/^暂时连不上(.+)$/, m => `Can't reach ${tr(m[1])}`],
  [/^排行榜 · (.+)$/, m => `Charts · ${tr(m[1])}`],

  /* bilibili */
  [/^哔哩哔哩 · (?:([\d,]+) 个分P · )?([\d:]+) · (BV[0-9A-Za-z]+)$/, m => `Bilibili · ${m[1] ? `${count(m[1], 'part')} · ` : ''}${m[2]} · ${m[3]}`],
  [/^「(.+)」· ([\d,]+|\d+\+) 个结果$/, m => `“${m[1]}” · ${count(m[2], 'result')}`],
  [/^没有找到与「(.+)」相关的视频。$/, m => `No videos found for “${m[1]}”.`],
  [/^下载中 ([\d.]+)%$/, m => `Downloading ${m[1]}%`],
  [/^(.+)（点击重试）$/, m => `${tr(m[1])} (click to retry)`],
  [/^(.+) · 之前已下载$/, m => `${tr(m[1])} · Downloaded earlier`],

  /* downloads */
  [/^已加入下载队列：([\d,]+) 首(?:，跳过 ([\d,]+) 首已存在)?$/, m => `Added ${songs(m[1])} to the download queue${m[2] ? `, skipped ${m[2]} existing` : ''}`],
  [/^已下载「(.+)」$/, m => `Downloaded “${m[1]}”`],
  [/^已导入 ([\d,]+) 首，文件夹已变成歌单$/, m => `Imported ${songs(m[1])}; the folder is now a playlist`],
  [/^已导入「(.+)」，共 ([\d,]+) 首$/, m => `Imported “${m[1]}”, ${songs(m[2])}`],
  [/^已读取 ([\d,]+) \/ ([\d,]+) 首$/, m => `Loaded ${m[1]} / ${m[2]} songs`],
  [/^已读取 ([\d,]+) 首$/, m => `Loaded ${songs(m[1])}`],
  [/^下载 ([\d,]+) 首$/, m => `Download ${songs(m[1])}`],
  [/^删除本地文件（([\d,]+) 首）$/, m => `Delete local files (${songs(m[1])})`],
  [/^确定把 ([\d,]+) 首本地歌曲移到回收站？$/, m => `Move ${songs(m[1])} to the Recycle Bin?`],
  [/^确定把《(.+)》移到回收站？$/, m => `Move “${m[1]}” to the Recycle Bin?`],

  /* local library */
  [/^已添加文件夹，共 ([\d,]+) 首$/, m => `Folder added · ${songs(m[1])}`],
  [/^已删除 ([\d,]+) 首本地歌曲（已移到回收站）$/, m => `Removed ${songs(m[1])} from local music (moved to the Recycle Bin)`],
  [/^「(.+)」里没有找到音频文件$/, m => `No audio files found in “${m[1]}”`],

  /* playlists and queue */
  [/^新建歌单 (\d+)$/, m => `New playlist ${m[1]}`],
  [/^删除歌单「(.+)」？歌单里的歌曲文件不会被删除。$/, m => `Delete playlist “${m[1]}”? Its song files won't be deleted.`],
  [/^已创建「(.+)」$/, m => `Created “${m[1]}”`],
  [/^已添加到歌单「(.+)」，新增 ([\d,]+) 首$/, m => `Added ${songs(m[2])} to playlist “${m[1]}”`],
  [/^这些歌曲已在歌单「(.+)」中$/, m => `These songs are already in playlist “${m[1]}”`],
  [/^已添加到「(.+)」$/, m => `Added to “${m[1]}”`],
  [/^已添加 ([\d,]+) 首到待播歌单$/, m => `Added ${songs(m[1])} to Up Next`],
  [/^已添加 ([\d,]+) 首到「(.+)」$/, m => `Added ${songs(m[1])} to “${m[2]}”`],
  [/^「(.+)」里已经有这些歌了$/, m => `“${m[1]}” already has these songs`],
  [/^已更新歌单「(.+)」，共 ([\d,]+) 首$/, m => `Updated playlist “${m[1]}” · ${songs(m[2])}`],
  [/^已收藏为歌单「(.+)」，共 ([\d,]+) 首$/, m => `Saved as playlist “${m[1]}” · ${songs(m[2])}`],
  [/^已从文件夹导入 ([\d,]+) 首到「(.+)」$/, m => `Imported ${songs(m[1])} from the folder into “${m[2]}”`],
  [/^搜索专辑「(.+)」$/, m => `Search album “${m[1]}”`],
  [/^搜索「(.+)」$/, m => `Search “${m[1]}”`],

  /* playback */
  [/^「(.+)」格式不支持$/, m => `“${m[1]}”: format not supported`],
  [/^「(.+)」无法播放$/, m => `“${m[1]}”: can't play this file`],
  [/^「(.+)」将在下一首播放$/, m => `“${m[1]}” will play next`],

  /* dialogs and settings */
  [/^查看脚本日志（([\d,]+)）$/, m => `View script logs (${m[1]})`],
  [/^隐藏脚本日志（([\d,]+)）$/, m => `Hide script logs (${m[1]})`],
  [/^(.+) · ([\d,]+) 首$/, m => `${tr(m[1])} · ${songs(m[2])}`],
  [/^删除「(.+)」？$/, m => `Delete “${m[1]}”?`],
  [/^已导入「(.+)」$/, m => `Imported “${m[1]}”`],
  [/^移除自定义源「(.+)」？$/, m => `Remove custom source “${m[1]}”?`],
  [/^自定义源「(.*)」可用，([\d,]+) 个备用$/, m => `Custom source “${m[1]}” is available · ${m[2]} backups`],
  [/^自定义源「(.*)」可用$/, m => `Custom source “${m[1]}” is available`],
  [/^自定义源出错：(.+)$/, m => `Custom source error: ${tr(m[1])}`],
  [/^输出设备 (\d+)$/, m => `Output device ${m[1]}`],

  /* sound effects */
  [/^已收藏均衡器预设「(.+)」$/, m => `Saved equalizer preset “${m[1]}”`],
  [/^已收藏混响预设「(.+)」$/, m => `Saved reverb preset “${m[1]}”`],
  [/^已删除预设「(.+)」$/, m => `Deleted preset “${m[1]}”`],
  [/^应用预设「(.+)」$/, m => `Apply preset “${m[1]}”`],
  [/^删除预设「(.+)」$/, m => `Delete preset “${m[1]}”`],
  [/^(.+) Hz 增益$/, m => `${m[1]} Hz gain`],
]

const ATTRS = ['placeholder', 'title', 'aria-label']

function dictionaryFor(lang: typeof settings.language): ((key: string) => string | null) {
  if (lang === 'zh-TW') return k => toTraditional(k)
  if (lang === 'en') return k => translateKey(k)
  return () => null
}

export function translateKey(key: string): string | null {
  const hit = EN[key]
  if (hit) return hit
  for (const [re, fn] of RULES) {
    const m = key.match(re)
    if (m) return fn(m)
  }
  return null
}

function trText(node: Text) {
  const parent = node.parentElement
  if (!parent) return
  if (parent.closest('style,script,textarea,[data-i18n-skip]')) return
  const raw = node.nodeValue ?? ''
  let key = raw.trim()
  if (!key) return
  /* Hint rows render as "· some text"; keep the bullet out of the lookup. */
  let prefix = ''
  if (key.startsWith('·')) {
    prefix = key.startsWith('· ') ? '· ' : '·'
    key = key.slice(prefix.length).trimStart()
  }
  const out = translateKey(key)
  if (settings.language === 'zh-TW') {
    const tr = toTraditional(key)
    if (tr !== key) node.nodeValue = raw.replace(key, tr)
    return
  }
  if (out === null || out === key) return
  node.nodeValue = raw.replace(prefix + key, prefix + out)
}

function trAttrs(el: Element) {
  if ((el as HTMLElement).dataset?.i18nSkip !== undefined) return
  for (const name of ATTRS) {
    const v = el.getAttribute(name)
    if (!v) continue
    const out = translateKey(v.trim())
    if (out) el.setAttribute(name, out)
  }
}

function walk(root: Node) {
  if (root.nodeType === Node.TEXT_NODE) {
    trText(root as Text)
    return
  }
  if (root.nodeType !== Node.ELEMENT_NODE) return
  const el = root as Element
  trAttrs(el)
  const tw = document.createTreeWalker(el, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT)
  let n: Node | null = tw.nextNode()
  while (n) {
    if (n.nodeType === Node.TEXT_NODE) trText(n as Text)
    else trAttrs(n as Element)
    n = tw.nextNode()
  }
}

let observer: MutationObserver | null = null
let scheduled = false
const pending = new Set<Node>()

function flush() {
  scheduled = false
  const nodes = [...pending]
  pending.clear()
  for (const n of nodes) {
    if (n.isConnected) walk(n)
  }
}

function onMutations(records: MutationRecord[]) {
  for (const r of records) {
    if (r.type === 'characterData') pending.add(r.target)
    else r.addedNodes.forEach(n => pending.add(n))
    if (r.type === 'attributes' && r.attributeName && ATTRS.includes(r.attributeName)) pending.add(r.target)
  }
  if (!scheduled) {
    scheduled = true
    requestAnimationFrame(flush)
  }
}

/** Start translating UI text for the configured language. No-op for Chinese. */
export function startI18n() {
  if (settings.language === 'zh-CN') return
  walk(document.body)
  observer = new MutationObserver(onMutations)
  observer.observe(document.body, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    attributeFilter: ATTRS,
  })
}

export function stopI18n() {
  observer?.disconnect()
  observer = null
}
