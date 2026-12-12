using System;
using System.Collections.Generic;
using System.Drawing;
using System.IO;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace Zhike
{
    internal sealed class PlaybackSurface : UserControl
    {
        private readonly LibraryWindow owner;
        private readonly ZhihuSession session;
        private Uri page;
        private bool live;
        private bool followReplay;
        private double resumeAt;
        private static readonly Color VideoBackground = Color.FromArgb(30, 30, 30);
        private readonly WebView2 webView = new WebView2 { Dock = DockStyle.Fill, DefaultBackgroundColor = VideoBackground };
        private readonly Timer poll = new Timer { Interval = 350 };
        private CoreWebView2 web;
        private Task initialization;
        private string mediaScript;
        private string overlayCss;
        private string fullscreenMarkup;
        private const int FullscreenMarkupLimit = 512000;
        private bool fullscreenChat;
        private int chatRevision;
        private string pendingChatId;
        private object chatReceipt;
        private DateTime deadline;
        private DateTime resumeDeadline;
        private Rectangle frame;
        private Rectangle settingsMenu;
        private Rectangle settingsCutout;
        private Size settingsRegionSize;
        private bool available;
        private bool reading;
        private bool resumed;
        private bool requestedPlay;
        private bool autoplay;
        private bool waitingReported;
        private bool replayOpened;
        private bool waitingReplayPopup;
        private bool fullscreen;
        private bool overlayMounted;
        private bool clientControls;
        private bool clientVolume;
        private double volume;
        private double rate;
        private bool muted;
        private string preferredQuality;
        private int mediaVersion;
        private int navigationVersion;
        private ulong activeNavigation;
        private bool awaitingNavigation;
        private int materialRequest;
        private bool awaitingMaterial;
        private bool requestedMaterials;
        private bool lessonInfoRead;
        private bool lessonLoadFailed;
        private int materialsReadVersion = -1;
        private string lastState;
        internal string Token { get; private set; }

        internal PlaybackSurface(LibraryWindow owner, ZhihuSession session)
        {
            this.owner = owner;
            this.session = session;
            TabStop = false;
            BackColor = VideoBackground;
            Controls.Add(webView);
            poll.Tick += async delegate { await Sample(); };
        }

        internal Task OpenLesson(Uri page, string token, bool live, bool replay, double resumeAt,
            double volume, double rate, bool muted, string preferredQuality, bool fullscreen, string markup, bool autoplay, bool fullscreenChat)
        {
            poll.Stop();
            available = false;
            awaitingNavigation = true;
            activeNavigation = 0;
            navigationVersion++;
            replayOpened = waitingReplayPopup = requestedMaterials = awaitingMaterial = false;
            materialRequest++;
            lastState = null;
            chatRevision = 0;
            pendingChatId = null;
            chatReceipt = null;
            this.page = page;
            this.live = live;
            followReplay = (live || replay) && ZhihuSession.IsLiveRoom(page);
            this.resumeAt = resumeAt;
            this.volume = volume;
            this.rate = rate;
            this.muted = muted;
            this.preferredQuality = preferredQuality;
            this.autoplay = autoplay;
            Token = token;
            this.fullscreen = fullscreen;
            this.fullscreenChat = fullscreenChat;
            fullscreenMarkup = fullscreen && markup != null && markup.Length <= FullscreenMarkupLimit ? markup : null;
            settingsMenu = Rectangle.Empty;
            ApplySettingsCutout();
            SendToBack();
            owner.SetPlayerFullScreen(fullscreen);
            if (web != null)
            {
                try
                {
                    web.IsMuted = muted || volume == 0;
                    web.Stop();
                    web.Navigate(this.page.AbsoluteUri);
                }
                catch (Exception)
                {
                    if (!IsDisposed)
                    {
                        lessonLoadFailed = true;
                        Publish("error");
                    }
                }
                return Task.CompletedTask;
            }
            if (initialization == null || initialization.IsCompleted) initialization = Initialize();
            return initialization;
        }

        private async Task Initialize()
        {
            try
            {
                var ui = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "ui");
                var source = File.ReadAllText(Path.Combine(ui, "media.js"));
                var overlay = File.ReadAllText(Path.Combine(ui, "fullscreen-overlay.js"));
                var controls = File.ReadAllText(Path.Combine(ui, "player-controls.js"));
                var chat = File.ReadAllText(Path.Combine(ui, "live-chat.js"));
                var theme = File.ReadAllText(Path.Combine(ui, "playback-theme.css"));
                mediaScript = "(function(request){" + controls + "\n" + chat + "\nconst playbackThemeCss=" + Desktop.Json.Serialize(theme) +
                    ";\nconst updateFullscreenOverlay=(" + overlay + ");return (" + source + ")(request);})";
                overlayCss = theme + "\n" + File.ReadAllText(Path.Combine(ui, "playback-controls.css")) + "\n" +
                    File.ReadAllText(Path.Combine(ui, "fullscreen-controls.css")) + "\n" +
                    File.ReadAllText(Path.Combine(ui, "live-chat.css"));
                var environment = await session.Environment();
                if (IsDisposed) return;
                await webView.EnsureCoreWebView2Async(environment);
                if (IsDisposed) return;
                web = webView.CoreWebView2;
                web.IsMuted = muted || volume == 0;
                Desktop.RestrictSettings(web, true);
                web.Settings.AreDefaultContextMenusEnabled = false;
                web.WebMessageReceived += OnPlayerInput;
                web.PermissionRequested += delegate(object sender, CoreWebView2PermissionRequestedEventArgs e)
                {
                    Uri origin;
                    if (requestedPlay && e.PermissionKind == CoreWebView2PermissionKind.Autoplay && Desktop.IsOfficial(e.Uri, out origin))
                    {
                        e.SavesInProfile = false;
                        e.State = CoreWebView2PermissionState.Allow;
                    }
                };
                webView.KeyDown += delegate(object sender, KeyEventArgs e)
                {
                    if (e.KeyData == Keys.Escape && fullscreen && !IsDisposed)
                        BeginInvoke(new Action(delegate { owner.Send(new { type = "player-escape" }); }));
                };
                web.NavigationStarting += OnNavigation;
                web.ContentLoading += delegate(object sender, CoreWebView2ContentLoadingEventArgs e)
                {
                    if (activeNavigation == e.NavigationId && !e.IsErrorPage) awaitingNavigation = false;
                };
                web.NavigationCompleted += OnLoaded;
                web.NewWindowRequested += delegate(object sender, CoreWebView2NewWindowRequestedEventArgs e)
                {
                    e.Handled = true;
                    Uri target;
                    if (waitingReplayPopup && Desktop.IsOfficial(e.Uri, out target) && ZhihuSession.IsReplayPage(target))
                    {
                        waitingReplayPopup = false;
                        int navigation = navigationVersion;
                        BeginInvoke(new Action(delegate { if (!IsDisposed && navigation == navigationVersion) web.Navigate(target.AbsoluteUri); }));
                    }
                };
                web.DownloadStarting += OnMaterialDownload;
                web.ContainsFullScreenElementChanged += delegate { if (!IsDisposed) owner.SetPlayerFullScreen(web.ContainsFullScreenElement); };
                web.Navigate(page.AbsoluteUri);
            }
            catch (Exception)
            {
                if (IsDisposed) return;
                lessonLoadFailed = true;
                Publish("error");
                if (requestedMaterials) SendMaterials("unavailable");
            }
        }

        private async void OnPlayerInput(object sender, CoreWebView2WebMessageReceivedEventArgs e)
        {
            Uri source, current;
            if (IsDisposed || !available || !Desktop.IsOfficial(e.Source, out source) ||
                !Desktop.IsOfficial(web.Source, out current) || source.GetLeftPart(UriPartial.Query) != current.GetLeftPart(UriPartial.Query)) return;
            try
            {
                var message = Desktop.Json.Deserialize<Dictionary<string, object>>(e.WebMessageAsJson);
                if (message == null || Desktop.Field(message, "token") != Token) return;
                string type = Desktop.Field(message, "type");
                if (type == "zhike-player-chat-send" && fullscreen && fullscreenChat)
                {
                    await SendLiveChat(Desktop.Field(message, "id"), Desktop.Field(message, "text"));
                    return;
                }
                if (type == "zhike-player-chat-history" && fullscreen && fullscreenChat)
                {
                    await LoadEarlierChat();
                    return;
                }
                if (type != "zhike-player-input") return;
                string action = Desktop.Field(message, "action");
                if (action == "window-drag")
                {
                    if (!fullscreen) owner.BeginPlaybackDrag();
                }
                else if (action == "volume-step")
                {
                    double steps;
                    if (clientVolume && Desktop.ReadNumber(message, "value", out steps) && Math.Abs(steps) <= 4 && steps % 1 == 0)
                        owner.Send(new { type = "player-input", token = Token, action, value = steps });
                }
                else if (action == "fullscreen-chapter" && fullscreen)
                {
                    double index;
                    if (Desktop.ReadNumber(message, "value", out index) && index >= 0 && index <= int.MaxValue && index % 1 == 0)
                        owner.Send(new { type = "player-input", token = Token, action, value = index });
                }
                else if (action == "fullscreen-chat-transparency")
                {
                    double value;
                    if (fullscreen && fullscreenChat && live && !replayOpened &&
                        Desktop.ReadNumber(message, "value", out value) && value >= 0 && value <= 100)
                        owner.Send(new { type = "player-input", token = Token, action, value });
                }
                else if (action == "fullscreen-chat-layout")
                {
                    double x, y, width, height;
                    if (!fullscreen || !fullscreenChat || !live || replayOpened ||
                        !Desktop.ReadNumber(message, "x", out x) || x < 0 || x > 1 ||
                        !Desktop.ReadNumber(message, "y", out y) || y < 0 || y > 1) return;
                    int? savedWidth = Desktop.ReadNumber(message, "width", out width) && width >= 220 && width <= 8192
                        ? (int?)width : null;
                    int? savedHeight = Desktop.ReadNumber(message, "height", out height) && height >= 160 && height <= 8192
                        ? (int?)height : null;
                    owner.Send(new { type = "player-input", token = Token, action, x, y, width = savedWidth, height = savedHeight });
                }
                else if (action == "restore-window") owner.RestoreMaximizedWindow();
                else if (action == "note-key" || action == "note-question")
                {
                    double value;
                    if (!clientControls || (live && !replayOpened) || !Desktop.ReadNumber(message, "value", out value) || value < 0) return;
                    string frame = Desktop.Field(message, "frame");
                    if (frame != null && frame.Length > 48000) frame = null;
                    owner.Send(new { type = "player-input", token = Token, action, value, frame });
                }
                else if (action == "quality")
                {
                    string value = Desktop.Field(message, "value");
                    if (!string.IsNullOrWhiteSpace(value) && value.Length <= 40)
                        owner.Send(new { type = "player-input", token = Token, action, value });
                }
                else if (action == "seek" || action == "volume" || action == "speed")
                {
                    double value;
                    if (Desktop.ReadNumber(message, "value", out value))
                        owner.Send(new { type = "player-input", token = Token, action, value });
                }
                else if (action == "toggle" || action == "fullscreen" || action == "fullscreen-chat" || action == "escape" ||
                         action == "next" || action == "back" || action == "forward" || action == "mute")
                    owner.Send(new { type = "player-input", token = Token, action });
            }
            catch (Exception) { /* The video page can only send the playback actions above. */ }
        }

        private void OnNavigation(object sender, CoreWebView2NavigationStartingEventArgs e)
        {
            Uri uri;
            if (!Desktop.IsOfficial(e.Uri, out uri)) { e.Cancel = true; Publish("error"); return; }
            if (uri.AbsolutePath.StartsWith("/signin", StringComparison.Ordinal) || uri.AbsolutePath == "/education/signin" ||
                uri.AbsolutePath == "/education/signin/")
            {
                e.Cancel = true;
                Publish("login");
                int navigation = navigationVersion;
                BeginInvoke(new Action(delegate { if (!IsDisposed && navigation == navigationVersion) owner.EndPlayerForLogin(); }));
                return;
            }
            activeNavigation = e.NavigationId;
            awaitingNavigation = true;
            available = false;
            clientControls = clientVolume = false;
            resumed = false;
            resumeDeadline = DateTime.MinValue;
            requestedPlay = false;
            navigationVersion++;
            chatRevision = 0;
            if (live && !replayOpened) owner.Send(new { type = "player-chat", token = Token, chat = (object)null });
            materialRequest++;
            awaitingMaterial = false;
            lessonInfoRead = false;
            lessonLoadFailed = false;
            overlayMounted = false;
            waitingReplayPopup = false;
            SendToBack();
            waitingReported = false;
            lastState = null;
            deadline = DateTime.UtcNow.AddSeconds(15);
            poll.Start();
            Publish(replayOpened ? "replay-loading" : "loading");
            owner.Send(new { type = "lesson-info", token = Token, state = "loading" });
            if (requestedMaterials) SendMaterials("loading");
        }

        private async void OnLoaded(object sender, CoreWebView2NavigationCompletedEventArgs e)
        {
            if (IsDisposed || activeNavigation != e.NavigationId) return;
            awaitingNavigation = false;
            if (!e.IsSuccess)
            {
                if (e.WebErrorStatus != CoreWebView2WebErrorStatus.OperationCanceled)
                {
                    lessonLoadFailed = true;
                    poll.Stop();
                    Publish(e.HttpStatusCode == 401 || e.WebErrorStatus == CoreWebView2WebErrorStatus.ValidAuthenticationCredentialsRequired ?
                        "login" : IsNetworkError(e.WebErrorStatus) ? "network" : "error");
                    owner.Send(new { type = "lesson-info", token = Token, state = "unavailable" });
                    if (requestedMaterials) SendMaterials("unavailable");
                }
                return;
            }
            deadline = DateTime.UtcNow.AddSeconds(9);
            poll.Start();
            int navigation = navigationVersion;
            await Sample();
            await ReadLessonInfo(navigation);
            if (IsDisposed || navigation != navigationVersion) return;
            lessonInfoRead = true;
            if (requestedMaterials) await RefreshMaterials();
        }

        private static bool IsNetworkError(CoreWebView2WebErrorStatus status)
        {
            switch (status)
            {
                case CoreWebView2WebErrorStatus.Disconnected:
                case CoreWebView2WebErrorStatus.Timeout:
                case CoreWebView2WebErrorStatus.CannotConnect:
                case CoreWebView2WebErrorStatus.ConnectionReset:
                case CoreWebView2WebErrorStatus.ConnectionAborted:
                case CoreWebView2WebErrorStatus.HostNameNotResolved:
                case CoreWebView2WebErrorStatus.ServerUnreachable:
                    return true;
                default: return false;
            }
        }

        private async Task ReadLessonInfo(int navigation)
        {
            for (int attempt = 0; attempt < 4 && !IsDisposed && navigation == navigationVersion; attempt++)
            {
                try
                {
                    var info = await session.ReadPage(web, "lesson-info") as Dictionary<string, object>;
                    if (IsDisposed || navigation != navigationVersion) return;
                    if (info != null)
                    {
                        owner.Send(new { type = "lesson-info", token = Token, state = "ready", info });
                        return;
                    }
                }
                catch (Exception) { /* The lesson document may still be loading or navigating to its replay. */ }
                await Task.Delay(350);
            }
            if (!IsDisposed && navigation == navigationVersion)
                owner.Send(new { type = "lesson-info", token = Token, state = "unavailable" });
        }

        private void MaterialNotice(string message)
        {
            if (!owner.IsDisposed) owner.Send(new { type = "notice", text = message });
        }

        private void SendMaterials(string state, object info = null)
        {
            if (!IsDisposed) owner.Send(new { type = "lesson-materials", token = Token, state, info });
        }

        internal async Task RefreshMaterials()
        {
            requestedMaterials = true;
            if (lessonLoadFailed) { SendMaterials("unavailable"); return; }
            if (!lessonInfoRead || IsDisposed || materialsReadVersion == navigationVersion) return;
            int navigation = navigationVersion;
            materialsReadVersion = navigation;
            SendMaterials("loading");
            bool showingPageFiles = false;
            try
            {
                int emptyReads = 0;
                for (int attempt = 0; attempt < 20 && !IsDisposed && navigation == navigationVersion; attempt++)
                {
                    var result = await session.ReadPage(web, "lesson-materials") as Dictionary<string, object>;
                    if (IsDisposed || navigation != navigationVersion) return;
                    string state = result == null ? null : Desktop.Field(result, "state");
                    if (state == "ready")
                    {
                        object initial;
                        bool provisional = result.TryGetValue("provisional", out initial) && Equals(initial, true);
                        if (!provisional || !showingPageFiles) SendMaterials("ready", result);
                        if (!provisional) return;
                        showingPageFiles = true;
                    }
                    emptyReads = state == "empty" ? emptyReads + 1 : 0;
                    if (emptyReads >= 6) { SendMaterials("empty"); return; }
                    await Task.Delay(400);
                }
            }
            catch (Exception) { /* A navigation can replace the official tab while it is loading. */ }
            finally { if (materialsReadVersion == navigation) materialsReadVersion = -1; }
            if (!IsDisposed && navigation == navigationVersion && !showingPageFiles) SendMaterials("unavailable");
        }

        internal async Task OpenMaterial(string file)
        {
            Uri current;
            if (IsDisposed || web == null || !Desktop.IsOfficial(web.Source, out current) || string.IsNullOrWhiteSpace(file) ||
                file.Length > 280) return;
            if (awaitingMaterial) { MaterialNotice("正在获取上一份资料，请稍等。"); return; }
            int request = ++materialRequest;
            awaitingMaterial = true;
            MaterialNotice("正在获取小节资料…");
            try
            {
                for (int attempt = 0; attempt < 10 && awaitingMaterial && request == materialRequest; attempt++)
                {
                    var result = await session.ReadPage(web, "open-material", file) as string;
                    if (result == "requested")
                    {
                        await Task.Delay(TimeSpan.FromSeconds(75));
                        break;
                    }
                    if (result != "waiting") break;
                    await Task.Delay(350);
                }
            }
            catch (Exception) { /* A lesson can close while the official download button is loading. */ }
            if (!IsDisposed && awaitingMaterial && request == materialRequest)
            {
                awaitingMaterial = false;
                MaterialNotice("暂未下载资料，可重试或在原课节页查看。");
            }
        }

        private void OnMaterialDownload(object sender, CoreWebView2DownloadStartingEventArgs e)
        {
            string source = e.DownloadOperation.Uri;
            Uri current, origin;
            if (IsDisposed || !awaitingMaterial || source == null || !source.StartsWith("blob:", StringComparison.Ordinal) ||
                !Desktop.IsOfficial(source.Substring(5), out origin) || !Desktop.IsOfficial(web.Source, out current) ||
                origin.GetLeftPart(UriPartial.Authority) != current.GetLeftPart(UriPartial.Authority))
            {
                e.Cancel = true;
                return;
            }

            awaitingMaterial = false;
            e.Handled = true;
            var deferral = e.GetDeferral();
            owner.BeginInvoke(new Action(delegate
            {
                try
                {
                    if (IsDisposed) { e.Cancel = true; return; }
                    string destination = ChooseMaterialPath(Path.GetFileName(e.ResultFilePath));
                    if (destination == null) { e.Cancel = true; return; }
                    e.ResultFilePath = destination;
                    var download = e.DownloadOperation;
                    download.StateChanged += delegate
                    {
                        if (download.State == CoreWebView2DownloadState.Completed) MaterialNotice("小节资料已保存。");
                        if (download.State == CoreWebView2DownloadState.Interrupted) MaterialNotice("资料下载中断，请重试。");
                    };
                }
                catch (Exception) { e.Cancel = true; MaterialNotice("暂时无法保存资料，请重试。"); }
                finally { deferral.Complete(); }
            }));
        }

        private string ChooseMaterialPath(string suggestedName)
        {
            using (var dialog = new SaveFileDialog { Title = "保存小节资料", FileName = suggestedName, AddExtension = false })
                return dialog.ShowDialog(owner) == DialogResult.OK ? dialog.FileName : null;
        }

        internal void UpdateLayout(Dictionary<string, object> message)
        {
            double x, y, width, height, viewportWidth, viewportHeight;
            if (fullscreen || !Desktop.ReadNumber(message, "viewportWidth", out viewportWidth) ||
                !Desktop.ReadNumber(message, "viewportHeight", out viewportHeight) ||
                Math.Abs(owner.ClientSize.Width - viewportWidth) > 2 || Math.Abs(owner.ClientSize.Height - viewportHeight) > 2 ||
                !Desktop.ReadNumber(message, "x", out x) || !Desktop.ReadNumber(message, "y", out y) ||
                !Desktop.ReadNumber(message, "width", out width) || !Desktop.ReadNumber(message, "height", out height) ||
                Math.Abs(x) > 16384 || Math.Abs(y) > 16384 || width < 0 || height < 0 || width > 16384 || height > 16384) return;
            frame = new Rectangle((int)Math.Round(x), (int)Math.Round(y), (int)Math.Round(width), (int)Math.Round(height));
            Place();
        }

        internal void UpdateSettingsMenu(Dictionary<string, object> message)
        {
            double x, y, width, height;
            if (Desktop.ReadNumber(message, "x", out x) && Desktop.ReadNumber(message, "y", out y) &&
                Desktop.ReadNumber(message, "width", out width) && Desktop.ReadNumber(message, "height", out height) &&
                x >= 0 && y >= 0 && x < 16384 && y < 16384 && width > 0 && height > 0 && width <= 2048 && height <= 2048)
                settingsMenu = new Rectangle((int)x, (int)y, (int)width, (int)height);
            else settingsMenu = Rectangle.Empty;
            ApplySettingsCutout();
        }

        private void ApplySettingsCutout()
        {
            Rectangle cutout = fullscreen ? Rectangle.Empty : Rectangle.Intersect(Bounds, settingsMenu);
            if (cutout.Width <= 0 || cutout.Height <= 0) cutout = Rectangle.Empty;
            else cutout.Offset(-Left, -Top);
            if (cutout == settingsCutout && (cutout.IsEmpty || settingsRegionSize == ClientSize)) return;
            settingsCutout = cutout;
            settingsRegionSize = ClientSize;
            var previous = Region;
            if (cutout.IsEmpty) Region = null;
            else
            {
                // The video uses a separate WebView window above the library. Leave the picker area to its owner.
                var visibleVideo = new Region(ClientRectangle);
                visibleVideo.Exclude(cutout);
                Region = visibleVideo;
            }
            if (previous != null) previous.Dispose();
        }

        private void Place()
        {
            Rectangle target = fullscreen ? owner.ClientRectangle : Rectangle.Intersect(owner.ClientRectangle, frame);
            if (!available || target.Width < 100 || target.Height < 90)
            {
                SendToBack();
                return;
            }
            Bounds = target;
            ApplySettingsCutout();
            BringToFront();
        }

        private void Publish(string state)
        {
            if (lastState == state) return;
            lastState = state;
            owner.Send(new { type = "player-state", token = Token, state });
        }

        private async Task<Dictionary<string, object>> Read(string command, double value, string quality = null, string chatText = null)
        {
            Uri uri;
            if (IsDisposed || awaitingNavigation || web == null || !Desktop.IsOfficial(web.Source, out uri)) return null;
            if (command.StartsWith("chat-", StringComparison.Ordinal) && !ZhihuSession.IsLiveRoom(uri)) return null;
            int navigation = navigationVersion;
            string input = Desktop.Json.Serialize(new {
                command, value, quality, preferredQuality, volume, rate, muted, autoplay, live = live && !replayOpened, token = Token,
                waitForReplay = followReplay && ZhihuSession.IsLiveRoom(uri), fullscreen, fullscreenChat,
                chatText, chatReceipt, chatRevision,
                fullscreenMarkup = fullscreen && !overlayMounted ? fullscreenMarkup : null,
                fullscreenCss = fullscreen && !overlayMounted ? overlayCss : null
            });
            string result = await web.ExecuteScriptAsync("(" + mediaScript + ")(" + input + ")");
            if (IsDisposed || navigation != navigationVersion) return null;
            var media = Desktop.Json.DeserializeObject(result) as Dictionary<string, object>;
            object mounted;
            if (media != null && media.TryGetValue("overlayMounted", out mounted))
                overlayMounted = Equals(mounted, true);
            return media;
        }

        internal async Task SendLiveChat(string id, string text)
        {
            Guid requestId;
            if (!Guid.TryParse(id, out requestId)) return;
            string token = Token;
            if (pendingChatId != null)
            {
                PublishChatReceipt(id, "busy");
                return;
            }
            if (!live || replayOpened || string.IsNullOrWhiteSpace(text) || text.Length > 200)
            {
                PublishChatReceipt(id, "unavailable");
                return;
            }

            pendingChatId = id;
            int navigation = navigationVersion;
            string state = "unavailable";
            try
            {
                var prepared = await Read("chat-prepare", 0, chatText: text);
                if (prepared == null || Desktop.Field(prepared, "state") != "prepared") return;
                await Task.Delay(75);
                if (IsDisposed || navigation != navigationVersion || replayOpened) return;
                var sent = await Read("chat-submit", 0, chatText: text);
                if (sent == null || Desktop.Field(sent, "state") != "pending") return;
                state = "unconfirmed";
                for (int attempt = 0; attempt < 12 && !IsDisposed && navigation == navigationVersion && !replayOpened; attempt++)
                {
                    await Task.Delay(150);
                    if (IsDisposed || navigation != navigationVersion || replayOpened) break;
                    var result = await Read("chat-check", 0);
                    if (result != null && Desktop.Field(result, "state") == "submitted")
                    {
                        state = "submitted";
                        break;
                    }
                }
            }
            catch (Exception) { /* Leave the draft intact when the official room is unavailable. */ }
            finally
            {
                if (!IsDisposed && token == Token && pendingChatId == id)
                {
                    pendingChatId = null;
                    PublishChatReceipt(id, state);
                }
            }
        }

        internal async Task LoadEarlierChat()
        {
            if (!live || replayOpened) return;
            try { await Read("chat-history", 0); }
            catch (Exception) { /* The room can close while the request is being delivered. */ }
        }

        private void PublishChatReceipt(string id, string state)
        {
            chatReceipt = new { id, state };
            owner.Send(new { type = "player-chat-result", token = Token, receipt = chatReceipt });
        }

        internal async Task SetFullscreen(bool enabled, string markup)
        {
            fullscreen = enabled;
            if (enabled && markup != null && markup.Length <= FullscreenMarkupLimit) fullscreenMarkup = markup;
            owner.SetPlayerFullScreen(enabled);
            Place();
            if (!available) return;
            try { await Read("state", 0); }
            catch (Exception) { /* The next sample will redraw the overlay if navigation interrupted it. */ }
        }

        internal void SetFullscreenChat(bool enabled) { fullscreenChat = enabled; }

        private async Task<bool> FollowReplay()
        {
            Uri current;
            if (!followReplay || replayOpened || (live && available) || web == null ||
                !Desktop.IsOfficial(web.Source, out current) || !ZhihuSession.IsLiveRoom(current)) return false;
            int navigation = navigationVersion;
            var replay = await session.ReadPage(web, "check-replay") as Dictionary<string, object>;
            if (IsDisposed || navigation != navigationVersion || replay == null || !replay.ContainsKey("available") || !Equals(replay["available"], true)) return false;
            // This lesson was explicitly opened by the learner. Follow the same
            // official destination its visible replay control would open.
            replayOpened = true;
            deadline = DateTime.UtcNow.AddSeconds(12);
            waitingReported = false;
            owner.Send(new { type = "player-replay", token = Token });
            Publish("replay-loading");
            Uri target;
            if (Desktop.IsOfficial(Desktop.Field(replay, "url"), out target) && ZhihuSession.IsReplayPage(target))
                web.Navigate(target.AbsoluteUri);
            else
            {
                waitingReplayPopup = true;
                await session.ReadPage(web, "open-replay");
            }
            return true;
        }

        internal async Task Command(string command, double value, string quality = null)
        {
            if (IsDisposed || web == null || !available || (command != "toggle" && command != "seek" && command != "skip" &&
                command != "speed" && command != "mute" && command != "volume" && command != "quality")) return;
            if (command == "seek" || command == "skip")
            {
                resumed = true;
                mediaVersion++;
            }
            if (command == "quality")
            {
                if (string.IsNullOrWhiteSpace(quality) || quality.Length > 40) return;
                preferredQuality = quality;
                mediaVersion++;
            }
            else if (command == "toggle")
            {
                requestedPlay = true;
            }
            else if (command == "speed" || command == "volume" || command == "mute")
            {
                if (command == "speed" ? !clientControls : !clientVolume) return;
                if (command == "speed")
                {
                    if ((live && !replayOpened) || value < 0.5 || value > 2) return;
                    rate = value;
                }
                else if (command == "volume")
                {
                    if (value < 0 || value > 1) return;
                    volume = value;
                    muted = false;
                }
                else muted = !muted;
                if (command != "speed") web.IsMuted = muted || volume == 0;
                mediaVersion++;
            }
            int navigation = navigationVersion;
            int version = mediaVersion;
            try
            {
                var result = await Read(command, value, quality);
                if (navigation == navigationVersion && version == mediaVersion) Accept(result);
            }
            catch (Exception) { /* Media may have ended or been replaced while a command was pending. */ }
        }

        private async Task Sample()
        {
            if (reading || IsDisposed || awaitingNavigation) return;
            reading = true;
            try
            {
                int navigation = navigationVersion;
                if (await FollowReplay() || IsDisposed || navigation != navigationVersion || awaitingNavigation) return;
                int version = mediaVersion;
                var result = await Read("state", 0);
                if (IsDisposed || navigation != navigationVersion || version != mediaVersion) return;
                if (result != null && ResumePending && Desktop.Field(result, "state") == "ready")
                {
                    if (resumeDeadline == DateTime.MinValue) resumeDeadline = DateTime.UtcNow.AddSeconds(5);
                    double duration;
                    bool finished = Desktop.ReadNumber(result, "duration", out duration) && duration > 0 && resumeAt >= duration - 1;
                    if (finished || ResumeConfirmed(result)) resumed = true;
                    else if (Flag(result, "canSeek") && !Flag(result, "seeking"))
                    {
                        result = await Read("resume", resumeAt) ?? result;
                        if (IsDisposed || navigation != navigationVersion || version != mediaVersion) return;
                        resumed = ResumeConfirmed(result);
                    }
                    if (ResumePending && DateTime.UtcNow >= resumeDeadline)
                    {
                        resumed = true;
                        owner.Send(new { type = "notice", text = "这次未能恢复到上次观看的位置。" });
                    }
                }
                if (IsDisposed || navigation != navigationVersion) return;
                object canStart, started;
                if (autoplay && !ResumePending && result != null && Desktop.Field(result, "state") == "ready" &&
                    result.TryGetValue("canToggle", out canStart) && Equals(canStart, true) &&
                    (!result.TryGetValue("playRequested", out started) || !Equals(started, true)))
                {
                    requestedPlay = true;
                    result = await Read("play", 0);
                    if (IsDisposed || navigation != navigationVersion) return;
                }
                if (version == mediaVersion) Accept(result);
            }
            catch (Exception) { /* A navigation can legitimately interrupt a WebView2 sample. */ }
            finally { reading = false; }
        }

        private bool ResumePending { get { return !resumed && resumeAt >= 0 && (!live || replayOpened); } }

        private static bool Flag(Dictionary<string, object> result, string name)
        {
            object value;
            return result.TryGetValue(name, out value) && Equals(value, true);
        }

        private bool ResumeConfirmed(Dictionary<string, object> result)
        {
            double position;
            return Flag(result, "canSeek") && !Flag(result, "seeking") &&
                Desktop.ReadNumber(result, "position", out position) && Math.Abs(position - resumeAt) <= 0.6;
        }

        private void Accept(Dictionary<string, object> result)
        {
            if (IsDisposed) return;
            string state = result != null ? Desktop.Field(result, "state") : null;
            object chat;
            if (live && !replayOpened && result != null && result.TryGetValue("chat", out chat))
            {
                result.Remove("chat");
                var snapshot = chat as Dictionary<string, object>;
                double revision;
                int nextRevision = snapshot != null && Desktop.ReadNumber(snapshot, "revision", out revision) ? (int)revision : 0;
                if (nextRevision != chatRevision)
                {
                    chatRevision = nextRevision;
                    owner.Send(new { type = "player-chat", token = Token, chat });
                }
            }
            if (state == "switching") return;
            if (state == "ready")
            {
                object controls;
                clientControls = result.TryGetValue("controls", out controls) && Equals(controls, true);
                clientVolume = Flag(result, "canAdjustVolume");
                lastState = state;
                if (!available)
                {
                    available = true;
                    Place();
                }
                result["resumePending"] = ResumePending;
                owner.Send(new { type = "player-state", token = Token, state, media = result });
            }
            else if (state == "live-waiting")
            {
                if (available)
                {
                    available = false;
                    clientControls = clientVolume = false;
                    SendToBack();
                }
                Publish(state);
            }
            else if (state == "error" || state == "network" || (!waitingReported && DateTime.UtcNow >= deadline))
            {
                waitingReported = true;
                waitingReplayPopup = false;
                available = false;
                clientControls = clientVolume = false;
                SendToBack();
                if (state == "network") poll.Stop();
                Publish(state == "error" || state == "network" ? state : followReplay && !live && !replayOpened ? "replay-unavailable" : "unavailable");
            }
        }

        protected override void Dispose(bool disposing)
        {
            if (disposing) poll.Dispose();
            base.Dispose(disposing);
        }
    }
}
